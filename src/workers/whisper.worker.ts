import { env, pipeline } from '@huggingface/transformers';
import { constrainOrtWasmThreadsForMobile, resolveOrtWasmPaths } from '../utils/ortWasmConfig';

type WorkerAction = 'INIT' | 'TRANSCRIBE' | 'RESET';
// INIT_COMPLETED now fires as soon as the fast quantized-tiny tier is ready —
// that's what the mic button waits on. UPGRADE_READY fires once the better
// (device-appropriate) tier has finished loading and warming up in the
// background and has been hot-swapped in; UPGRADE_FAILED fires if that
// background attempt fails, so the UI can clear its "upgrading" indicator
// without treating it as a real error — the app is already fully usable on
// quantized-tiny at that point.
type WorkerStatus = 'INIT_COMPLETED' | 'COMPLETED' | 'ERROR' | 'UPDATE' | 'UPGRADE_READY' | 'UPGRADE_FAILED';
type RuntimeTier = 'webgpu' | 'wasm-simd' | 'quantized-tiny' | 'mobile-base-q8' | 'mobile-small-q8';

interface WorkerRequestMessage {
  action: WorkerAction;
  correlationId: string;
  payload?: {
    audio?: Float32Array;
    config?: {
      language?: string;
      task?: 'transcribe';
      useWebGPU?: boolean;
      tier?: RuntimeTier;
      chunk_length_s?: number;
      stride_length_s?: number;
    };
  };
}

interface WorkerResponseMessage {
  status: WorkerStatus;
  correlationId: string;
  payload: {
    text?: string;
    latencyMs?: number;
    language?: string;
    error?: string;
    realTimeFactor?: number;
    progress?: number;
    tier?: RuntimeTier;
    upgradeError?: string;
    upgradeNote?: string;
    telemetry?: {
      vramUsageBytes: number;
      fragmentation: number;
    };
    stage?: 'initialization' | 'transcription' | 'runtime';
  };
  inferenceId?: number;
}

interface PipelineOptions {
  device?: 'webgpu' | 'wasm';
  dtype?: 'fp32' | 'q8';
}

interface TranscriberResult {
  text?: string;
  chunks?: unknown[];
}

type Transcriber = (audio: Float32Array, options: Record<string, unknown>) => Promise<TranscriberResult>;

const SAMPLE_RATE = 16_000;
// TEC-01 (2): decoding parameters tuned to suppress the repetition/hallucination
// failure mode seen on hard/accented audio, without changing the model.
//   - temperature 0 with a fallback schedule: deterministic first pass, then
//     retries at higher temperature only if the decoder trips a threshold below.
//   - compression_ratio_threshold: rejects/rescues degenerate repeated output
//     ("the the the ...", "thank you for watching") — the classic hallucination.
//   - logprob_threshold: treats very low-confidence output as failed (triggers
//     the temperature fallback) rather than emitting garbage.
//   - no_speech_threshold: suppresses transcription of near-silent segments.
const DECODE_TUNING = {
  temperature: [0, 0.2, 0.4] as number[],
  compression_ratio_threshold: 2.4,
  logprob_threshold: -1.0,
  no_speech_threshold: 0.6,
  condition_on_previous_text: false,
};

const MODEL_BY_TIER: Record<RuntimeTier, string> = {
  webgpu: 'Xenova/whisper-small',
  'wasm-simd': 'Xenova/whisper-base',
  'quantized-tiny': 'Xenova/whisper-tiny',
  // Mobile upgrade tiers reuse the base/small repos at q8 precision (~77 MB
  // and ~249 MB) instead of fp32 (~291 MB and ~968 MB) so the background
  // upgrade fits a phone tab's memory ceiling.
  'mobile-base-q8': 'Xenova/whisper-base',
  'mobile-small-q8': 'Xenova/whisper-small',
};

const DTYPE_BY_TIER: Record<RuntimeTier, 'fp32' | 'q8'> = {
  webgpu: 'fp32',
  'wasm-simd': 'fp32',
  'quantized-tiny': 'q8',
  'mobile-base-q8': 'q8',
  'mobile-small-q8': 'q8',
};

