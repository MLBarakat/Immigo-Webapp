import { test, expect } from '../../../fixtures/uiTest';
import { startPracticeMode } from '../../../fixtures/uiActions';

test.describe('feature: header', () => {
  test.use({ persona: 'P03-struggling' });


  test('HDR-03 notifications panel opens from desktop header and closes on Escape and outside click', async ({ page }) => {
    const bell = page.getByRole('button', { name: /open notifications/i });
    await expect(bell).toBeVisible({ timeout: 30000 });
    await bell.click();

    const dialog = page.getByRole('dialog', { name: /notifications & reminders/i });
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByText('Welcome to ImmiGO')).toBeVisible();
    await expect(dialog.locator('#notifications-title + span')).toHaveText('1');
    await expect(dialog.getByLabel('Unread notification').first()).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 10000 });

    await bell.click();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await page.mouse.click(10, 300);
    await expect(dialog).toBeHidden({ timeout: 10000 });
  });

  test('HDR-05 status island and composer follow each learning mode', async ({ page, uiSession }) => {
    const island = page.getByTestId('app-status-island');
    const input = page.getByTestId('centerpanel-input');

    // Idle before any activity: the island is Ready and the Daily Brief asks
    // the learner to choose how to start.
    await expect(island).toContainText('Ready', { timeout: 30000 });
    await expect(page.getByTestId('ended-composer')).toHaveAttribute('data-situation', 'chooseStart');

    // Practice Mode through the real Controls radio.
    await startPracticeMode(page);
    await expect(input).toHaveAttribute('placeholder', 'Type your answer…');
    await expect(island).toContainText('Ready');

    // A turn moves the island to Thinking and back to Ready.
    const mocks = uiSession.mocks;
    expect(mocks).toBeTruthy();
    mocks!.transcriptDelayMs = 1200;
    await input.fill('The Constitution is the supreme law of the land.');
    await page.getByTestId('centerpanel-send').click();
    await expect(island).toContainText('Thinking…', { timeout: 8000 });
    mocks!.transcriptDelayMs = 0;
    await expect(island).toContainText('Ready', { timeout: 20000 });

    // Study Mode: an active activity is exited through the switch dialog.
    await page.locator('label').filter({ hasText: /Study Mode/i }).first().click();
    const dialog = page.getByTestId('activity-exit-dialog');
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog).toContainText(/end this practice and start study/i);
    await dialog.getByRole('button', { name: /^switch$/i }).click();
    await expect(input).toHaveAttribute('placeholder', 'Type your answer or ask a question…', { timeout: 30000 });
    // The Study activity must be active before another mode switch can prompt.
    await expect(page.getByTestId('activity-exit-button')).toBeVisible({ timeout: 30000 });
    await expect(island).toContainText('Ready', { timeout: 30000 });

    // Interview Simulation: same dialog, then the standard composer returns.
    await page.locator('label').filter({ hasText: /Interview Simulation/i }).first().click();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog).toContainText(/end this study and start interview simulation/i);
    await dialog.getByRole('button', { name: /^switch$/i }).click();
    await expect(input).toHaveAttribute('placeholder', 'Type your answer to the officer…', { timeout: 30000 });
    await expect(page.getByTestId('activity-exit-button')).toBeVisible({ timeout: 30000 });
    await expect(island).toContainText('Ready', { timeout: 30000 });
  });
});
