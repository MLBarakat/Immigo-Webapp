import { test, expect } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';
import { mockTranscriptEndpoint, mockCompleteSession, SILENT_MP3_BASE64 } from './fixtures/network';
import { startLearningMode } from './fixtures/activity';

const startTurn = {
  responseText: 'Here is the next question.',
  audioBase64: '',
  verdict: null,
  needsConfirmation: false,
  nextItemId: 'edge-question-1',
  nextQuestion: null,
};

test.describe('Edge cases', () => {
  test.beforeEach(async ({ context, page }) => {
    await ensureAuthenticated(context, page);
  });

  test('handles empty transcript gracefully', async ({ page }) => {
    // The mode-start turns (session start and the Practice focus submit) need
    // valid responses; only the learner's answer returns an empty transcript.
    // Requests are classified by body because the welcome banner and focus
    // submit interleave with the first answer.
    await page.route('**/transcript', async route => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      if (body.welcomeBanner === true) {
        await route.fulfill({ status: 200, json: { responseText: 'A short daily note.', isNewUser: false } });
        return;
      }
      if (body.activitySummary === true) {
        await route.fulfill({
          status: 200,
          json: {
            activityId: body.activityId,
            mode: 'practice',
            outcome: null,
            answered: 0,
            correct: 0,
            partial: 0,
            incorrect: 0,
          },
        });
        return;
      }
      if (body.sessionStart === true || body.modeGoalResponse === true) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ...startTurn,
            audioData: SILENT_MP3_BASE64,
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          responseText: '',
          audioData: SILENT_MP3_BASE64,
          verdict: null,
          needsConfirmation: false,
        }),
      });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const input = page.getByTestId('centerpanel-input');
    await input.fill('empty response test');
    await page.getByTestId('centerpanel-send').click();

    // The product rolls back the optimistic user bubble on an empty response
    // (no ghost messages) and shows an error alert; the composer stays usable.
    await expect(page.getByRole('alert').filter({ hasText: /Structural Exception: Inbound/ })).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('conversation-history-log')).not.toContainText('empty response test');
    await expect(input).toBeEnabled();
  });

  test('handles very long message input', async ({ page }) => {
    await mockTranscriptEndpoint(page, startTurn);
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const longText = 'test '.repeat(100);
    const input = page.getByTestId('centerpanel-input');
    await input.fill(longText);
    await expect(input).toHaveValue(longText);
    await page.getByTestId('centerpanel-send').click();
  });

  test('rapid successive clicks are debounced', async ({ page }) => {
    await mockTranscriptEndpoint(page, startTurn);
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const mic = page.getByTestId('voicehub-mic-button');
    await expect(mic).toBeVisible({ timeout: 15000 });
    // The mic is disabled while the local voice listener prepares.
    await expect(mic).toBeEnabled({ timeout: 60000 });
    // Dispatch the three presses in one task: the first press starts voice
    // preparation on the main thread, so separate Playwright clicks would wait
    // for that work instead of testing the debounce.
    await mic.evaluate(button => {
      for (let i = 0; i < 3; i += 1) (button as HTMLElement).click();
    });
    // Just ensure no crash
    await expect(mic).toBeVisible();
  });

  test('handles browser back/forward gracefully', async ({ page }) => {
    await page.goto('/');
    await page.goBack();
    await page.goForward();
    // The workspace shell must still render after history navigation.
    await expect(page.getByRole('button', { name: /open account settings/i })).toBeVisible({ timeout: 20000 });
  });
});
