import { test, expect, type Route } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';
import { mockCompleteSession, SILENT_MP3_BASE64 } from './fixtures/network';
import { installControllableMicrophone, speakCivicsClip } from './fixtures/audio';
import { hasCivicsCorpus } from '../fixtures/audio/civicsClips';
import { startLearningMode } from './fixtures/activity';

const ASSISTANT_REPLY = 'I heard your civics answer.';

function startTurn(responseText = 'Here is the next question.') {
  return {
    responseText,
    audioData: SILENT_MP3_BASE64,
    verdict: null,
    needsConfirmation: false,
    nextItemId: 'q-001',
    nextQuestion: null,
  };
}

test.describe('Voice civics answer clips', () => {
  // ALLOW_SKIP: local-only generated civics answer corpus at tests/fixtures/audio/civics-answers; restore it or set CIVICS_AUDIO_DIR to run this real-clip test.
  test.skip(!hasCivicsCorpus(), 'local-only civics audio corpus is absent');

  test.beforeEach(async ({ context, page }) => {
    await installControllableMicrophone(page);
    await ensureAuthenticated(context, page);
  });

  test('speaks a generated civics answer clip and sends the Whisper transcript', async ({ page }) => {
    test.setTimeout(300000);
    const answerRequests: Array<Record<string, unknown>> = [];

    await page.route('**/transcript', async (route: Route) => {
      const body = (route.request().postDataJSON() as Record<string, unknown> | null) ?? {};

      if (body.silenceNudge === true) {
        await route.fulfill({ status: 200, json: startTurn('') });
        return;
      }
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
      if (body.sessionStart === true || body.modeGoalResponse === true || body.modeTransition === true) {
        await route.fulfill({ status: 200, json: startTurn() });
        return;
      }
      if (typeof body.transcript === 'string') {
        answerRequests.push(body);
        await route.fulfill({
          status: 200,
          json: {
            responseText: ASSISTANT_REPLY,
            audioData: SILENT_MP3_BASE64,
            verdict: 'correct',
            needsConfirmation: false,
            nextItemId: 'q-002',
            nextQuestion: null,
            activityProgress: {
              answered: 1,
              setSize: 5,
              complete: false,
              endReason: null,
            },
          },
        });
        return;
      }
      await route.fulfill({ status: 200, json: startTurn() });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const micButton = page.getByTestId('voicehub-mic-button');
    await expect(micButton).toBeEnabled({ timeout: 120000 });
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode');
    await micButton.click();

    const consentAccept = page.getByTestId('mic-consent-accept');
    await consentAccept.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    if (await consentAccept.isVisible().catch(() => false)) {
      await consentAccept.click();
    }

    await expect(micButton).toHaveAttribute('aria-label', 'Pause', { timeout: 120000 });
    await expect(page.getByTestId('app-status-island')).toContainText(/Listening|Ready/, {
      timeout: 30000,
    });

    await speakCivicsClip(page, {
      edition: '2020-128',
      itemId: 'q-127',
      accent: 'us_english',
    });

    await expect.poll(() => answerRequests.length, { timeout: 120000 }).toBeGreaterThan(0);
    const answerBody = answerRequests[0];
    expect(typeof answerBody.transcript).toBe('string');
    expect(String(answerBody.transcript).toLowerCase()).toContain('soldiers');
    expect(answerBody.inputMethod).toBe('voice');

    await expect(page.getByTestId('conversation-history-log')).toContainText(ASSISTANT_REPLY, {
      timeout: 30000,
    });

    await expect(page.getByTestId('app-status-island')).toContainText(/Listening|Ready/, {
      timeout: 30000,
    });
    await micButton.click();
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
  });
});
