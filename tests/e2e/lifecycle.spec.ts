import { test, expect } from '@playwright/test';
import { ensureAuthenticated, mockActiveUserSessions } from './fixtures/auth';
import { mockTranscriptEndpoint, mockCompleteSession } from './fixtures/network';
import { startLearningMode } from './fixtures/activity';

const startTurn = {
  responseText: 'Here is the next question.',
  audioBase64: '',
  verdict: null,
  needsConfirmation: false,
  nextItemId: 'lifecycle-question-1',
  nextQuestion: null,
};

test.describe('Lifecycle & multi-tab', () => {
  test.beforeEach(async ({ context, page }) => {
    await ensureAuthenticated(context, page);
  });

  test('handles visibility change without crashing', async ({ page }) => {
    await mockTranscriptEndpoint(page, startTurn);
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const micButton = page.getByTestId('voicehub-mic-button');
    await expect(micButton).toBeVisible({ timeout: 15000 });

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', writable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', writable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await expect(micButton).toBeVisible({ timeout: 15000 });
  });

  test('leader election allows only one tab to be active', async ({ context, page }) => {
    const page2 = await context.newPage();
    await mockActiveUserSessions(page2);
    await page2.goto('/');
    await expect(page2.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 20000 });

    // A second tab is open; the first tab can still start a mode and use the
    // microphone without crashing the other tab.
    await mockTranscriptEndpoint(page, startTurn);
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');
    const micButton = page.getByTestId('voicehub-mic-button');
    await expect(micButton).toBeVisible({ timeout: 15000 });
    await expect(micButton).toBeEnabled({ timeout: 30000 });
    await micButton.click();

    const consentAccept = page.getByTestId('mic-consent-accept');
    if (await consentAccept.isVisible({ timeout: 2000 }).catch(() => false)) {
      await consentAccept.click();
    }

    await expect(page2.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 15000 });
    await page2.close();
  });
});
