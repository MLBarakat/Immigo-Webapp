import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WHISPER_DTYPE,
  DEFAULT_WHISPER_MODEL_ID,
  XenovaWhisperAdapter,
  resolveWhisperAdapterConfig,
} from '../adapters';

describe('XenovaWhisperAdapter', () => {
  it('defaults to the production quantized-tiny tier (Xenova/whisper-tiny, q8)', () => {
    expect(DEFAULT_WHISPER_MODEL_ID).toBe('Xenova/whisper-tiny');
    expect(DEFAULT_WHISPER_DTYPE).toBe('q8');
    expect(resolveWhisperAdapterConfig()).toEqual({
      modelId: 'Xenova/whisper-tiny',
      device: 'cpu',
      dtype: 'q8',
    });
    expect(new XenovaWhisperAdapter().name).toBe('whisper:Xenova/whisper-tiny');
  });

  it('allows overriding model, device, and dtype for larger tiers', () => {
    expect(resolveWhisperAdapterConfig('Xenova/whisper-base', 'dml', 'fp32')).toEqual({
      modelId: 'Xenova/whisper-base',
      device: 'dml',
      dtype: 'fp32',
    });
    expect(new XenovaWhisperAdapter('Xenova/whisper-base', 'cpu', 'fp32').name).toBe(
      'whisper:Xenova/whisper-base',
    );
  });
});