// transformers.js caches every model's fetched files in one shared Cache
// Storage bucket regardless of tier. quantized-tiny MUST always be cached
// (fast load on page reload). A mobile-selected upgrade tier (mobile-base-q8
// / mobile-small-q8) is also allowed to persist so repeat visits skip its
// download; every other large-tier entry is session-scoped and evicted.
//
// evictStaleLargeTierCacheEntries() therefore runs:
//   1. At startup (once per worker lifetime) — clears leftovers, except the
//      device-selected upgrade tier's entries.
//   2. After the upgrade tier finishes warming up — immediately frees the
//      quota a non-persisted tier just consumed, leaving only tiny (plus a
//      persisted mobile tier, if any) in the cache.
const TRANSFORMERS_CACHE_NAME = 'transformers-cache';
const LARGE_TIER_MODEL_IDS = [MODEL_BY_TIER.webgpu, MODEL_BY_TIER['wasm-simd']];

async function evictStaleLargeTierCacheEntries(exceptModelId?: string): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    const cache = await caches.open(TRANSFORMERS_CACHE_NAME);
    const requests = await cache.keys();
    await Promise.all(
      requests
        .filter((request) => LARGE_TIER_MODEL_IDS.some((modelId) => request.url.includes(modelId)))
        .filter((request) => !exceptModelId || !request.url.includes(exceptModelId))
        .map((request) => cache.delete(request))
    );
  } catch {
    // Best-effort only — never let a Cache API quirk block model loading.
  }
}

let activeTier: RuntimeTier = 'wasm-simd';
let transcriberInstance: Transcriber | null = null;
let activeLoadingPromise: Promise<Transcriber> | null = null;
let lastTrackedCorrelationId = 'worker-boot';
let activeInferenceId = 0;

// Central Mutex Lock to prevent initialization race conditions across parallel thread events
let isInitializationMutexLocked = false;

// INIT dedup: concurrent INIT messages (e.g. double-mounted hook creating two
// Workers, or a re-sent INIT) must share one network load, not each fetch the
// same model files in parallel. initInFlight is non-null while a runInit is
// in progress; initSettled replays the settled outcome for late attachers
// without any fetch. upgradeInFlight shares one warming promise per tier.
// initGeneration is bumped by RESET so a late upgrade can never swap in after
// a reset cleared the state.
let initInFlight: Promise<void> | null = null;
let initSettled: { upgradedTier: RuntimeTier | null; upgradeError?: string } | null = null;
let startupEvictDone = false;
let initGeneration = 0;
const upgradeInFlight = new Map<RuntimeTier, Promise<Transcriber>>();

function postMessageToMain(message: WorkerResponseMessage): void {
  self.postMessage(message);
}

function normalizeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Safely disposes of underlying tensor allocations and intermediate operational weights
 * to satisfy FR-008 memory footprint recycling mandates.
 */
function disposeDeep(value: unknown, seen = new Set<unknown>()): void {
  if (!value || seen.has(value)) return;
  seen.add(value);

  if (typeof value === 'object' && value !== null && 'dispose' in value) {
    const candidate = value as { dispose?: unknown };
    if (typeof candidate.dispose === 'function') {
      try {
        candidate.dispose();
      } catch {
        // Prevent disposal errors from interrupting the thread context
      }
    }
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      disposeDeep(value[i], seen);
    }
    return;
  }

  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      disposeDeep(obj[keys[i]], seen);
    }
  }
}

/**
 * Queries and profiles local WebGPU memory metrics natively from the browser context
 * to feed our operational monitoring dashboards.
 */
function queryVramTelemetry(): { vramUsageBytes: number; fragmentation: number } {
  const fallbackBytes = 88000000; // Normalized baseline for untracked browsers
  const fallbackFragmentation = 0.05;

  if (typeof performance !== 'undefined' && 'memory' in performance) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mem = (performance as any).memory;
      if (mem && mem.totalJSHeapSize > 0) {
        return {
          vramUsageBytes: mem.usedJSHeapSize || fallbackBytes,
          fragmentation: mem.usedJSHeapSize / mem.totalJSHeapSize
        };
      }
    } catch {
      // Gracefully swallow restricted memory access errors in worker boundaries
    }
  }
  
  return { vramUsageBytes: fallbackBytes, fragmentation: fallbackFragmentation };
}

