import { test, expect, type Page, type Route } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';
import { mockCompleteSession, SILENT_MP3_BASE64 } from './fixtures/network';
import {
  installControllableMicrophone,
  speakCivicsClip,
  getCivicsClip,
  getCivicsClipBase64,
} from './fixtures/audio';
import { hasCivicsCorpus } from '../fixtures/audio/civicsClips';
import { startLearningMode } from './fixtures/activity';

const EDITION = '2020-128';
const Q127 = { edition: EDITION, itemId: 'q-127', accent: 'us_english' } as const;
const Q034 = { edition: EDITION, itemId: 'q-034', accent: 'us_english' } as const;

function questionAudioTurn(item: { edition: '2020-128'; itemId: string; accent: 'us_english' }) {
  const clip = getCivicsClip(item.edition, item.itemId, item.accent, 'questions');
  return {
    responseText: clip.spoken_answer,
    audioData: getCivicsClipBase64(item.edition, item.itemId, item.accent, 'questions'),
    verdict: null,
    needsConfirmation: false,
    nextItemId: item.itemId,
    nextQuestion: null,
  };
}

function silentTurn(responseText = 'Here is the next question.', verdict: string | null = null) {
  return {
    responseText,
    audioData: SILENT_MP3_BASE64,
    verdict,
    needsConfirmation: false,
    nextItemId: 'q-034',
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

test.describe('Voice full audio mode (questions + answers)', () => {
  // ALLOW_SKIP: local-only civics audio corpora (civics-questions + civics-answers); restore them or set CIVICS_AUDIO_DIR.
  test.skip(!hasCivicsCorpus('questions') || !hasCivicsCorpus('answers'), 'local-only civics audio corpus is absent');

  test.beforeEach(async ({ context, page }) => {
    await installControllableMicrophone(page);
    await ensureAuthenticated(context, page);
  });

  /** Enter practice mode, open the mic, accept consent, wait until voice mode is on. */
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

  test('plays the generated civics question clip and sends the learner\'s answer clip', async ({ page }) => {
    test.setTimeout(300000);
    const voiceRequests: Array<Record<string, unknown>> = [];

    await page.route('**/transcript', async (route: Route) => {
      const body = (route.request().postDataJSON() as Record<string, unknown> | null) ?? {};
      if (body.silenceNudge === true) {
        // Keep the silence nudge inert so its fallback cannot overlap a turn.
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
        await route.fulfill({ status: 200, json: silentTurn() });
        return;
      }
      if (typeof body.transcript === 'string') {
        voiceRequests.push(body);
        // The turn narrates the real q-127 question clip through the app's
        // HTMLAudioElement.
        await route.fulfill({ status: 200, json: questionAudioTurn(Q127) });
        return;
      }
      await route.fulfill({ status: 200, json: silentTurn() });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const micButton = await startVoice(page);
    const status = page.getByTestId('app-status-island');
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
    await page.waitForTimeout(1000);

    // Answer side: the learner answers with the matching real answer clip.
    await speakCivicsClip(page, Q127);

    await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBeGreaterThan(0);
    const body = voiceRequests[0];
    expect(typeof body.transcript).toBe('string');
    expect(String(body.transcript).toLowerCase()).toContain('military service');
    expect(body.inputMethod).toBe('voice');

    // Question side: the app is playing the real question clip through its
    // HTMLAudioElement; wait for that narration to finish.
    await expect(status).toContainText(/Speaking/, { timeout: 60000 });
    await expect(page.getByTestId('conversation-history-log')).toContainText('What is Memorial Day?', {
      timeout: 30000,
    });
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
    await micButton.click();
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
  });

  test('speaks a generated civics answer clip and shows the tutor reply', async ({ page }) => {
    test.setTimeout(300000);
    const voiceRequests: Array<Record<string, unknown>> = [];

    await page.route('**/transcript', async (route: Route) => {
      const body = (route.request().postDataJSON() as Record<string, unknown> | null) ?? {};
      if (body.silenceNudge === true) {
        // Keep the silence nudge inert so its fallback cannot overlap a turn.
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
        await route.fulfill({ status: 200, json: silentTurn() });
        return;
      }
      if (typeof body.transcript === 'string') {
        voiceRequests.push(body);
        await route.fulfill({ status: 200, json: silentTurn('Here is the next question.', 'correct') });
        return;
      }
      await route.fulfill({ status: 200, json: silentTurn() });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const micButton = await startVoice(page);
    await expect(page.getByTestId('app-status-island')).toContainText(/Listening|Ready/, { timeout: 60000 });

    // Answer-side: the user speaks the civics answer.
    await speakCivicsClip(page, Q127);

    await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBeGreaterThan(0);
    const body = voiceRequests[0];
    const transcript = String(body.transcript ?? '').trim().toLowerCase();
    expect(transcript.length).toBeGreaterThan(0);
    expect(transcript).toContain('military service');
    expect(body.inputMethod).toBe('voice');

    await expect(page.getByTestId('conversation-history-log')).toContainText('Here is the next question.', {
      timeout: 30000,
    });

    await micButton.click();
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
  });

  test('completes two full voice turns: question clip, answer clip, next question clip, next answer clip', async ({ page }) => {
    test.setTimeout(360000);
    const voiceRequests: Array<Record<string, unknown>> = [];

    await page.route('**/transcript', async (route: Route) => {
      const body = (route.request().postDataJSON() as Record<string, unknown> | null) ?? {};
      if (body.silenceNudge === true) {
        // Keep the silence nudge inert so its fallback cannot overlap a turn.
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
        await route.fulfill({ status: 200, json: silentTurn() });
        return;
      }
      if (typeof body.transcript === 'string') {
        voiceRequests.push(body);
        if (voiceRequests.length === 1) {
          // After the learner answers q-127, narrate the next question (q-034).
          await route.fulfill({ status: 200, json: questionAudioTurn(Q034) });
          return;
        }
        await route.fulfill({ status: 200, json: silentTurn('Correct! Both answers are graded.', 'correct') });
        return;
      }
      await route.fulfill({ status: 200, json: silentTurn() });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const micButton = await startVoice(page);
    const status = page.getByTestId('app-status-island');
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });

    // Turn 1: learner answers q-127 with the answer clip.
    await speakCivicsClip(page, Q127);
    await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBe(1);

    // Turn 2 question: the app narrates q-034 with the real question clip.
    await expect(status).toContainText(/Speaking/, { timeout: 60000 });
    await expect(page.getByTestId('conversation-history-log')).toContainText(
      'Who elects members of the House of Representatives?',
      { timeout: 30000 },
    );
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });

    // Turn 2 answer: learner answers q-034 with the answer clip.
    await speakCivicsClip(page, Q034);
    await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBe(2);

    const transcripts = voiceRequests.map((b) => String(b.transcript ?? '').toLowerCase());
    expect(transcripts.some((t) => t.includes('military service'))).toBe(true);
    expect(transcripts.some((t) => t.includes('district'))).toBe(true);
    expect(voiceRequests.every((b) => b.inputMethod === 'voice')).toBe(true);

    await expect(page.getByTestId('conversation-history-log')).toContainText('Correct! Both answers are graded.', {
      timeout: 30000,
    });
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });

    await micButton.click();
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
  });
});
