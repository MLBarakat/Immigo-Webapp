import { test, expect, type Page, type Route } from '@playwright/test';
import { ensureAuthenticated } from './fixtures/auth';
import { mockCompleteSession, SILENT_MP3_BASE64 } from './fixtures/network';
import {
  installControllableMicrophone,
  speakCivicsClip,
  getCivicsClipBase64,
} from './fixtures/audio';
import type { PlaybackLeakage } from '../fixtures/audio/controllableMicrophone';
import { hasCivicsCorpus } from '../fixtures/audio/civicsClips';
import { startLearningMode } from './fixtures/activity';

const EDITION = '2020-128';
const ITEM_ID = 'q-127';
const QUESTION_TEXT = 'What is Memorial Day?';
// A longer (6.5 s) real question narration gives the bleed a reliable window
// to overlap with the app's own playback.
const OPENING_ITEM_ID = 'q-004';
const OPENING_QUESTION = 'The U.S. Constitution starts with the words "We the People." What does "We the People" mean?';
// A barge-in interrupts narration mid-sentence, so the revealed text may stop
// before the final word. Assert on the sentence the reveal always reaches.
const OPENING_QUESTION_REVEALED = 'The U.S. Constitution starts with the words "We the People."';
const QUESTION_CLIP = {
  edition: EDITION,
  itemId: ITEM_ID,
  accent: 'us_english',
  corpus: 'questions',
} as const;
const OPENING_CLIP = {
  edition: EDITION,
  itemId: OPENING_ITEM_ID,
  accent: 'us_english',
  corpus: 'questions',
} as const;
const ANSWER_CLIP = {
  edition: EDITION,
  itemId: ITEM_ID,
  accent: 'us_english',
  corpus: 'answers',
} as const;
const NEXT_ANSWER_CLIP = {
  edition: EDITION,
  itemId: 'q-034',
  accent: 'us_english',
  corpus: 'answers',
} as const;

function questionAudioTurn(itemId: string = ITEM_ID) {
  return {
    responseText: itemId === ITEM_ID ? QUESTION_TEXT : OPENING_QUESTION,
    audioData: getCivicsClipBase64(EDITION, itemId, 'us_english', 'questions'),
    verdict: null,
    needsConfirmation: false,
    nextItemId: itemId,
    nextQuestion: null,
  };
}