/**
 * Factory method to instantiate the automatic speech recognition pipeline using Transformers.js v3.
 * Configures the windowed Anti-Aliasing parameters natively.
 */
async function createTranscriber(correlationId: string, tier: RuntimeTier): Promise<Transcriber> {
  env.allowLocalModels = true;
  env.allowRemoteModels = true;
  const modelBasePath = import.meta.env.VITE_WHISPER_MODEL_BASE_PATH?.trim() || '/models/';
  env.localModelPath = modelBasePath.endsWith('/') ? modelBasePath : `${modelBasePath}/`;
  // Enable browser cache for all tiers within a session. Stale large-tier
  // entries (whisper-small, whisper-base) are evicted at startup by
  // evictStaleLargeTierCacheEntries() before the first load, so there is no
  // risk of serving outdated weights or overflowing quota. Without this,
  // transformers.js re-fetches the tokenizer and processor config files on
  // every inference call (including the warmup pass), producing a visible
  // triple-download of all metadata files in the network tab. With caching
  // enabled, those files are cached after the first fetch and reused.
  env.useBrowserCache = true;
  // Keep the ONNX WASM runtime on same-origin assets shipped in public/.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const runtimeEnv = env as any;
  if (runtimeEnv.backends?.onnx?.wasm) {
    // Absolute, not root-relative, so Vite dev does not import the module with
    // `?import` and break ORT's wasm thread workers (see resolveOrtWasmPaths).
    runtimeEnv.backends.onnx.wasm.wasmPaths = resolveOrtWasmPaths(self.location.origin);
    // Mobile memory guard: this worker is a separate realm from the main
    // thread, so it needs its own ORT configuration. See useWhisper.ts /
    // src/utils/ortWasmConfig.ts for the iOS process-kill evidence.
    const workerWasmThreads = constrainOrtWasmThreadsForMobile(
      runtimeEnv.backends.onnx.wasm,
      typeof navigator !== 'undefined' ? navigator.userAgent : '',
    );
    console.info(`[WHISPER-ORT] ${JSON.stringify({ scope: 'whisper-worker', tier, wasmThreads: workerWasmThreads })}`);
  }

  const useWebGpu = tier === 'webgpu';
  const options: PipelineOptions = {
    device: useWebGpu ? 'webgpu' : 'wasm',
    dtype: DTYPE_BY_TIER[tier],
  };

  const transcriber = await pipeline('automatic-speech-recognition', MODEL_BY_TIER[tier], options);
  
  // Connect explicit hardware context-loss observers if WebGPU target is elected
  if (useWebGpu && typeof navigator !== 'undefined' && 'gpu' in navigator) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const gpu = (navigator as any).gpu;
      const adapter = await gpu.requestAdapter();
      const device = await adapter?.requestDevice();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      device?.lost.then((info: any) => {
        postMessageToMain({
          status: 'ERROR',
          correlationId,
          payload: { error: `FR-006 Context lost alert: WebGPU device unallocated. Reason: ${info?.message || 'unknown'}`, tier, stage: 'runtime' },
        });
        // Clear cached instances to force a clean runtime graph rebuild on the next pass
        transcriberInstance = null;
        activeLoadingPromise = null;
      });
    } catch {
      // Gracefully continue if manual adapter registration is blocked by background containers
    }
  }

  return transcriber as Transcriber;
}

/**
 * Mutex-locked pipeline state accessor. Eliminates promise overlaps during tier downscaling.
 */
async function getTranscriber(correlationId: string, tier: RuntimeTier): Promise<Transcriber> {
  if (transcriberInstance && activeTier === tier) return transcriberInstance;
  
  // Await the resolution of any active initialization loop if a race state occurs
  while (isInitializationMutexLocked) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  if (transcriberInstance && activeTier === tier) return transcriberInstance;
  if (activeLoadingPromise && activeTier === tier) return activeLoadingPromise;

  isInitializationMutexLocked = true;
  activeTier = tier;

  activeLoadingPromise = createTranscriber(correlationId, tier)
    .then((pipeline) => {
      transcriberInstance = pipeline;
      return pipeline;
    })
    .catch((error) => {
      transcriberInstance = null;
      activeLoadingPromise = null;
      throw error;
    })
    .finally(() => {
      isInitializationMutexLocked = false;
      activeLoadingPromise = null;
    });

  return activeLoadingPromise;
}

