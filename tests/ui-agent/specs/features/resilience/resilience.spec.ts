import { test, expect } from '../../../fixtures/uiTest';
import { dismissDailyBrief, sendTextAnswer, startPracticeMode } from '../../../fixtures/uiActions';

test.describe('feature: resilience', () => {
  test.describe('P03 struggling learner', () => {
    test.use({ persona: 'P03-struggling' });

    test('RES-01 a disconnected answer keeps the typed text and retry sends it after reconnect', async ({ page }) => {
      test.setTimeout(180000);
      await dismissDailyBrief(page);
      await startPracticeMode(page);

      let offline = true;
      let failedRequests = 0;
      await page.route('**/transcript', async (route) => {
        let body: Record<string, unknown> = {};
        try {
          body = route.request().postDataJSON() as Record<string, unknown>;
        } catch {
          body = {};
        }
        if (offline && typeof body.transcript === 'string' && body.transcript.length > 0) {
          failedRequests += 1;
          await route.abort('internetdisconnected');
          return;
        }
        await route.fallback();
      });

      const unique = 'Keep this answer while the network is down.';
      const input = page.getByTestId('centerpanel-input');
      await input.fill(unique);
      await page.getByTestId('centerpanel-send').click();

      await expect(page.getByRole('alert').filter({ hasText: /couldn't send\. try again/i })).toBeVisible({ timeout: 30000 });
      expect(failedRequests).toBeGreaterThan(0);
      await expect(input).toHaveValue(unique);
      await expect(page.getByTestId('conversation-history-log')).not.toContainText(unique);

      // Reconnect: the same retry sends the preserved text and clears the input.
      offline = false;
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      const sent = page.waitForResponse((res) => (
        res.url().includes('/transcript') && res.request().method() === 'POST'
      ), { timeout: 30000 });
      await page.getByTestId('centerpanel-send').click();
      expect((await sent).status()).toBe(200);
      await expect(input).toHaveValue('');
      await expect(page.getByTestId('conversation-history-log')).toContainText(unique);
    });

    test('RES-02 recommendations 500 keeps the panel usable and Practice starts without recommendation data', async ({ page }) => {
      test.setTimeout(180000);
      await page.route('**/recommendations', async (route) => {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'forced failure' }) });
      });
      await page.reload();

      const right = page.locator('aside').last();
      await expect(right).toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId('recommended-next-step')).toHaveCount(0);
      const learningModes = page.getByTestId('panel-section-right.learningModes');
      await expect(learningModes).toBeVisible({ timeout: 30000 });
      const practiceRadio = page.getByRole('radio', { name: /Practice Mode/i });
      await expect(practiceRadio).toBeEnabled({ timeout: 30000 });

      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toBeEnabled({ timeout: 30000 });
      await input.fill('Practice still works without recommendations.');
      const sent = page.waitForResponse((res) => (
        res.url().includes('/transcript') && res.request().method() === 'POST'
      ), { timeout: 30000 });
      await page.getByTestId('centerpanel-send').click();
      expect((await sent).status()).toBe(200);
      await expect(page.getByTestId('conversation-history-log')).toContainText('Practice still works without recommendations.');
    });
  });
});

test.describe('feature: slow recommendations (RES-03)', () => {
  test.use({ persona: 'P03-struggling' });

  test('RES-03 a 4 s recommendations call does not break the workspace or shift the layout', async ({ page }) => {
    // The shell must render while the recommendation is loading, and the card
    // arriving late must not push content around (cumulative layout shift).
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean }>) {
          if (!entry.hadRecentInput) w.__cls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.route('**/recommendations', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 4000));
      await route.fallback();
    });
    await page.reload();
    await expect(page.getByRole('radio', { name: /Practice Mode/i }).first()).toBeAttached({ timeout: 30000 });
    // While the call is pending the next-step area holds its place with a skeleton.
    await expect(page.getByTestId('recommendation-skeleton')).toBeVisible({ timeout: 3000 });
    await expect(page.getByTestId('daily-brief-card')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('recommendation-skeleton')).toHaveCount(0);
    await expect(page.getByTestId('recommended-next-step')).toBeVisible();
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls, 'cumulative layout shift').toBeLessThanOrEqual(0.1);
  });
});

test.describe('feature: session expiry (RES-04)', () => {
  test.use({ persona: 'P03-struggling' });

  test('RES-04 an expired token mid-practice keeps the typed answer, shows a retry error, and the retry works once the session is valid again', async ({ page }) => {
    test.setTimeout(180000);
    await dismissDailyBrief(page);
    await startPracticeMode(page);
    await sendTextAnswer(page, 'First answer before the session expires.');

    let expired = true;
    let rejected = 0;
    await page.route('**/auth/v1/token*', async (route) => {
      if (!expired) { await route.fallback(); return; }
      await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid Refresh Token: Refresh Token Not Found' }) });
    });
    await page.route('**/transcript', async (route) => {
      let body: Record<string, unknown> = {};
      try { body = route.request().postDataJSON() as Record<string, unknown>; } catch { body = {}; }
      if (expired && typeof body.transcript === 'string' && body.transcript.length > 0) {
        rejected += 1;
        await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Invalid JWT' }) });
        return;
      }
      await route.fallback();
    });

    const unique = 'Second answer typed after the session expired.';
    const input = page.getByTestId('centerpanel-input');
    await input.fill(unique);
    await page.getByTestId('centerpanel-send').click();

    await expect(page.getByRole('alert').filter({ hasText: /couldn't send\. try again/i })).toBeVisible({ timeout: 30000 });
    expect(rejected).toBeGreaterThan(0);
    // The app says what happened instead of showing the server's raw text (UIF-0012).
    await expect(page.getByRole('alert').filter({ hasText: /session expired.*sign in again/i })).toBeVisible();
    await expect(page.getByText('Invalid JWT')).toHaveCount(0);
    // No data loss: the text is still in the composer and was not added to the history.
    await expect(input).toHaveValue(unique);
    await expect(page.getByTestId('conversation-history-log')).not.toContainText(unique);
    // The first answer is still there.
    await expect(page.getByTestId('conversation-history-log')).toContainText('First answer before the session expires.');

    expired = false;
    const sent = page.waitForResponse((res) => res.url().includes('/transcript') && res.request().method() === 'POST', { timeout: 30000 });
    await page.getByTestId('centerpanel-send').click();
    expect((await sent).status()).toBe(200);
    await expect(input).toHaveValue('');
    await expect(page.getByTestId('conversation-history-log')).toContainText(unique);
  });
});