function silentTurn(responseText = 'Here is the next question.') {
  return {
    responseText,
    audioData: SILENT_MP3_BASE64,
    verdict: null,
    needsConfirmation: false,
    nextItemId: ITEM_ID,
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

test.describe('Voice leakage / self-listening', () => {
  // ALLOW_SKIP: local-only civics audio corpora (civics-questions + civics-answers); restore them or set CIVICS_AUDIO_DIR.
  test.skip(!hasCivicsCorpus('questions') || !hasCivicsCorpus('answers'), 'local-only civics audio corpus is absent');

  test.beforeEach(async ({ context, page }) => {
    await installControllableMicrophone(page);
    await ensureAuthenticated(context, page);
  });

  test('does not transcribe injected audio when voice mode is closed', async ({ page }) => {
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
      if (typeof body.transcript === 'string' && body.inputMethod === 'voice') {
        voiceRequests.push(body);
      }
      await route.fulfill({ status: 200, json: silentTurn() });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    // Voice mode is never opened: the mic stays idle. Injecting a question clip
    // (simulating the app's own Polly audio leaking into the mic) must not
    // produce a voice transcript request.
    await speakCivicsClip(page, QUESTION_CLIP);

    // Give the VAD/Whisper pipeline a bounded window to react; it must stay quiet.
    await new Promise((resolve) => setTimeout(resolve, 12000));
    expect(voiceRequests).toEqual([]);
  });

  test('does not answer its own next-question audio after a real learner answer', async ({ page }) => {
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
        // The turn after the learner's answer speaks the next question as
        // real narration audio, like Polly does in production. Use the longer
        // q-004 narration so the bleed reliably overlaps playback.
        await route.fulfill({ status: 200, json: questionAudioTurn(OPENING_ITEM_ID) });
        return;
      }
      await route.fulfill({ status: 200, json: silentTurn() });
    });
    await mockCompleteSession(page);
    await startLearningMode(page, 'practice');

    const micButton = await startVoice(page);
    const status = page.getByTestId('app-status-island');
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
    // Let the VAD settle after the silent opening turn before speaking.
    await page.waitForTimeout(1000);

    // The learner answers with a real civics answer clip. The exact wording is
    // not this test's subject (quantized-tiny occasionally mishears the clip);
    // what matters is that a real voice turn triggers the narration below.
    await speakCivicsClip(page, ANSWER_CLIP);
    await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBe(1);
    const answerBody = voiceRequests[0];
    expect(String(answerBody.transcript).trim().length).toBeGreaterThan(0);
    expect(answerBody.inputMethod).toBe('voice');

    // The app answers with the next question and speaks its clip. Inject the
    // same question clip into the mic while it plays (self-listening leakage).
    // Check Speaking first: the full question text is revealed only near the
    // end of audio playback.
    await expect(status).toContainText(/Speaking/, { timeout: 60000 });
    const injection = speakCivicsClip(page, OPENING_CLIP);
    await page.waitForTimeout(500);
    // Echo suppression must not treat the app's own narration as a barge-in.
    await expect(status).toContainText(/Speaking/, { timeout: 5000 });
    await injection;

    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
    await expect(page.getByTestId('conversation-history-log')).toContainText(OPENING_QUESTION, {
      timeout: 30000,
    });
    await new Promise((resolve) => setTimeout(resolve, 12000));

    // Exactly one voice turn: the learner's answer. The app's own question
    // audio must never become a second transcript.
    expect(voiceRequests).toHaveLength(1);
    expect(String(voiceRequests[0].transcript).toLowerCase()).not.toContain('memorial day');
    expect(String(voiceRequests[0].transcript).toLowerCase()).not.toContain('constitution');

    await expect(micButton).toHaveAttribute('aria-label', 'Pause', { timeout: 30000 });
    await micButton.click();
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
  });

  test('accepts the question clip spoken back by the learner after narration ends', async ({ page }) => {
    test.setTimeout(300000);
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
        await route.fulfill({ status: 200, json: silentTurn() });
        return;
      }
      if (typeof body.transcript === 'string') {
        voiceRequests.push(body);
        if (voiceRequests.length === 1) {
          await route.fulfill({ status: 200, json: questionAudioTurn(ITEM_ID) });
          return;
        }
        await route.fulfill({ status: 200, json: silentTurn('I heard your answer.') });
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

    // First turn: a real learner answer makes the app narrate q-127.
    await speakCivicsClip(page, ANSWER_CLIP);
    await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBe(1);
    await expect(status).toContainText(/Speaking/, { timeout: 60000 });
    await expect(page.getByTestId('conversation-history-log')).toContainText(QUESTION_TEXT, {
      timeout: 30000,
    });
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
    await page.waitForTimeout(1000);

    // The narration has finished. The learner now repeats the question back
    // (the question clip fed into the mic). Echo suppression only applies to
    // speech that started during playback, so this must reach the server.
    await speakCivicsClip(page, QUESTION_CLIP);

    await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBe(2);
    const second = voiceRequests[1];
    const transcript = String(second.transcript ?? '').trim().toLowerCase();
    expect(transcript.length).toBeGreaterThan(0);
    expect(transcript).toContain('memorial');
    expect(second.inputMethod).toBe('voice');
    await expect(page.getByTestId('conversation-history-log')).toContainText('I heard your answer.', {
      timeout: 30000,
    });
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });

    await micButton.click();
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
  });

  test('still lets a real learner answer interrupt the app\'s question audio', async ({ page }) => {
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
        if (voiceRequests.length === 1) {
          // First turn triggers the longer q-004 question narration.
          await route.fulfill({ status: 200, json: questionAudioTurn(OPENING_ITEM_ID) });
          return;
        }
        await route.fulfill({ status: 200, json: silentTurn('I heard your answer.') });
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

    // First learner answer triggers the app's next question narration. The
    // exact wording is incidental (quantized-tiny occasionally mishears the
    // clip); the barge-in transcript below is the assertion that matters.
    await speakCivicsClip(page, ANSWER_CLIP);
    await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBe(1);
    expect(String(voiceRequests[0].transcript).trim().length).toBeGreaterThan(0);
    expect(voiceRequests[0].inputMethod).toBe('voice');
    await expect(status).toContainText(/Speaking/, { timeout: 60000 });

    // A real answer is not an echo: it must still reach the server while the
    // app is narrating its own question.
    await speakCivicsClip(page, NEXT_ANSWER_CLIP);

    await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBeGreaterThanOrEqual(2);
    expect(String(voiceRequests[1].transcript).toLowerCase()).toContain('district');
    expect(voiceRequests[1].inputMethod).toBe('voice');

    await expect(page.getByTestId('conversation-history-log')).toContainText(OPENING_QUESTION_REVEALED, {
      timeout: 30000,
    });
    await expect(page.getByTestId('conversation-history-log')).toContainText('I heard your answer.', {
      timeout: 30000,
    });
    await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
    await expect(micButton).toHaveAttribute('aria-label', 'Pause', { timeout: 30000 });

    await micButton.click();
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
  });
});

