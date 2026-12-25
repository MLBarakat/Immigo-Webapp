import { test, expect } from '../../../fixtures/uiTest';
import { startPracticeMode } from '../../../fixtures/uiActions';
import {
  installControllableMicrophone,
  speakCivicsClip,
} from '../../../../fixtures/audio/controllableMicrophone';
import { hasCivicsCorpus } from '../../../../fixtures/audio/civicsClips';

const TUTOR_REPLY = 'Correct! Here is the next question.';

test.describe('feature: voice civics answer', () => {
  // ALLOW_SKIP: local-only generated civics answer corpus at tests/fixtures/audio/civics-answers; restore it or set CIVICS_AUDIO_DIR to run this real-clip scenario.
  test.skip(!hasCivicsCorpus(), 'local-only civics audio corpus is absent');
  test.use({ persona: 'P03-struggling' });

  test('CTR-17 speaking a real civics answer clip sends a voice transcript and shows the tutor reply', async ({ page, uiSession }) => {
    test.setTimeout(300000);

    // The auto uiSession fixture signs the persona in before this body runs,
    // and the controllable microphone must be installed before the document
    // that owns the AudioContext loads. Install it, then reload while the
    // persisted auth session and route mocks stay in effect.
    await installControllableMicrophone(page);
    await page.reload();

    await startPracticeMode(page);
    const micButton = page.getByTestId('voicehub-mic-button');
    await expect(micButton).toBeVisible({ timeout: 30000 });
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
    await expect(micButton).toBeEnabled({ timeout: 120000 });

    await micButton.click();
    const consentAccept = page.getByTestId('mic-consent-accept');
    await consentAccept.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    if (await consentAccept.isVisible().catch(() => false)) {
      await consentAccept.click();
    }

    await expect(micButton).toHaveAttribute('aria-label', 'Pause', { timeout: 120000 });
    await expect(page.getByTestId('app-status-island')).toContainText(/Listening|Ready/, { timeout: 30000 });

    await speakCivicsClip(page, {
      edition: '2020-128',
      itemId: 'q-127',
      accent: 'us_english',
    });

    const voiceRequests = () => (uiSession.mocks?.requests.transcript ?? []).filter(
      (body) => body.inputMethod === 'voice' && typeof body.transcript === 'string',
    );

    await expect.poll(() => voiceRequests().length, { timeout: 120000 }).toBeGreaterThan(0);
    const answerBody = voiceRequests()[0];
    const transcript = String(answerBody.transcript ?? '').trim().toLowerCase();
    // The real VAD/Whisper pipeline can drop the onset of the clip depending on
    // VAD speech-start timing and which model tier has warmed up, so assert on
    // the tail phrase every run transcribes instead of the opening words.
    expect(transcript.length).toBeGreaterThan(0);
    expect(transcript).toContain('military service');
    expect(answerBody.inputMethod).toBe('voice');

    await expect(page.getByTestId('conversation-history-log')).toContainText(TUTOR_REPLY, {
      timeout: 30000,
    });

    await expect(page.getByTestId('app-status-island')).toContainText(/Listening|Ready/, {
      timeout: 30000,
    });
    await micButton.click();
    await expect(micButton).toHaveAttribute('aria-label', 'Start Voice Mode', { timeout: 30000 });
  });
});
