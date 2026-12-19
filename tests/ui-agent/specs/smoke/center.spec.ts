import { test, expect } from '../../fixtures/uiTest';
import { sendTextAnswer, startPracticeMode } from '../../fixtures/uiActions';
import { getAdminClient } from '../../seed/seedPersona';

test.describe('smoke: center panel', () => {
  test('CTR-01 typing an answer shows learner line and next tutor reply; input clears', async ({ page }) => {
    await startPracticeMode(page);
    const history = page.getByTestId('conversation-history-log');
    const before = await history.locator('p, div').count();
    await sendTextAnswer(page, 'The supreme law of the land is the Constitution.');
    await expect(history).toContainText('Correct! Here is the next question.', { timeout: 20000 });
    expect(await history.locator('p, div').count()).toBeGreaterThan(before);
    await expect(page.getByTestId('centerpanel-input')).toHaveValue('');
  });

  test('CTR-11 practice exit: ring opens dialog; cancel keeps session; confirm ends it', async ({ page, uiSession }) => {
    await startPracticeMode(page);
    const exitButton = page.getByTestId('activity-exit-button');
    await expect(exitButton).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('activity-exit-ring')).toBeVisible();

    await exitButton.click();
    await expect(page.getByText('End this practice?')).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /keep going/i }).click();
    await expect(page.getByText('End this practice?')).toHaveCount(0);
    await expect(page.getByTestId('centerpanel-input')).toBeEnabled();

    await exitButton.click();
    await page.getByRole('button', { name: /^end practice$/i }).click();
    await expect(page.getByTestId('centerpanel-input')).toHaveCount(0, { timeout: 20000 });

    const db = getAdminClient();
    await expect.poll(async () => {
      const { data } = await db
        .from('learning_activities')
        .select('ended_at')
        .eq('user_id', uiSession.seeded.userId)
        .order('started_at', { ascending: false })
        .limit(1);
      return Boolean(data?.[0]?.ended_at);
    }, { timeout: 15000 }).toBe(true);
  });
});