// The tests above inject a perfect copy of a clip into the mic. A real device
// instead re-hears the app's own playback late, quieter, band-limited and over
// room noise. These tests close the loop for real: the app's actual Polly audio
// element is tapped and fed back into the fake microphone through that path.
const LEAKAGE_PATHS: Record<string, PlaybackLeakage> = {
  'a laptop speaker with working echo cancellation': { delayMs: 120, gain: 0.15, noiseLevel: 0.004 },
  'a laptop speaker with weak echo cancellation': { delayMs: 120, gain: 0.35, noiseLevel: 0.004 },
  'a Bluetooth speaker with long latency and no echo cancellation': { delayMs: 280, gain: 0.5, noiseLevel: 0.006 },
};

for (const [pathName, leakage] of Object.entries(LEAKAGE_PATHS)) {
  test.describe(`Voice leakage through ${pathName}`, () => {
    // ALLOW_SKIP: local-only civics audio corpora (civics-questions + civics-answers); restore them or set CIVICS_AUDIO_DIR.
    test.skip(!hasCivicsCorpus('questions') || !hasCivicsCorpus('answers'), 'local-only civics audio corpus is absent');

    test.beforeEach(async ({ context, page }) => {
      await installControllableMicrophone(page, { leakage });
      await ensureAuthenticated(context, page);
    });

    test('does not interrupt or answer itself while its own narration leaks into the mic', async ({ page }) => {
      test.setTimeout(300000);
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
          await route.fulfill({ status: 200, json: silentTurn() });
          return;
        }
        if (typeof body.transcript === 'string') {
          voiceRequests.push(body);
          await route.fulfill({ status: 200, json: questionAudioTurn(OPENING_ITEM_ID) });
          return;
        }
        await route.fulfill({ status: 200, json: silentTurn() });
      });
      await mockCompleteSession(page);
      await startLearningMode(page, 'practice');

      let narrating = false;
      let vadOnsetsDuringNarration = 0;
      page.on('console', (message) => {
        if (narrating && message.text().includes('[VAD-CALLBACK] onSpeechStart; arming new segment')) {
          vadOnsetsDuringNarration += 1;
        }
      });

      const micButton = await startVoice(page);
      const status = page.getByTestId('app-status-island');
      await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
      await page.waitForTimeout(1000);

      // One real learner turn; the app answers by narrating q-004 (6.5 s).
      await speakCivicsClip(page, ANSWER_CLIP);
      await expect.poll(() => voiceRequests.length, { timeout: 120000 }).toBe(1);
      await expect(status).toContainText(/Speaking/, { timeout: 60000 });
      narrating = true;

      // Nobody speaks. For the whole narration the app must stay Speaking: its
      // own voice coming back through the mic is not a barge-in.
      await page.evaluate(() => window.__aiVoice?.takePeakMicLevel());
      for (let sample = 0; sample < 16; sample += 1) {
        await expect(status).toContainText(/Speaking/, { timeout: 750 });
        await page.waitForTimeout(250);
      }

      // The test is only meaningful if the app's own voice really reached the
      // mic (noise alone sits well below this) and the VAD heard it as speech.
      const peakMicLevel = await page.evaluate(() => window.__aiVoice?.takePeakMicLevel() ?? 0);
      test.info().annotations.push({ type: 'leak', description: `peak mic RMS ${peakMicLevel.toFixed(4)}, VAD onsets during narration ${vadOnsetsDuringNarration}` });
      expect(peakMicLevel).toBeGreaterThan(leakage.noiseLevel! * 3);
      expect(vadOnsetsDuringNarration).toBeGreaterThan(0);

      await expect(status).toContainText(/Listening|Ready/, { timeout: 60000 });
      // The whole question is revealed only when its audio plays to the end.
      await expect(page.getByTestId('conversation-history-log')).toContainText(OPENING_QUESTION, {
        timeout: 30000,
      });
      // Bleed may still be transcribing after playback ends; it must not become a turn.
      await new Promise((resolve) => setTimeout(resolve, 15000));
      expect(voiceRequests).toHaveLength(1);

      await expect(micButton).toHaveAttribute('aria-label', 'Pause', { timeout: 30000 });
      await micButton.click();
      await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
    });
  });
}
