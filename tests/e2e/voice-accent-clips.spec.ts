import { test, expect, type Page, type Route } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';
import { mockCompleteSession, SILENT_MP3_BASE64 } from './fixtures/network';
import { installControllableMicrophone, speakCivicsClip } from './fixtures/audio';
import { hasCivicsCorpus, type CivicsAccent } from '../fixtures/audio/civicsClips';
import { startLearningMode } from './fixtures/activity';

// One real answer clip per generated accent. q-127 tails on "military service"
// for arabic/indian/spanish/us_english. Long french sentences are unreliable
// on the browser's quantized-tiny tier (hallucinations/repetition loops), so
// the french turn uses the short q-007 clip ("Twenty-seven"), which has no
// internal pause and transcribes reliably under the production conditioner.
const TURNS: ReadonlyArray<{
  accent: CivicsAccent;
  itemId: string;
  keyword: string;
}> = [
  { accent: 'us_english', itemId: 'q-127', keyword: 'military service' },
  { accent: 'indian', itemId: 'q-127', keyword: 'military service' },
  { accent: 'spanish', itemId: 'q-127', keyword: 'military service' },
  { accent: 'arabic', itemId: 'q-127', keyword: 'military service' },
  { accent: 'french', itemId: 'q-007', keyword: '27' },
];

function silentTurn(responseText: string, verdict: string | null = null) {
  return {
    responseText,
    audioData: SILENT_MP3_BASE64,
    verdict,
    needsConfirmation: false,
    nextItemId: 'q-002',
    nextQuestion: null,
  };
}

function isMetadataRequest(body: Record<string, unknown>): boolean {
  return body.welcomeBanner === true
    || body.sessionStart === true
    || body.modeGoalResponse === true
    || body.modeTransition === true;
}

function activitySummaryTurn(body: Record<string, unknown>) {
  return {
    activityId: body.activityId,
    mode: 'practice',
    outcome: null,
    answered: 0,
    correct: 0,
    partial: 0,
    incorrect: 0,
  };
}

test.describe('Voice mode across generated accent clips', () => {
  // ALLOW_SKIP: local-only civics answer corpus (civics-answers) at tests/fixtures/audio; restore it or set CIVICS_AUDIO_DIR.
  test.skip(!hasCivicsCorpus('answers'), 'local-only civics answer corpus is absent');

  test.beforeEach(async ({ context, page }) => {
    await installControllableMicrophone(page);
    await ensureAuthenticated(context, page);
  });

  async function startVoice(page: Page) {
    const micButton = page.getByTestId('voicehub-mic-button');
    await expect(micButton).toBeEnabled({ timeout: 120000 });
    await micButton.click();
    const consentAccept = page.getByTestId('mic-consent-accept');
    await consentAccept.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    if (await consentAccept.isVisible().catch(() => false)) {
      await consentAccept.click();
    }
    await expect(micButton).toHaveAttribute('aria-label', 'Pause', { timeout: 120000 });
    return micButton;
  }

  test('transcribes a real answer clip from each of the five generated accents', async ({ page }) => {
    test.setTimeout(420000);
    const voiceRequests: Array<Record<string, unknown>> = [];

    await page.route('**/transcript', async (route: Route) => {
      const body = (route.request().postDataJSON() as Record<string, unknown> | null) ?? {};
      if (body.silenceNudge === true) {
        await route.fulfill({ status: 200, json: silentTurn('') });
        return;
      }
      if (body.welcomeBanner === true) {
        await route.fulfill({ status: 200, json: { responseText: 'A short daily note.', isNewUser: false } });
        return;
      }
      if (body.activitySummary === true) {
        await route.fulfill({ status: 200, json: activitySummaryTurn(body) });
        return;
      }
      if (isMetadataRequest(body)) {
        await route.fulfill({ status: 200, json: silentTurn('Here is the next question.') });
        return;
      }
      if (typeof body.transcript === 'string' && body.inputMethod === 'voice') {
        voiceRequests.push(body);
        await route.fulfill({
          status: 200,
          json: silentTurn(`Tutor reply ${voiceRequests.length}.`, 'correct'),
        });
        return;
      }
      await route.fulfill({ status: 200, json: silentTurn('Here is the next question.') });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const micButton = await startVoice(page);
    const status = page.getByTestId('app-status-island');
    const log = page.getByTestId('conversation-history-log');
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
    await page.waitForTimeout(1000);

    for (let index = 0; index < TURNS.length; index += 1) {
      const turn = TURNS[index];
      await speakCivicsClip(page, {
        edition: '2020-128',
        itemId: turn.itemId,
        accent: turn.accent,
        corpus: 'answers',
      });

      await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBe(index + 1);
      const request = voiceRequests[index];
      const transcript = String(request.transcript ?? '').trim().toLowerCase();
      expect(transcript.length, `${turn.accent} transcript is non-empty`).toBeGreaterThan(0);
      expect(transcript, `${turn.accent} transcript keyword`).toContain(turn.keyword);
      expect(request.inputMethod).toBe('voice');

      await expect(log).toContainText(`Tutor reply ${index + 1}.`, { timeout: 30000 });
      await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
      // Let the VAD settle after the tutor reply before the next accent clip.
      await page.waitForTimeout(1000);
    }

    expect(voiceRequests).toHaveLength(TURNS.length);
    await micButton.click();
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
  });
});