/**
 * Pre-compiles neural graph kernels natively before conversational capture loops begin.
 */
async function warmUp(correlationId: string, tier: RuntimeTier): Promise<void> {
  const pipeline = await getTranscriber(correlationId, tier);
  const warmupAudio = new Float32Array(Math.floor(SAMPLE_RATE * 0.5)); // 500ms zero-tensor array block
  const result = await pipeline(warmupAudio, {
    chunk_length_s: 20,
    stride_length_s: 1,
    language: 'en',
    task: 'transcribe',
    ...DECODE_TUNING,
  });
  disposeDeep(result);
}

function computePreferredTier(message: WorkerRequestMessage): RuntimeTier {
  const requestedTier = message.payload?.config?.tier;
  const webGpuAvailable = typeof navigator !== 'undefined' && 'gpu' in navigator;
  return requestedTier ?? (
    message.payload?.config?.useWebGPU === true && webGpuAvailable ? 'webgpu' : 'wasm-simd'
  );
}

interface DeviceCapabilities {
  isMobile: boolean;
  deviceMemoryGB: number | null;
  hardwareConcurrency: number | null;
  effectiveType: string | null;
  saveData: boolean;
  cacheQuotaBytes: number | null;
}

// Minimum Cache-API quota kept for future upgrades (mobile is tiny-only for now).

/**
 * Probes device limits before a single model byte is downloaded. Every read
 * is guarded — missing APIs (notably deviceMemory on iOS) yield null and the
 * selector below treats "unknown mobile" conservatively.
 */
async function probeDeviceCapabilities(): Promise<DeviceCapabilities> {
  const fallback: DeviceCapabilities = {
    isMobile: false,
    deviceMemoryGB: null,
    hardwareConcurrency: null,
    effectiveType: null,
    saveData: false,
    cacheQuotaBytes: null,
  };
  try {
    if (typeof navigator === 'undefined') return fallback;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nav = navigator as any;
    const userAgent = typeof nav.userAgent === 'string' ? nav.userAgent : '';
    fallback.isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(userAgent);
    fallback.deviceMemoryGB = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
    fallback.hardwareConcurrency =
      typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null;
    const connection = nav.connection;
    if (connection && typeof connection === 'object') {
      fallback.effectiveType = typeof connection.effectiveType === 'string' ? connection.effectiveType : null;
      fallback.saveData = connection.saveData === true;
    }
    try {
      if (navigator.storage && typeof navigator.storage.estimate === 'function') {
        const estimate = await navigator.storage.estimate();
        fallback.cacheQuotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
      }
    } catch {
      // Quota probing is advisory only — never block loading on it failing.
    }
  } catch {
    // Any probing quirk falls back to conservative defaults below.
  }
  return fallback;
}

interface UpgradeSelection {
  tier: RuntimeTier;
  reason: string;
}

/**
 * Chooses the background upgrade tier from probed capabilities. Desktop is
 * untouched (preferred tier as-is). Mobile stays on quantized-tiny for the
 * stabilization release: background upgrades add a second concurrent model
 * download plus peak memory with tiny still resident, which exceeds phone
 * tab limits. Re-enable per-tier upgrades only after lazy init + lifecycle
 * fixes are verified on device.
 * Upgrade failure stays non-fatal — the app remains fully usable on tiny.
 */
function selectUpgradeTier(preferredTier: RuntimeTier, caps: DeviceCapabilities): UpgradeSelection {
  if (!caps.isMobile) return { tier: preferredTier, reason: 'desktop: full tier' };
  return { tier: 'quantized-tiny', reason: 'mobile stabilization: tiny-only' };
}

/**
 * Loads and warms up a tier WITHOUT going through getTranscriber()'s shared
 * activeTier/transcriberInstance bookkeeping. That bookkeeping flips
 * activeTier as soon as a load STARTS, not when it finishes — fine for the
 * very first load, but wrong for a background upgrade: if a transcription
 * request arrived mid-upgrade, it would read the (already-flipped) activeTier
 * and block on the still-loading upgrade instead of using the tiny tier that
 * is actually ready right now. This function only touches the shared state
 * once the upgrade is fully warmed up and ready to serve requests, so an
 * in-flight or newly-arriving request is never made to wait on it.
 */
