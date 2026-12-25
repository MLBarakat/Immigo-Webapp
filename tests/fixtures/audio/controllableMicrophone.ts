import fs from 'node:fs';
import type { Page } from '@playwright/test';
import {
  getCivicsClip,
  type CivicsAccent,
  type CivicsClip,
  type CivicsCorpus,
  type CivicsEdition,
} from './civicsClips';

export interface AiVoiceBridge {
  /** Decode a base64 WAV and play it into the fake microphone stream. Resolves when playback ends. */
  speakBase64(audioBase64: string): Promise<void>;
}

declare global {
  interface Window {
    __aiVoice?: AiVoiceBridge;
  }
}

export interface SpeakCivicsClipOptions {
  edition: CivicsEdition;
  itemId: string;
  accent: CivicsAccent;
  /** Which generated-civics corpus to read the clip from ('answers' | 'questions'). */
  corpus?: CivicsCorpus;
}

/**
 * Replace getUserMedia with a persistent Web Audio destination stream and
 * expose `window.__aiVoice.speakBase64(b64)` so tests can feed a clip at the
 * exact moment VAD is listening. Unlike installSyntheticSpeech (one-shot on
 * getUserMedia), this supports multiple spoken turns in one session.
 */
export async function installControllableMicrophone(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (window.__aiVoice) return;

    // Browser Web Speech recognition reads the real microphone device, not
    // this controllable MediaStream, so it would hear unrelated audio (or
    // nothing) and trigger false barge-ins/echoes. Disable it so voice tests
    // exercise the deterministic Whisper pipeline only.
    for (const key of ['SpeechRecognition', 'webkitSpeechRecognition'] as const) {
      try {
        Object.defineProperty(window, key, { value: undefined, configurable: true });
      } catch {
        // Non-configurable in some engines; nothing else to do.
      }
    }

    const context = new AudioContext();
    const destination = context.createMediaStreamDestination();
    const mediaDevices = navigator.mediaDevices;
    const originalGetUserMedia = mediaDevices.getUserMedia.bind(mediaDevices);

    mediaDevices.getUserMedia = async (constraints: MediaStreamConstraints): Promise<MediaStream> => {
      if (constraints.audio) {
        if (context.state === 'suspended') {
          await context.resume().catch(() => undefined);
        }
        return destination.stream;
      }
      return originalGetUserMedia(constraints);
    };

    let activeSource: AudioBufferSourceNode | null = null;
    window.__aiVoice = {
      async speakBase64(audioBase64: string): Promise<void> {
        const binary = atob(audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
          bytes[index] = binary.charCodeAt(index);
        }
        const arrayBuffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(arrayBuffer).set(bytes);
        const audioBuffer = await context.decodeAudioData(arrayBuffer);

        if (context.state === 'suspended') {
          await context.resume();
        }
        if (activeSource) {
          try {
            activeSource.stop();
          } catch {
            // The previous clip already ended.
          }
        }

        const source = context.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(destination);
        activeSource = source;

        await new Promise<void>((resolve) => {
          source.onended = () => {
            if (activeSource === source) activeSource = null;
            resolve();
          };
          source.start();
        });
      },
    };
  });
}

/** Play a catalog clip into the browser's fake microphone stream. */
export async function speakCivicsClip(
  page: Page,
  selection: SpeakCivicsClipOptions,
  corpus: CivicsCorpus = 'answers',
): Promise<CivicsClip> {
  const clip = getCivicsClip(selection.edition, selection.itemId, selection.accent, selection.corpus ?? corpus);
  const base64 = fs.readFileSync(clip.absolutePath).toString('base64');
  const installed = await page.evaluate(() => Boolean(window.__aiVoice));
  if (!installed) {
    throw new Error(
      'Controllable microphone is not installed on this page. ' +
        'Call installControllableMicrophone(page) before the first navigation.',
    );
  }
  await page.evaluate(async (audioBase64) => {
    const voice = window.__aiVoice;
    if (!voice) throw new Error('window.__aiVoice is unavailable.');
    await voice.speakBase64(audioBase64);
  }, base64);
  return clip;
}
