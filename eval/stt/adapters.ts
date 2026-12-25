// STT adapters. The real adapter mirrors src/workers/whisper.worker.ts so eval
// numbers reflect production.
//
// Requires (dev): `npm i -D wavefile`  (audio decode in Node)
// Uses the app's existing dep: @huggingface/transformers (v3).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SttAdapter } from './types';

export type WhisperDevice = 'cpu' | 'dml';
export type WhisperDtype = 'q8' | 'fp32';

/** Production's fast initial tier (whisper.worker.ts `quantized-tiny`). */
export const DEFAULT_WHISPER_MODEL_ID = 'Xenova/whisper-tiny';
export const DEFAULT_WHISPER_DTYPE: WhisperDtype = 'q8';

export interface ResolvedWhisperAdapterConfig {
  modelId: string;
  /** ONNX execution provider for Node: 'cpu' (portable) or 'dml' (Windows GPU). */
  device: WhisperDevice;
  dtype: WhisperDtype;
}

export function resolveWhisperAdapterConfig(
  modelId: string = DEFAULT_WHISPER_MODEL_ID,
  device: WhisperDevice = 'cpu',
  dtype: WhisperDtype = DEFAULT_WHISPER_DTYPE,
): ResolvedWhisperAdapterConfig {
  return { modelId, device, dtype };
}

/**
 * Deterministic mock for testing the harness itself (no audio/model needed).
 */
export class MockSttAdapter implements SttAdapter {
  readonly name = 'mock';
  constructor(private readonly table: Record<string, string> = {}) {}
  async transcribe(audioPath: string): Promise<string> {
    return this.table[audioPath] ?? '';
  }
}

/**
 * Decode a WAV file to 16kHz mono Float32 — the input Whisper expects.
 * WAV keeps this dependency-light; convert mp3/m4a to wav first (e.g. ffmpeg:
 *   ffmpeg -i in.mp3 -ac 1 -ar 16000 out.wav).
 */
async function decodeWavTo16kMonoFloat32(path: string): Promise<Float32Array> {
  // wavefile is CommonJS; handle named/default interop across tsx, vitest, and node.
  const mod = (await import('wavefile')) as unknown as { WaveFile?: unknown; default?: { WaveFile?: unknown } };
  const WaveFileCtor = (mod.WaveFile ?? mod.default?.WaveFile ?? mod.default) as new (data?: Uint8Array) => {
    toBitDepth(d: string): void; toSampleRate(r: number): void; getSamples(): Float64Array | Float64Array[];
  };
  const wav = new WaveFileCtor(readFileSync(path));
  wav.toBitDepth('32f');       // float samples in [-1, 1]
  wav.toSampleRate(16000);     // Whisper's required rate
  let samples = wav.getSamples() as Float64Array | Float64Array[];
  if (Array.isArray(samples)) samples = samples[0]; // stereo -> first channel (mono)
  return Float32Array.from(samples as ArrayLike<number>);
}

/**
 * Runs the same model family and tuned decode path as the production worker.
 * Defaults to the production fast-start tier (`quantized-tiny`):
 *   - model Xenova/whisper-tiny, dtype q8, ONNX CPU provider in Node
 *   - 16kHz mono Float32 input, { language: 'en', task: 'transcribe' }
 * Pass ('Xenova/whisper-base', 'cpu', 'fp32') to approximate the desktop
 * wasm-simd upgrade tier where memory allows.
 */
export class XenovaWhisperAdapter implements SttAdapter {
  readonly name: string;
  private readonly config: ResolvedWhisperAdapterConfig;
  private transcriber: ((audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text?: string }>) | null = null;

  constructor(
    modelId: string = DEFAULT_WHISPER_MODEL_ID,
    device: WhisperDevice = 'cpu',
    dtype: WhisperDtype = DEFAULT_WHISPER_DTYPE,
  ) {
    this.config = resolveWhisperAdapterConfig(modelId, device, dtype);
    this.name = `whisper:${this.config.modelId}`;
  }

  private async getTranscriber() {
    if (this.transcriber) return this.transcriber;
    const { pipeline, env } = await import('@huggingface/transformers');
    // Mirror production: serve shipped model files from public/models when
    // present (local checkout / Amplify build), and fall back to the HF hub
    // otherwise (e.g. CI without the gitignored model directory).
    env.allowLocalModels = true;
    env.allowRemoteModels = true;
    env.localModelPath = `${resolve(process.cwd(), 'public', 'models')}/`;
    // NOTE: 'wasm' is the browser-only ONNX backend used by whisper.worker.ts.
    // In Node, @huggingface/transformers runs on onnxruntime-node; use 'cpu'
    // (portable) or 'dml' (Windows DirectML GPU acceleration).
    const asr = await pipeline('automatic-speech-recognition', this.config.modelId, {
      device: this.config.device,
      dtype: this.config.dtype,
    });
    this.transcriber = asr as unknown as typeof this.transcriber;
    return this.transcriber!;
  }

  async transcribe(audioPath: string): Promise<string> {
    const audio = await decodeWavTo16kMonoFloat32(audioPath);
    const asr = await this.getTranscriber();
    // Mirror production decode params (TEC-01 #2) so eval numbers reflect the app.
    // Set IMMIGO_STT_TUNING=off to A/B against the untuned baseline.
    const tuned = process.env.IMMIGO_STT_TUNING !== 'off';
    const opts = tuned
      ? {
          language: 'en',
          task: 'transcribe',
          temperature: [0, 0.2, 0.4] as number[],
          compression_ratio_threshold: 2.4,
          logprob_threshold: -1.0,
          no_speech_threshold: 0.6,
          condition_on_previous_text: false,
        }
      : { language: 'en', task: 'transcribe' };
    const out = await asr(audio, opts);
    return (out.text ?? '').trim();
  }
}
