import fs from 'node:fs';
import type { Page } from '@playwright/test';
import {
  getCivicsClip,
  type CivicsAccent,
  type CivicsClip,
  type CivicsCorpus,
  type CivicsEdition,
} from './civicsClips';

/**
 * A model of the physical speaker-to-microphone path. When set, whatever the
 * app plays through an <audio> element (Polly narration) is also fed back into
 * the fake microphone after this degradation, so the app really hears itself.
 */
export interface PlaybackLeakage {
  /** Acoustic + device latency between the speaker and the mic. */
  delayMs: number;
  /** Linear gain of what the mic picks up relative to what the speaker emits (0..1). */
  gain: number;
  /** Narrow-band laptop speaker/mic response. Defaults to 300-3400 Hz. */
  bandpassHz?: readonly [number, number];
  /** Steady room noise, linear amplitude (0 disables). */
  noiseLevel?: number;
}

export interface AiVoiceBridge {
  /** Decode a base64 WAV and play it into the fake microphone stream. Resolves when playback ends. */
  speakBase64(audioBase64: string): Promise<void>;
  /** Highest mic RMS (0..1) since the previous call. Proves audio really reached the mic. */
  takePeakMicLevel(): number;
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
export async function installControllableMicrophone(
  page: Page,
  options: { leakage?: PlaybackLeakage } = {},
): Promise<void> {
  await page.addInitScript((leakage) => {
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

    if (leakage) {
      const [lowCut, highCut] = leakage.bandpassHz ?? [300, 3400];
      const leakBus = context.createGain();
      leakBus.gain.value = leakage.gain;
      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = lowCut;
      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = highCut;
      const delay = context.createDelay(1);
      delay.delayTime.value = leakage.delayMs / 1000;
      leakBus.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(delay);
      delay.connect(destination);

      if (leakage.noiseLevel) {
        const noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const samples = noiseBuffer.getChannelData(0);
        for (let index = 0; index < samples.length; index += 1) samples[index] = (Math.random() * 2 - 1) * leakage.noiseLevel;
        const noise = context.createBufferSource();
        noise.buffer = noiseBuffer;
        noise.loop = true;
        noise.connect(destination);
        noise.start();
      }

      // Tap every audio element once it is actually playing: the app reuses
      // one element across turns, and a stream captured before the media has
      // loaded has no audio track yet. Tapping must never break playback.
      const originalPlay = HTMLMediaElement.prototype.play;
      let activeTap: MediaStreamAudioSourceNode | null = null;
      HTMLMediaElement.prototype.play = function patchedPlay(this: HTMLMediaElement): Promise<void> {
        this.addEventListener('playing', () => {
          try {
            const captured = (this as HTMLMediaElement & { captureStream?: () => MediaStream }).captureStream?.();
            if (!captured || captured.getAudioTracks().length === 0) return;
            try { activeTap?.disconnect(); } catch { /* already disconnected */ }
            activeTap = context.createMediaStreamSource(captured);
            activeTap.connect(leakBus);
          } catch {
            // Leakage is best-effort test instrumentation; never fail playback.
          }
        }, { once: true });
        return originalPlay.call(this);
      };
    }

    const meter = context.createAnalyser();
    meter.fftSize = 1024;
    context.createMediaStreamSource(destination.stream).connect(meter);
    const meterSamples = new Float32Array(meter.fftSize);
    let peakMicLevel = 0;
    window.setInterval(() => {
      meter.getFloatTimeDomainData(meterSamples);
      let energy = 0;
      for (const sample of meterSamples) energy += sample * sample;
      peakMicLevel = Math.max(peakMicLevel, Math.sqrt(energy / meterSamples.length));
    }, 50);

    let activeSource: AudioBufferSourceNode | null = null;
    window.__aiVoice = {
      takePeakMicLevel(): number {
        const peak = peakMicLevel;
        peakMicLevel = 0;
        return peak;
      },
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
  }, options.leakage);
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