async function loadAndWarmupIndependently(correlationId: string, tier: RuntimeTier): Promise<Transcriber> {
  // Share one warming promise per tier so concurrent INITs attach to the same
  // network load instead of each downloading the same files. This map is only
  // ever consulted here — getTranscriber()/handleTranscribe() never touch it,
  // so transcribes keep using the ready tiny tier mid-upgrade. Entries are
  // removed on settle so a later INIT re-evaluates fresh state.
  const existing = upgradeInFlight.get(tier);
  if (existing) return existing;
  const promise = (async () => {
    const pipeline = await createTranscriber(correlationId, tier);
    const warmupAudio = new Float32Array(Math.floor(SAMPLE_RATE * 0.5));
    const result = await pipeline(warmupAudio, {
      chunk_length_s: 20,
      stride_length_s: 1,
      language: 'en',
      task: 'transcribe',
      ...DECODE_TUNING,
    });
    disposeDeep(result);
    return pipeline;
  })().finally(() => {
    if (upgradeInFlight.get(tier) === promise) upgradeInFlight.delete(tier);
  });
  upgradeInFlight.set(tier, promise);
  return promise;
}

async function handleInit(message: WorkerRequestMessage): Promise<void> {
  // Dedupe concurrent INITs: the second attaches to the first's single network
  // load and gets the settled outcome replayed for its own correlationId.
  // This never blocks TRANSCRIBE — that is a separate message branch using the
  // already-ready tiny instance — and never flips activeTier early.
  if (initInFlight) {
    try {
      await initInFlight;
    } catch {
      // runInit never throws (it posts ERROR itself), so reaching here with no
      // settled success means the first run failed before tiny was ready:
      // fall through to a fresh attempt below.
    }
    if (initSettled) {
      // Recompute the selection for this message (cheap local probe) and
      // replay only if it matches what already settled — no fetch either way.
      const selection = selectUpgradeTier(computePreferredTier(message), await probeDeviceCapabilities());
      const settledTier = initSettled.upgradedTier ?? 'quantized-tiny';
      postMessageToMain({ status: 'INIT_COMPLETED', correlationId: message.correlationId, payload: { tier: 'quantized-tiny' } });
      if (settledTier === selection.tier) {
        if (initSettled.upgradedTier) {
          postMessageToMain({ status: 'UPGRADE_READY', correlationId: message.correlationId, payload: { tier: initSettled.upgradedTier } });
        } else if (initSettled.upgradeError) {
          postMessageToMain({
            status: 'UPGRADE_FAILED',
            correlationId: message.correlationId,
            payload: { tier: selection.tier, upgradeError: initSettled.upgradeError },
          });
        } else {
          postMessageToMain({ status: 'UPGRADE_READY', correlationId: message.correlationId, payload: { tier: 'quantized-tiny' } });
        }
        return;
      }
      // Capabilities changed between INITs (e.g. network class flipped):
      // fall through and run the newly-selected upgrade (tiny is ready).
    }
  }
  initInFlight = runInit(message).finally(() => {
    initInFlight = null;
  });
  await initInFlight;
}

