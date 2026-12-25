/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import React, { type ReactNode } from 'react';

/**
 * Regression suite for model-readiness propagation, mic gating, and speech dispatch.
 *
 * These behaviors are load-bearing on BOTH platforms:
 *  - `isModelLoading` must go FALSE once the worker reports INIT_COMPLETED,
 *    otherwise the start control stays disabled forever (mic dead).
 *  - A mount that reuses the shared init (auth-settle remount during preload)
 *    must mirror the shared outcome onto its local state, or its
 *    `initStatus` stays 'initializing' forever and its transcripts never flow.
 *  - Capture may only enter LISTENING AFTER the microphone stream is live —
 *    a dead/denied stream must keep the FSM in IDLE and surface a mic error.
 *  - A resume must re-request the mic when the held stream's tracks ended.
 *  - Completed speech segments must reach the worker as TRANSCRIBE messages.
 */

const { vadNewMock } = vi.hoisted(() => ({ vadNewMock: vi.fn() }));

vi.mock('@ricky0123/vad-web', () => ({
  MicVAD: { new: vadNewMock },
}));

vi.mock('../../logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

type WorkerListener = (event: { data: unknown }) => void;

/** Minimal Worker double with DOM-style listener dedup semantics. */
class MockWorker {
  static instances: MockWorker[] = [];
  listeners: WorkerListener[] = [];
  postMessage = vi.fn();
  terminate = vi.fn();

  constructor() {
    MockWorker.instances.push(this);
  }

  addEventListener(type: string, listener: WorkerListener): void {
    if (type === 'message' && !this.listeners.includes(listener)) {
      this.listeners.push(listener);
    }
  }

  removeEventListener(type: string, listener: WorkerListener): void {
    if (type === 'message') {
      this.listeners = this.listeners.filter((l) => l !== listener);
    }
  }

  dispatch(data: unknown): void {
    for (const listener of [...this.listeners]) listener({ data });
  }
}

interface FakeVad {
  listening: boolean;
  start: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
}

/** Minimal MediaStream double: one audio track the device is still delivering. */
const makeLiveStream = (settings: MediaTrackSettings = {}): MediaStream => {
  const track = { readyState: 'live', enabled: true, stop: vi.fn(), getSettings: () => settings };
  return {
    getAudioTracks: () => [track],
    getTracks: () => [track],
  } as unknown as MediaStream;
};

/**
 * MicVAD double that behaves like the real one: start() acquires the stream
 * through the options factory and flips `listening` true only on success.
 */
const makeVad = (options: any): FakeVad => {
  const vad: FakeVad = {
    listening: false,
    start: vi.fn(async () => {
      await options.getStream();
      vad.listening = true;
    }),
    pause: vi.fn(async () => {
      vad.listening = false;
    }),
  };
  return vad;
};

describe('Model readiness & speech dispatch: useWhisper', () => {
  let useWhisper: typeof import('../useWhisper').useWhisper;
  let whisperModule: typeof import('../useWhisper');
  let TranscriptionProvider: typeof import('../../context/TranscriptionContext').TranscriptionProvider;
  let resolveVad: ((vad: FakeVad) => void) | null;
  let vadOptions: any;
  let currentVad: FakeVad | null;

  const wrapper = ({ children }: { children: ReactNode }) => (
    <TranscriptionProvider>{children}</TranscriptionProvider>
  );

  /** Settles the pending MicVAD load with a capture-capable VAD. */
  const settleVadLoad = () => {
    currentVad = makeVad(vadOptions);
    resolveVad?.(currentVad);
    return currentVad;
  };

  /** Starts shared init and settles the VAD load, leaving the worker compiling. */
  const startInit = async (result: { current: { ensureInitialized?: () => Promise<boolean> } }) => {
    let promise: Promise<boolean> | null = null;
    await act(async () => {
      promise = result.current.ensureInitialized!();
      settleVadLoad();
      await promise;
    });
    return promise!;
  };

  /** Runs a full init to completion, including the worker's INIT_COMPLETED. */
  const initFully = async (result: { current: { ensureInitialized?: () => Promise<boolean> } }) => {
    await startInit(result);
    await act(async () => {
      MockWorker.instances[0].dispatch({ status: 'INIT_COMPLETED', payload: { tier: 'tiny' } });
    });
  };

  const makeToneFrame = (amplitude = 0.1, samples = 1536): Float32Array => {
    const frame = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      frame[i] = amplitude * Math.sin((2 * Math.PI * 440 * i) / 16000);
    }
    return frame;
  };

  const transcribeCalls = (worker: MockWorker): Array<{ correlationId?: string }> =>
    worker.postMessage.mock.calls
      .map((call: unknown[]) => call[0] as { action?: string; correlationId?: string })
      .filter((message) => message?.action === 'TRANSCRIBE');

  const speakFrames = async (
    frames: Array<{ isSpeech: number; amplitude?: number }>,
    end = true,
  ) => {
    await act(async () => {
      for (const frame of frames) {
        vadOptions.onFrameProcessed(
          { isSpeech: frame.isSpeech },
          makeToneFrame(frame.amplitude ?? 0.1),
        );
      }
      if (end) vadOptions.onSpeechEnd();
    });
  };

  const completeWorker = async (worker: MockWorker, correlationId: string, text: string) => {
    await act(async () => {
      worker.dispatch({
        status: 'COMPLETED',
        correlationId,
        payload: { text, latencyMs: 120 },
      });
    });
  };

  beforeEach(async () => {
    vi.resetModules();
    MockWorker.instances = [];
    resolveVad = null;
    vadOptions = undefined;
    currentVad = null;
    vi.stubGlobal('Worker', MockWorker);
    // Capture provably requires a usable device stream.
    Object.defineProperty(window.navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn(async () => makeLiveStream()) },
      configurable: true,
    });
    // Node's BroadcastChannel and jsdom's EventTarget do not interoperate in
    // the test environment; the leader-election channel only needs to exist.
    vi.stubGlobal('BroadcastChannel', class {
      name: string;
      onmessage: ((event: { data: unknown }) => void) | null = null;
      constructor(name: string) { this.name = name; }
      postMessage(): void {}
      close(): void {}
    });
    vadNewMock.mockReset();
    vadNewMock.mockImplementation((options: any) => {
      vadOptions = options;
      return new Promise<FakeVad>((resolve) => {
        resolveVad = resolve;
      });
    });
    whisperModule = await import('../useWhisper');
    ({ useWhisper } = whisperModule);
    ({ TranscriptionProvider } = await import('../../context/TranscriptionContext'));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    delete (window.navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
    vi.clearAllMocks();
  });

  it('keeps the start control blocked while the worker compiles, then unblocks it on INIT_COMPLETED', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await startInit(result);

    // VAD is ready but the worker has not reported completion: still busy.
    expect(result.current.isModelLoading).toBe(true);
    expect(result.current.isVadReady).toBe(true);

    await act(async () => {
      MockWorker.instances[0].dispatch({ status: 'INIT_COMPLETED', payload: { tier: 'tiny' } });
    });

    // The completion signal must clear the busy flag. If it does not, the
    // start control stays disabled forever on desktop and mobile alike.
    expect(result.current.isModelLoading).toBe(false);
    expect(result.current.isInitializing).toBe(false);
    expect(result.current.initError).toBeNull();
  });

  it('ignores start taps while init is still settling, then captures once ready', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });

    let pending: Promise<boolean> | null = null;
    await act(async () => {
      pending = result.current.ensureInitialized!();
    });

    // Tap during preload: must be ignored without advancing the FSM.
    await act(async () => {
      await result.current.startRecording();
    });
    expect(result.current.currentState).toBe('IDLE');

    await act(async () => {
      settleVadLoad();
      await pending;
    });

    // After init settles the same tap must open the microphone session.
    await act(async () => {
      await result.current.startRecording();
    });
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('mirrors a shared init completed by another mount onto a remount that attached mid-preload', async () => {
    const first = renderHook(() => useWhisper(), { wrapper });

    let firstPromise: Promise<boolean> | null = null;
    await act(async () => {
      firstPromise = first.result.current.ensureInitialized!();
    });

    // Remount while the shared init is still in flight (auth settle).
    const second = renderHook(() => useWhisper(), { wrapper });
    let secondPromise: Promise<boolean> | null = null;
    await act(async () => {
      secondPromise = second.result.current.ensureInitialized!();
    });

    // Worker reports completion before the VAD load settles.
    await act(async () => {
      MockWorker.instances[0].dispatch({ status: 'INIT_COMPLETED', payload: { tier: 'tiny' } });
    });
    expect(MockWorker.instances).toHaveLength(1);

    await act(async () => {
      settleVadLoad();
      await Promise.all([firstPromise, secondPromise]);
    });

    // The remount must adopt the shared outcome — otherwise its initStatus
    // stays 'initializing' forever: the start control stays blocked and its
    // transcription dispatch never runs.
    expect(second.result.current.isModelLoading).toBe(false);
    expect(second.result.current.isVadReady).toBe(true);
    expect(second.result.current.initError).toBeNull();
    expect(first.result.current.isModelLoading).toBe(false);

    // And it must be able to actually capture speech.
    await act(async () => {
      await second.result.current.startRecording();
    });
    expect(second.result.current.currentState).toBe('LISTENING');
  });

  it('adopts an already-completed shared preload as ready on a fresh mount', async () => {
    const first = renderHook(() => useWhisper(), { wrapper });
    await initFully(first.result);
    first.unmount();

    const second = renderHook(() => useWhisper(), { wrapper });
    await act(async () => {
      await second.result.current.ensureInitialized!();
    });

    expect(second.result.current.isModelLoading).toBe(false);
    expect(second.result.current.isVadReady).toBe(true);
    expect(second.result.current.initError).toBeNull();

    await act(async () => {
      await second.result.current.startRecording();
    });
    expect(second.result.current.currentState).toBe('LISTENING');
  });

  it('dispatches a completed speech segment to the worker for transcription', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);

    await act(async () => {
      await result.current.startRecording();
    });
    expect(result.current.currentState).toBe('LISTENING');

    // VAD callbacks drive the pipeline exactly as production audio would.
    await act(async () => {
      vadOptions.onSpeechStart();
    });
    expect(result.current.currentState).toBe('SPECULATIVE');

    await act(async () => {
      const frame = new Float32Array(16000); // 1s of 440Hz tone at 16kHz
      for (let i = 0; i < frame.length; i++) {
        frame[i] = Math.sin((2 * Math.PI * 440 * i) / 16000);
      }
      vadOptions.onFrameProcessed({ isSpeech: 0.95 }, frame);
    });

    await act(async () => {
      vadOptions.onSpeechEnd();
    });

    const worker = MockWorker.instances[0];
    expect(worker.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'TRANSCRIBE',
        correlationId: expect.any(String),
        payload: expect.objectContaining({
          config: expect.objectContaining({ language: 'en', task: 'transcribe' }),
        }),
      }),
      expect.any(Array),
    );
    expect(result.current.currentState).toBe('VERIFYING');
  });

  it('does not advance the FSM to LISTENING until the microphone stream is live', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);

    // Hold the acquisition open as if the OS permission prompt were pending.
    let releaseStream!: () => void;
    const streamGate = new Promise<void>((resolve) => { releaseStream = resolve; });
    currentVad!.start.mockImplementation(async () => {
      await streamGate;
      await vadOptions.getStream();
      currentVad!.listening = true;
    });

    let pendingStart!: Promise<boolean>;
    await act(async () => {
      pendingStart = result.current.startRecording();
    });

    // The mic is not guaranteed yet: the UI must not advertise listening.
    expect(result.current.currentState).toBe('IDLE');

    let succeeded = false;
    await act(async () => {
      releaseStream();
      succeeded = await pendingStart;
    });
    expect(succeeded).toBe(true);
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('stays IDLE and surfaces a mic error when the microphone request is rejected', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);

    currentVad!.start.mockRejectedValue(
      Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
    );

    let succeeded = true;
    await act(async () => {
      succeeded = await result.current.startRecording();
    });

    // Denied access must never look like a listening session.
    expect(succeeded).toBe(false);
    expect(result.current.currentState).toBe('IDLE');
    expect(result.current.micError).toBeTruthy();

    // After the user grants access, the retry clears the error and listens.
    currentVad!.start.mockImplementation(async () => {
      await vadOptions.getStream();
      currentVad!.listening = true;
    });
    await act(async () => {
      succeeded = await result.current.startRecording();
    });
    expect(succeeded).toBe(true);
    expect(result.current.micError).toBeNull();
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('re-requests the microphone on resume when the previous stream died', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    const gum = vi.fn(async () => makeLiveStream());
    (window.navigator.mediaDevices as unknown as { getUserMedia: typeof gum }).getUserMedia = gum;

    // Tracks stopped by a remount/suspension: resuming must not pretend the
    // dead stream is usable — the mic is requested again instead.
    const deadTrack = { readyState: 'ended', enabled: true, stop: vi.fn() };
    const deadStream = {
      getAudioTracks: () => [deadTrack],
      getTracks: () => [deadTrack],
    } as unknown as MediaStream;
    const resumedDead = await vadOptions.resumeStream(deadStream);
    expect(gum).toHaveBeenCalledTimes(1);
    expect(resumedDead.getAudioTracks()[0].readyState).toBe('live');

    // A live paused stream is resumed in place: no redundant permission prompt.
    const liveTrack = { readyState: 'live', enabled: false, stop: vi.fn() };
    const liveStream = {
      getAudioTracks: () => [liveTrack],
      getTracks: () => [liveTrack],
    } as unknown as MediaStream;
    const resumedLive = await vadOptions.resumeStream(liveStream);
    expect(gum).toHaveBeenCalledTimes(1);
    expect(liveTrack.enabled).toBe(true);
    expect(resumedLive).toBe(liveStream);
  });

  it('rebuilds the VAD and re-requests the mic when start() silently leaves it not listening', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);

    // MicVAD permanently no-ops start() after one failed start ('errored'
    // state) — the "tap never asks for mic access" field bug. The hook must
    // detect the silent failure and rebuild the shared VAD once.
    currentVad!.start = vi.fn(async () => undefined);

    let succeeded = false;
    await act(async () => {
      const pending = result.current.startRecording();
      await vi.waitFor(() => expect(vadNewMock).toHaveBeenCalledTimes(2));
      settleVadLoad();
      succeeded = await pending;
    });

    expect(succeeded).toBe(true);
    expect(result.current.currentState).toBe('LISTENING');
    // The rebuilt VAD really acquired a device stream.
    expect(currentVad!.listening).toBe(true);
  });

  it('fails fast when start() resolves but never produces a live mic stream', async () => {
    // Field bug: a synchronous throw inside MicVAD's internal promise executor
    // makes start() RESOLVE with undefined, and MicVAD's permanent 'errored'
    // state then no-ops the rebuild. The result was a session stuck "connecting"
    // forever with no error. Neither the first start nor the rebuild may be
    // accepted unless the VAD is listening on a live stream.
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);

    currentVad!.start = vi.fn(async () => undefined); // resolves, never listens

    let succeeded = true;
    await act(async () => {
      const pending = result.current.startRecording();
      // The hook rebuilds the shared VAD once before giving up — the rebuilt
      // instance fails exactly like the first, and only then may the error
      // surface. Settling the rebuild with another silent failure mirrors the
      // MicVAD 'errored' state in the field: every start() no-ops.
      await vi.waitFor(() => expect(vadNewMock).toHaveBeenCalledTimes(2));
      const rebuilt = settleVadLoad();
      rebuilt.start = vi.fn(async () => undefined);
      succeeded = await pending;
    });

    expect(succeeded).toBe(false);
    expect(result.current.currentState).toBe('IDLE');
    expect(result.current.micError).toBeTruthy();
    expect(currentVad!.listening).toBe(false);
  });

  it('abandons the attempt instead of hanging when the VAD never settles', async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useWhisper(), { wrapper });
      await initFully(result);

      // Permission is never granted (start() never even reaches getStream):
      // only the phase-A hard cap may end the attempt.
      currentVad!.start = vi.fn(() => new Promise<void>(() => undefined));

      let pendingStart!: Promise<boolean>;
      await act(async () => {
        pendingStart = result.current.startRecording();
      });

      let succeeded = true;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(whisperModule.MIC_PERMISSION_TIMEOUT_MS + 1000);
        succeeded = await pendingStart;
      });

      expect(succeeded).toBe(false);
      expect(result.current.currentState).toBe('IDLE');
      expect(result.current.micError).toBe(
        'Microphone access was blocked. Allow microphone access for this site in your browser settings, then tap the mic again.',
      );
      // The half-started attempt released the mic instead of leaving it live.
      expect(currentVad!.pause).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('never lets the acquisition guard timer kill a successful-but-slow start', async () => {
    // Field regression: a cold-cache Silero model fetch pushed start() to
    // ~14.1s of the 15s budget. The start won the race and capture committed,
    // but the guard timer was never cleared, so ~15s after the tap the
    // orphaned timeout fired and paused the HEALTHY listening VAD — silently,
    // no log line, no error state — leaving the session "listening" on a
    // permanently muted audio graph and the mic button erroring.
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useWhisper(), { wrapper });
      await initFully(result);

      // Slow-but-successful start, just inside the budget: the mic is only
      // acquired (and listening flipped) after the simulated model fetch.
      currentVad!.start = vi.fn(async () => {
        await new Promise((resolve) => { window.setTimeout(resolve, 14000); });
        await vadOptions.getStream();
        currentVad!.listening = true;
      });
      // The hook pauses the VAD once at init; only LATER pauses are bugs.
      const pauseCallsAfterInit = currentVad!.pause.mock.calls.length;

      let succeeded = false;
      await act(async () => {
        const pending = result.current.startRecording();
        await vi.advanceTimersByTimeAsync(14100);
        succeeded = await pending;
      });

      expect(succeeded).toBe(true);
      expect(result.current.currentState).toBe('LISTENING');
      expect(result.current.micError).toBeNull();

      // Well past the 15s mark: the guard timer must have been cleared when
      // the race settled, not fired against the now-healthy VAD.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20000);
      });

      expect(currentVad!.listening).toBe(true);
      expect(currentVad!.pause.mock.calls.length).toBe(pauseCallsAfterInit);
      expect(result.current.micError).toBeNull();
      expect(result.current.currentState).toBe('LISTENING');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not burn the setup budget while the user answers the permission prompt', async () => {
    // Field regression (BOTH desktop and mobile): getUserMedia sits behind
    // the permission prompt, and the user's dwell on that prompt used to
    // count against the single 15s acquisition budget. On cold/first runs
    // the guard fired at t+15s — dispatching the error status and queueing a
    // pause — moments AFTER "started micVAD" appeared in the console, i.e.
    // exactly when the user granted access. Prompt dwell must be free: only
    // after the grant does the 15s setup budget start.
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useWhisper(), { wrapper });
      await initFully(result);

      // 20s on the prompt (past the old 15s total budget), then instant grant.
      currentVad!.start = vi.fn(async () => {
        await new Promise((resolve) => { window.setTimeout(resolve, 20000); });
        await vadOptions.getStream();
        currentVad!.listening = true;
      });
      // The hook pauses the VAD once at init; only LATER pauses are bugs.
      const pauseCallsAfterInit = currentVad!.pause.mock.calls.length;

      let succeeded = false;
      await act(async () => {
        const pending = result.current.startRecording();
        await vi.advanceTimersByTimeAsync(20100);
        succeeded = await pending;
      });

      expect(succeeded).toBe(true);
      expect(result.current.currentState).toBe('LISTENING');
      expect(result.current.micError).toBeNull();

      // Well past the old guard mark: nothing may pause the healthy VAD.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30000);
      });

      expect(currentVad!.listening).toBe(true);
      expect(currentVad!.pause.mock.calls.length).toBe(pauseCallsAfterInit);
      expect(result.current.micError).toBeNull();
      expect(result.current.currentState).toBe('LISTENING');
    } finally {
      vi.useRealTimers();
    }
  });

  it('measures the setup budget from the mic grant, not from the tap', async () => {
    // The flip side of the two-phase guard: once permission IS granted, a
    // graph that never comes up must still time out — reported as a SETUP
    // timeout counted from the grant, never as a permission failure, and
    // never silently.
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useWhisper(), { wrapper });
      await initFully(result);

      currentVad!.start = vi.fn(async () => {
        await new Promise((resolve) => { window.setTimeout(resolve, 2000); });
        await vadOptions.getStream();
        await new Promise<void>(() => undefined); // granted, then the graph stalls
      });

      let pendingStart!: Promise<boolean>;
      await act(async () => {
        pendingStart = result.current.startRecording();
      });

      let succeeded = true;
      await act(async () => {
        // 2s to the grant + 15s setup budget + grant-poll granularity (250ms).
        await vi.advanceTimersByTimeAsync(2000 + whisperModule.MIC_ACQUISITION_TIMEOUT_MS + 1000);
        succeeded = await pendingStart;
      });

      expect(succeeded).toBe(false);
      expect(result.current.currentState).toBe('IDLE');
      expect(result.current.micError).toBe(
        'The microphone could not be started. Check your audio input device and tap the mic again.',
      );
      // The half-started attempt released the mic instead of leaving it live.
      expect(currentVad!.pause).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('captures successfully after the mount effect re-runs (cleanup must not poison the unmounted flag)', async () => {
    // Field regression (desktop AND mobile, deployed build): the mount
    // effect's cleanup marks the instance unmounted, but the effect body
    // never reset the flag — so an effect re-run (auth-settle remount
    // churn; StrictMode double-invoke here) left a LIVE instance flagged
    // unmounted forever. Post-start verification then discarded a provably
    // healthy capture (VAD listening, live stream, generation intact) and
    // the mic gate parked the session in error right after
    // "started micVAD". StrictMode reproduces the exact cleanup-then-rerun
    // sequence on one hook instance.
    const strictWrapper = ({ children }: { children: ReactNode }) => (
      <React.StrictMode>
        <TranscriptionProvider>{children}</TranscriptionProvider>
      </React.StrictMode>
    );
    const { result } = renderHook(() => useWhisper(), { wrapper: strictWrapper });
    await initFully(result);

    let succeeded = false;
    await act(async () => {
      succeeded = await result.current.startRecording();
    });

    expect(succeeded).toBe(true);
    expect(result.current.currentState).toBe('LISTENING');
    expect(result.current.micError).toBeNull();
    // A poisoned discard would have paused the healthy VAD.
    expect(currentVad!.listening).toBe(true);
  });

  it('accepts a speech segment when the VAD redemption tail lowers the raw probability average', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    // 10 speech frames (~0.95) followed by the VAD's mandatory 5-frame
    // redemption tail (~0.1): raw average is 0.667, below the 0.7 gate, but
    // speech frames alone average 0.95 and must be accepted.
    await speakFrames([
      ...Array.from({ length: 10 }, () => ({ isSpeech: 0.95 })),
      ...Array.from({ length: 5 }, () => ({ isSpeech: 0.1 })),
    ]);

    expect(result.current.currentState).toBe('VERIFYING');
    const worker = MockWorker.instances[0];
    const calls = transcribeCalls(worker);
    expect(calls).toHaveLength(1);
    const correlationId = calls[0].correlationId!;
    expect(correlationId).toBeTruthy();

    await completeWorker(worker, correlationId, 'the Constitution');

    expect(result.current.finalTranscript).toBe('the Constitution');
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('reports the same segment id at speech onset and at commit so a transcript keeps its origin', async () => {
    const onSpeechStart = vi.fn();
    const onSegmentCommitted = vi.fn();
    const { result } = renderHook(() => useWhisper({ onSpeechStart, onSegmentCommitted }), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(Array.from({ length: 12 }, () => ({ isSpeech: 0.95 })));

    const worker = MockWorker.instances[0];
    const correlationId = transcribeCalls(worker)[0].correlationId!;
    expect(onSpeechStart).toHaveBeenCalledWith(correlationId);
    expect(onSegmentCommitted).not.toHaveBeenCalled();

    await completeWorker(worker, correlationId, 'the Constitution');

    expect(onSegmentCommitted).toHaveBeenCalledTimes(1);
    expect(onSegmentCommitted).toHaveBeenCalledWith(correlationId);
    expect(result.current.finalTranscript).toBe('the Constitution');
  });

  it('does not report a commit for a segment the speech-quality gate rejected', async () => {
    const onSegmentCommitted = vi.fn();
    const { result } = renderHook(() => useWhisper({ onSegmentCommitted }), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    // Speech-probability average far below the positive threshold: rejected.
    await speakFrames(Array.from({ length: 12 }, () => ({ isSpeech: 0.66 })));

    const worker = MockWorker.instances[0];
    await completeWorker(worker, transcribeCalls(worker)[0].correlationId!, 'noise');

    expect(onSegmentCommitted).not.toHaveBeenCalled();
    expect(result.current.finalTranscript).toBe('');
  });

  it.each([
    [{ echoCancellation: true }, true],
    [{ echoCancellation: false }, false],
    [{}, null],
  ] as const)('reports whether the browser applied echo cancellation (%j -> %s)', async (settings, expected) => {
    (window.navigator.mediaDevices as unknown as { getUserMedia: unknown }).getUserMedia = vi.fn(async () => makeLiveStream(settings));
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    expect(result.current.echoCancellationActive).toBeNull();

    await act(async () => {
      await result.current.startRecording();
    });

    expect(result.current.echoCancellationActive).toBe(expected);
  });

  it('still rejects a low-volume segment at completion', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames([
      ...Array.from({ length: 10 }, () => ({ isSpeech: 0.95, amplitude: 0.001 })),
      ...Array.from({ length: 5 }, () => ({ isSpeech: 0.1, amplitude: 0.001 })),
    ]);

    expect(result.current.currentState).toBe('VERIFYING');
    const worker = MockWorker.instances[0];
    const correlationId = transcribeCalls(worker)[0].correlationId!;
    await completeWorker(worker, correlationId, 'hallucinated text');

    expect(result.current.finalTranscript).toBe('');
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('still rejects speech frames whose probability average is below the positive threshold', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    // 0.68 is at/above the 0.65 negative threshold so frames count as speech,
    // but the average stays below the 0.7 positive threshold.
    await speakFrames(Array.from({ length: 10 }, () => ({ isSpeech: 0.68 })));

    expect(result.current.currentState).toBe('VERIFYING');
    const worker = MockWorker.instances[0];
    const correlationId = transcribeCalls(worker)[0].correlationId!;
    await completeWorker(worker, correlationId, 'hallucinated text');

    expect(result.current.finalTranscript).toBe('');
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('queues a segment completed during in-flight verification and dispatches it after the first result commits', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });
    const worker = MockWorker.instances[0];

    // Segment 1: dispatched, inference now in flight.
    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(Array.from({ length: 10 }, () => ({ isSpeech: 0.95 })));
    expect(result.current.currentState).toBe('VERIFYING');
    const first = transcribeCalls(worker);
    expect(first).toHaveLength(1);
    const firstId = first[0].correlationId!;

    // Segment 2 completes while segment 1's inference is still running. It
    // must be queued, not discarded, and must not start a second TRANSCRIBE.
    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(Array.from({ length: 10 }, () => ({ isSpeech: 0.95 })));
    expect(transcribeCalls(worker)).toHaveLength(1);
    expect(result.current.currentState).toBe('VERIFYING');

    await completeWorker(worker, firstId, 'sets up the government');
    expect(result.current.finalTranscript).toBe('sets up the government');
    expect(result.current.currentState).toBe('VERIFYING');
    const second = transcribeCalls(worker);
    expect(second).toHaveLength(2);
    const secondId = second[1].correlationId!;
    expect(secondId).not.toBe(firstId);

    await completeWorker(worker, secondId, 'defines the government');
    expect(result.current.finalTranscript).toBe(
      'sets up the government defines the government',
    );
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('promotes an actively capturing segment to speculative after the in-flight result commits', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });
    const worker = MockWorker.instances[0];

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(Array.from({ length: 10 }, () => ({ isSpeech: 0.95 })));
    const firstId = transcribeCalls(worker)[0].correlationId!;

    // Segment 2 starts and captures audio but has not ended yet.
    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(
      Array.from({ length: 10 }, () => ({ isSpeech: 0.95 })),
      false,
    );
    expect(transcribeCalls(worker)).toHaveLength(1);

    await completeWorker(worker, firstId, 'sets up the government');
    expect(result.current.finalTranscript).toBe('sets up the government');
    expect(result.current.currentState).toBe('SPECULATIVE');
    expect(transcribeCalls(worker)).toHaveLength(1);

    await act(async () => {
      vadOptions.onSpeechEnd();
    });
    expect(result.current.currentState).toBe('VERIFYING');
    const calls = transcribeCalls(worker);
    expect(calls).toHaveLength(2);
    const secondId = calls[1].correlationId!;
    expect(secondId).not.toBe(firstId);

    await completeWorker(worker, secondId, 'defines the government');
    expect(result.current.finalTranscript).toBe(
      'sets up the government defines the government',
    );
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('a VAD misfire during verification discards only the new segment and preserves the in-flight result', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });
    const worker = MockWorker.instances[0];

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(Array.from({ length: 10 }, () => ({ isSpeech: 0.95 })));
    const firstId = transcribeCalls(worker)[0].correlationId!;

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(
      [{ isSpeech: 0.95 }],
      false,
    );
    await act(async () => {
      vadOptions.onVADMisfire();
    });

    expect(result.current.currentState).toBe('VERIFYING');
    await completeWorker(worker, firstId, 'sets up the government');
    expect(result.current.finalTranscript).toBe('sets up the government');
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('still cancels a speculative segment on VAD misfire when nothing is in flight', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    expect(result.current.currentState).toBe('SPECULATIVE');
    await act(async () => {
      vadOptions.onVADMisfire();
    });
    expect(result.current.currentState).toBe('LISTENING');
    expect(transcribeCalls(MockWorker.instances[0])).toHaveLength(0);
  });

  it('keeps an in-flight verification when startRecording is re-entered during playback or a silence nudge', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });
    const worker = MockWorker.instances[0];

    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(Array.from({ length: 10 }, () => ({ isSpeech: 0.95 })));
    expect(result.current.currentState).toBe('VERIFYING');
    const firstId = transcribeCalls(worker)[0].correlationId!;

    // The conversation hook calls startRecording() again while a turn is
    // playing or the silence nudge fires. Capture is already live, so this
    // must not reset the in-flight correlation/FSM or drop the result.
    await act(async () => {
      await result.current.startRecording();
    });
    expect(result.current.currentState).toBe('VERIFYING');
    expect(transcribeCalls(worker)).toHaveLength(1);

    await completeWorker(worker, firstId, 'soldiers who died in military service');
    expect(result.current.finalTranscript).toBe('soldiers who died in military service');
    expect(result.current.currentState).toBe('LISTENING');
  });

  it('keeps an in-flight verification when capture restarts after stopRecording flushes the next segment', async () => {
    const { result } = renderHook(() => useWhisper(), { wrapper });
    await initFully(result);
    await act(async () => {
      await result.current.startRecording();
    });
    const worker = MockWorker.instances[0];

    // Segment A is dispatched and enters VERIFYING.
    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(Array.from({ length: 10 }, () => ({ isSpeech: 0.95 })));
    expect(result.current.currentState).toBe('VERIFYING');
    const firstId = transcribeCalls(worker)[0].correlationId!;

    // Segment B starts capturing while A is still verifying.
    await act(async () => {
      vadOptions.onSpeechStart();
    });
    await speakFrames(
      Array.from({ length: 8 }, () => ({ isSpeech: 0.95 })),
      false,
    );

    // A completes: its transcript commits and B is promoted to SPECULATIVE.
    await completeWorker(worker, firstId, 'soldiers who died in military service');
    expect(result.current.finalTranscript).toBe('soldiers who died in military service');
    expect(result.current.currentState).toBe('SPECULATIVE');

    // The conversation hook sends the transcript, which stops capture. The
    // manual flush dispatches B, leaving a new verification in flight while the
    // turn response immediately restarts capture.
    await act(async () => {
      result.current.stopRecording();
    });
    await act(async () => {
      result.current.clearTranscript();
    });
    expect(result.current.currentState).toBe('VERIFYING');
    expect(transcribeCalls(worker)).toHaveLength(2);
    const secondId = transcribeCalls(worker)[1].correlationId!;

    await act(async () => {
      await result.current.startRecording();
    });
    // Restart must not drop B's correlation or strand the FSM in VERIFYING.
    expect(result.current.currentState).toBe('VERIFYING');

    await completeWorker(worker, secondId, 'to honor those who served');
    expect(result.current.finalTranscript).toBe('to honor those who served');
    expect(result.current.currentState).toBe('LISTENING');

    // The pipeline is still usable for the next utterance.
    await act(async () => {
      vadOptions.onSpeechStart();
    });
    expect(result.current.currentState).toBe('SPECULATIVE');
  });
});
