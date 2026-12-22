import { test, expect } from '../../../fixtures/uiTest';
import { dismissDailyBrief, startPracticeMode } from '../../../fixtures/uiActions';
import { expectNoHorizontalOverflow } from '../../../fixtures/layoutAssertions';

/**
 * Composer edge cases. CTR-01 covers the happy path; these cover the inputs a
 * real learner produces by accident: blank text, Enter vs Shift+Enter, double
 * submit, markup in an answer, and a very long answer.
 */
test.describe('feature: composer edge cases', () => {
  test.use({ persona: 'P03-struggling' });

  test('CTR-13 blank text cannot be sent; Enter sends once; Shift+Enter keeps a line break', async ({ page, uiSession }) => {
    test.setTimeout(180000);
    const mocks = uiSession.mocks;
    expect(mocks).toBeTruthy();
    await dismissDailyBrief(page);
    await startPracticeMode(page);

    const input = page.getByTestId('centerpanel-input');
    const send = page.getByTestId('centerpanel-send');
    const sentTexts = () => mocks!.requests.transcript
      .map((row) => (typeof row.transcript === 'string' ? row.transcript : ''))
      .filter((text) => text.length > 0);
    const before = sentTexts().length;

    // Empty and whitespace-only: Send stays disabled and Enter does nothing.
    await expect(send).toBeDisabled();
    await input.fill('   \n  ');
    await expect(send).toBeDisabled();
    await input.press('Enter');
    await expect(input).toHaveValue('   \n  ');
    expect(sentTexts().length).toBe(before);

    // Shift+Enter inserts a line break instead of sending.
    await input.fill('');
    await input.pressSequentially('first line');
    await input.press('Shift+Enter');
    await input.pressSequentially('second line');
    await expect(input).toHaveValue('first line\nsecond line');
    expect(sentTexts().length).toBe(before);

    // Enter sends the trimmed text exactly once, even when Enter is pressed twice quickly.
    await input.fill('  The President signs bills into law.  ');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/transcript') && res.request().method() === 'POST', { timeout: 30000 }),
      (async () => {
        await input.press('Enter');
        await input.press('Enter');
      })(),
    ]);
    await expect(input).toHaveValue('');
    await expect(page.getByTestId('conversation-history-log')).toContainText('The President signs bills into law.');
    await expect.poll(sentTexts, { timeout: 10000 }).toEqual(
      expect.arrayContaining(['The President signs bills into law.']),
    );
    expect(sentTexts().filter((text) => text.includes('President signs bills')).length).toBe(1);
    expect(sentTexts().every((text) => text === text.trim())).toBe(true);
  });

  test('CTR-14 markup in an answer is shown as text and never executes', async ({ page }) => {
    test.setTimeout(180000);
    await dismissDailyBrief(page);
    await startPracticeMode(page);
    await page.evaluate(() => { (window as unknown as { __xss?: number }).__xss = 0; });

    const payload = '<img src=x onerror="window.__xss=1"> <script>window.__xss=2</script> <b>bold?</b>';
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });
    await input.fill(payload);
    const sent = page.waitForResponse((res) => res.url().includes('/transcript') && res.request().method() === 'POST', { timeout: 30000 });
    await page.getByTestId('centerpanel-send').click();
    await sent;

    const log = page.getByTestId('conversation-history-log');
    await expect(log).toContainText('<img src=x onerror="window.__xss=1">', { timeout: 15000 });
    await expect(log).toContainText('<b>bold?</b>');
    await expect(log.locator('img[src="x"]')).toHaveCount(0);
    await expect(log.locator('script')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBe(0);
  });

  test('CTR-15 a very long unbroken answer wraps inside the chat and does not widen the page', async ({ page }) => {
    test.setTimeout(180000);
    await dismissDailyBrief(page);
    await startPracticeMode(page);

    const longWord = 'Constitution'.repeat(120); // 1,440 characters, no spaces
    const input = page.getByTestId('centerpanel-input');
    await expect(input).toBeEnabled({ timeout: 30000 });
    await input.fill(longWord);
    // The composer itself must stay a bounded height while holding long text.
    const box = await input.boundingBox();
    expect(box?.height ?? 0).toBeLessThanOrEqual(130);
    const sent = page.waitForResponse((res) => res.url().includes('/transcript') && res.request().method() === 'POST', { timeout: 30000 });
    await page.getByTestId('centerpanel-send').click();
    await sent;

    const log = page.getByTestId('conversation-history-log');
    await expect(log).toContainText(longWord.slice(0, 60), { timeout: 15000 });
    await expectNoHorizontalOverflow(page, 'long unbroken answer');
    const bubbleBox = await log.getByText(longWord.slice(0, 60)).first().boundingBox();
    const logBox = await log.boundingBox();
    expect(bubbleBox).toBeTruthy();
    expect(logBox).toBeTruthy();
    expect(bubbleBox!.x + bubbleBox!.width).toBeLessThanOrEqual(logBox!.x + logBox!.width + 1);
  });
});
