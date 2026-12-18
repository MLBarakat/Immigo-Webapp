import { test, expect } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';
import { mockTranscriptEndpoint, mockCompleteSession } from './fixtures/network';
import { installSyntheticSpeech } from './fixtures/audio';
import { startLearningMode } from './fixtures/activity';

test.describe('Voice conversation roundtrip', () => {
  test.beforeEach(async ({ context, page }) => {
    await installSyntheticSpeech(page);
    await ensureAuthenticated(context, page);
  });

  test('starts voice session and renders assistant response', async ({ page }) => {
    await mockTranscriptEndpoint(page, {
      responseText: 'I heard you. Here is your response.',
      audioBase64: '',
      verdict: null,
      needsConfirmation: false,
      nextItemId: null,
      nextQuestion: null,
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    // Tap mic/start. The Whisper model loads asynchronously after the mode
    // starts, so wait for the button to be enabled, not just visible.
    const micButton = page.getByTestId('voicehub-mic-button');
    await expect(micButton).toBeEnabled({ timeout: 60000 });
    await micButton.click();

    // If the consent modal appears, accept it. `isVisible()` does not wait, so
    // give the dialog a bounded chance to mount before checking it.
    const consentAccept = page.getByTestId('mic-consent-accept');
    await consentAccept.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    if (await consentAccept.isVisible().catch(() => false)) {
      await consentAccept.click();
    }

    // Wait for assistant response in history
    const log = page.getByTestId('conversation-history-log');
    await expect(log).toContainText('I heard you.', { timeout: 60000 });
  });
});
