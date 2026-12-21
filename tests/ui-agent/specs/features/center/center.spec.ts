import { test, expect } from '../../../fixtures/uiTest';
import { startPracticeMode } from '../../../fixtures/uiActions';
import { getAdminClient } from '../../../seed/seedPersona';

test.describe('feature: center panel', () => {
  test.describe('P05 returning learner', () => {
    test.use({ persona: 'P05-returning' });

    test('CTR-02 composer is disabled and announced while the focus choice is pending', async ({ page, uiSession }) => {
      await expect(page.getByTestId('recommended-next-step')).toBeVisible({ timeout: 30000 });
      await startPracticeMode(page);
      const input = page.getByTestId('centerpanel-input');
      await expect(input).toHaveAttribute('placeholder', 'Type your answer…');

      // The server only gates the composer while a Practice/Study focus choice
      // is pending (modeGoalPending).
      const mocks = uiSession.mocks;
      expect(mocks).toBeTruthy();
      mocks!.focusGate = true;

      await page.locator('label').filter({ hasText: /Study Mode/i }).first().click();
      const switchDialog = page.getByTestId('activity-exit-dialog');
      await expect(switchDialog).toBeVisible({ timeout: 10000 });
      await switchDialog.getByRole('button', { name: /^switch$/i }).click();

      const focusCard = page.getByTestId('focus-onboarding-card');
      await expect(focusCard).toBeVisible({ timeout: 20000 });
      await expect(focusCard).toContainText('Choose your focus');
      await expect(page.getByTestId('composer-locked-announcement')).toHaveText(/choose your focus to unlock the answer box/i);
      await expect(input).toBeDisabled();

      await focusCard.getByRole('button', { name: /^continue$/i }).click();
      await expect(input).toBeEnabled({ timeout: 30000 });
      await expect(page.getByTestId('composer-locked-announcement')).toHaveCount(0);
      await expect(input).toHaveAttribute('placeholder', 'Type your answer or ask a question…');
    });
  });

  test.describe('P03 struggling learner', () => {
    test.use({ persona: 'P03-struggling' });

    test('CTR-03 mic button starts a voice session with the fake stream and stops again', async ({ page }) => {
      test.setTimeout(240000);
      await startPracticeMode(page);
      const micButton = page.getByTestId('voicehub-mic-button');
      await expect(micButton).toBeVisible({ timeout: 30000 });
      await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
      await expect(micButton).toBeEnabled({ timeout: 90000 });

      await micButton.click();
      const consentAccept = page.getByTestId('mic-consent-accept');
      await consentAccept.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      if (await consentAccept.isVisible().catch(() => false)) {
        await consentAccept.click();
      }

      await expect(micButton).toHaveAttribute('aria-label', 'Pause', { timeout: 90000 });
      await expect(page.getByTestId('app-status-island')).toContainText(/Listening|Ready/, { timeout: 30000 });

      await micButton.click();
      await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
    });

    test('CTR-12 ending practice replaces the composer with the locked ended line', async ({ page, uiSession }) => {
      await startPracticeMode(page);
      const exitButton = page.getByTestId('activity-exit-button');
      await expect(exitButton).toBeVisible({ timeout: 10000 });
      await exitButton.click();
      await page.getByRole('button', { name: /^end practice$/i }).click();

      const ended = page.getByTestId('ended-composer');
      await expect(ended).toBeVisible({ timeout: 20000 });
      await expect(ended).toHaveAttribute('data-situation', 'practiceEnded');
      await expect(ended).toContainText(/this practice has ended/i);
      await expect(page.getByTestId('centerpanel-input')).toHaveCount(0);
      await expect(page.getByTestId('centerpanel-send')).toHaveCount(0);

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
});
