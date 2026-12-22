import { test, expect } from '../../../fixtures/uiTest';
import { dismissDailyBrief, startPracticeMode } from '../../../fixtures/uiActions';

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