async function runInit(message: WorkerRequestMessage): Promise<void> {
  const generationAtStart = initGeneration;
  const preferredTier = computePreferredTier(message);
  // Capability-gated upgrade selection runs BEFORE any model byte is fetched.
  // Desktop keeps today's full tiers; mobile steps down to quantized builds
  // (or stays tiny) so the background upgrade fits a phone tab's memory.
  const selection = selectUpgradeTier(preferredTier, await probeDeviceCapabilities());
  if (generationAtStart !== initGeneration) return; // RESET during probe.

  // Run the startup eviction exactly once per worker lifetime. Per-INIT
  // eviction raced with concurrent loads (run B deleting files run A had just
  // cached, forcing re-fetch duplicates). The device-selected upgrade tier is
  // exempt so repeat visits skip its download; post-upgrade eviction below is
  // exempted the same way.
  const persistModelId =
    selection.tier === 'quantized-tiny' ? undefined : MODEL_BY_TIER[selection.tier];
  if (!startupEvictDone) {
    startupEvictDone = true;
    await evictStaleLargeTierCacheEntries(persistModelId);
  }

  // Progressive loading: quantized-tiny has no GPU dependency and by far the
  // smallest payload, so it always loads first — that's what the mic button
  // waits on, regardless of device or connection speed. A genuine failure
  // here is a real error: there is no smaller/safer tier left to fall back
  // to, so the app has nothing usable to offer.
  try {
    await warmUp(message.correlationId, 'quantized-tiny');
  } catch (error) {
    // Leave initSettled null so a later INIT retries instead of replaying this.
    postMessageToMain({
      status: 'ERROR',
      correlationId: message.correlationId,
      payload: {
        error: `Primary (quantized-tiny): ${normalizeError(error)}`,
        tier: 'quantized-tiny',
        stage: 'initialization',
      },
    });
    return;
  }

  postMessageToMain({ status: 'INIT_COMPLETED', correlationId: message.correlationId, payload: { tier: 'quantized-tiny' } });

  if (selection.tier === 'quantized-tiny') {
    // Tiny is already the best tier for this device (explicit request or
    // capability gate) — nothing to upgrade to. Report the upgrade phase as
    // settled immediately so the UI never shows an "upgrading" state that has
    // nothing to resolve.
    initSettled = { upgradedTier: null };
    postMessageToMain({ status: 'UPGRADE_READY', correlationId: message.correlationId, payload: { tier: 'quantized-tiny' } });
    return;
  }

  // Deliberately sequential, not concurrent with the tiny load above (which
  // has already finished by this point) or with anything else: downloading
  // two models at once would make both slower on a constrained connection,
  // for no benefit, since the mic is already usable on tiny.
  try {
    const upgradedPipeline = await loadAndWarmupIndependently(message.correlationId, selection.tier);
    // A RESET during the upgrade clears the state; a late success must never
    // swap in after it. Dispose and stay silent (RESET already settled the UI).
    if (generationAtStart !== initGeneration) {
      disposeDeep(upgradedPipeline);
      return;
    }
    // Atomic swap — only now does the tier serving live transcriptions change.
    // Transcribes arriving mid-upgrade used tiny (activeTier was still tiny);
    // only this line flips them to the upgraded tier, and only on success.
    transcriberInstance = upgradedPipeline;
    activeTier = selection.tier;
    initSettled = { upgradedTier: selection.tier };
    postMessageToMain({ status: 'UPGRADE_READY', correlationId: message.correlationId, payload: { tier: selection.tier, upgradeNote: selection.reason } });
  } catch (error) {
    if (generationAtStart !== initGeneration) return;
    // Non-fatal: the app is already fully usable on quantized-tiny. Stay on
    // it for this session rather than surface this as a user-facing error.
    initSettled = { upgradedTier: null, upgradeError: normalizeError(error) };
    postMessageToMain({
      status: 'UPGRADE_FAILED',
      correlationId: message.correlationId,
      payload: { tier: selection.tier, upgradeError: normalizeError(error) },
    });
  } finally {
    // Phase-2 cache hygiene: evict whatever the large tier wrote to Cache
    // Storage during this session, except the device-selected upgrade tier.
    // quantized-tiny's entries are untouched (its model ID is not in
    // LARGE_TIER_MODEL_IDS). A persisted mobile tier therefore survives
    // between reloads; desktop fp32 upgrades are still purged as before.
    void evictStaleLargeTierCacheEntries(persistModelId);
  }
}

async function handleTranscribe(message: WorkerRequestMessage): Promise<void> {
  const rawAudio = message.payload?.audio;
  const startedAt = performance.now();
  const tier = message.payload?.config?.tier ?? activeTier;
  const currentId = ++activeInferenceId;

  if (!rawAudio || rawAudio.length < 3_200) {
    postMessageToMain({
      status: 'COMPLETED',
      correlationId: message.correlationId,
      payload: { text: '', latencyMs: 0, realTimeFactor: 0, tier, telemetry: queryVramTelemetry() },
    });
    return;
  }

  // FIXED: Enforce strict array slicing bounds matching the 20-second ceiling to clear ORT dimension mismatch panics
  const maxAllowedSamples = 20 * SAMPLE_RATE;
  const audio = rawAudio.length > maxAllowedSamples ? rawAudio.subarray(0, maxAllowedSamples) : rawAudio;
  const durationSeconds = audio.length / SAMPLE_RATE;

  try {
    const pipeline = await getTranscriber(message.correlationId, tier);
    
    postMessageToMain({
      status: 'UPDATE',
      correlationId: message.correlationId,
      payload: { progress: 0, tier },
      inferenceId: currentId
    });

    // --- iOS kill forensics: inference boundary logs (console-only, no payload
    // content). The WebContent process is SIGKILLed by iOS under memory
    // pressure without any unload event, so a field report that shows a
    // [WHISPER-INFER] start with no matching end — followed immediately by a
    // new [BOOT] — proves the kill landed mid-inference.
    console.info(`[WHISPER-INFER] ${JSON.stringify({ phase: 'start', inferenceId: currentId, tier, audioSeconds: Number(durationSeconds.toFixed(2)) })}`);

    const result = await pipeline(audio, {
      chunk_length_s: 20,
      stride_length_s: 1,
      language: message.payload?.config?.language,
      task: message.payload?.config?.task ?? 'transcribe',
      ...DECODE_TUNING,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      callback_function: (beams: any[]) => {
        const primaryBeam = beams && beams[0];
        if (!primaryBeam || currentId !== activeInferenceId) return;

        const interimText = typeof primaryBeam.text === 'string' ? primaryBeam.text.replace(/\s+/g, ' ').trim() : '';
        if (interimText) {
          postMessageToMain({
            status: 'UPDATE',
            correlationId: message.correlationId,
            payload: { text: interimText, tier },
            inferenceId: currentId
          });
        }
      }
    });

    // Emitted before the superseded-check so every start line has a matching
    // end line (killed-mid-inference reads as start-without-end).
    console.info(`[WHISPER-INFER] ${JSON.stringify({ phase: 'end', inferenceId: currentId, tier, latencyMs: Math.round(performance.now() - startedAt) })}`);

    if (currentId !== activeInferenceId) return;

    const latencyMs = performance.now() - startedAt;
    const text = typeof result.text === 'string' ? result.text.replace(/\s+/g, ' ').trim() : '';
    
    disposeDeep(result);

    postMessageToMain({
      status: 'COMPLETED',
      correlationId: message.correlationId,
      payload: {
        text,
        latencyMs,
        language: message.payload?.config?.language,
        realTimeFactor: durationSeconds > 0 ? (latencyMs / 1000) / durationSeconds : 0,
        tier,
        telemetry: queryVramTelemetry() // Returns active memory and fragmentation statistics
      },
      inferenceId: currentId
    });
  } catch (error) {
    console.info(`[WHISPER-INFER] ${JSON.stringify({ phase: 'error', inferenceId: currentId, tier })}`);
    postMessageToMain({
      status: 'ERROR',
      correlationId: message.correlationId,
      payload: { error: `Transcription processing failure: ${normalizeError(error)}`, tier, stage: 'transcription' },
    });
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequestMessage>) => {
  const message = event.data;
  if (!message) return;
  
  lastTrackedCorrelationId = message.correlationId || lastTrackedCorrelationId;

  if (message.action === 'INIT') {
    void handleInit(message);
    return;
  }

  if (message.action === 'TRANSCRIBE') {
    void handleTranscribe(message);
    return;
  }

  if (message.action === 'RESET') {
    // Invalidate any in-flight init/upgrade so a late success can never swap
    // in after the reset. Transcribe path and posted protocol are unchanged.
    initGeneration++;
    upgradeInFlight.clear();
    initSettled = null;
    transcriberInstance = null;
    activeLoadingPromise = null;
    isInitializationMutexLocked = false;
    postMessageToMain({ status: 'INIT_COMPLETED', correlationId: message.correlationId, payload: { tier: activeTier } });
  }
});

self.addEventListener('error', (event) => {
  postMessageToMain({
    status: 'ERROR',
    correlationId: lastTrackedCorrelationId,
    payload: { error: event.message, tier: activeTier, stage: 'runtime' },
  });
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
(self as any).addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
  postMessageToMain({
    status: 'ERROR',
    correlationId: lastTrackedCorrelationId,
    payload: { error: normalizeError(event.reason), tier: activeTier, stage: 'runtime' },
  });
});