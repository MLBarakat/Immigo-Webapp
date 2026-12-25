# E2E Testing (Playwright) — Milestone 4

Milestones complete: 1) Skeleton, 2) Expanded coverage, 3) CI/hardening infra, 4) Production parity & hardening.

## Quick start
1. `npx playwright install chromium`
2. Run: `npx playwright test`
3. UI: `npx playwright test --ui`
4. Report: `npx playwright show-report`

## Milestone 4 additions
- **Test isolation**: `fixtures/isolation.ts` generates unique per-test users, `mockSupabaseAuthWithIsolation()`
- **Global teardown**: `global-teardown.ts` cleans temporary artifacts
- **Visual regression**: `visual-regression.spec.ts` uses `@percy/playwright` snapshots (Auth, Workspace)
- **Edge cases**: `edge-cases.spec.ts` (empty/long inputs, debounce, navigation)
- **Performance/memory**: `performance.spec.ts` (heap growth guard, LCP)
- **Retries & sharding**: configured in `playwright.config.ts` (CI 2 retries, 1 worker)

## Running modes
- PR/CI: `npx playwright test` (uses global setup for storageState, fake media, routes mocked)
- Local dev: `npx playwright test --headed`
- Nightly: GitHub Actions `e2e-nightly.yml` against staging with secrets

## Hermetic testing
Use `mockSupabaseAuth()` or `mockSupabaseAuthWithIsolation()` to run without real Supabase. Use `page.route()` to mock `/transcript`/`/complete-session`. Synthetic WAV in `assets/sample-speech.wav` + fake media flags enables real VAD/Whisper pipeline.

## Generated civics answer clips
- **Corpus:** `tests/fixtures/audio/civics-answers/{edition}/{accent}/NNN_<itemId>.wav` + `catalog.json` holds 1,140 generated USCIS civics answer clips (2008-100 and 2020-128, five accents each; 418 MB). The directory is gitignored/local-only; set `CIVICS_AUDIO_DIR` to the directory containing `civics-answers/` and `civics-questions/` if the clips live elsewhere (default `tests/fixtures/audio`).
- **Shared loader:** `tests/fixtures/audio/civicsClips.ts` validates catalog entries, normalizes `wav_path` to forward slashes, and fails loudly when a clip is missing (`getCivicsClip`, `listCivicsClips`, `loadCivicsCatalog`). Unit coverage lives in `tests/unit/civics_clips.test.ts`.
- **Controllable fake microphone:** call `installControllableMicrophone(page)` before the first navigation, then `speakCivicsClip(page, { edition, itemId, accent })` after VAD is listening. It exposes `window.__aiVoice.speakBase64(...)` backed by a persistent `AudioContext` → `MediaStreamAudioDestinationNode`, so a single session can speak multiple turns. The older one-shot `installSyntheticSpeech` remains for existing tests.
- **Question narration corpus:** `tests/fixtures/audio/civics-questions/{edition}/us_english/NNN_<itemId>.wav` + `catalog.json` holds 228 question-narration clips (100 for 2008-100, 128 for 2020-128). It is also gitignored/local-only. Use `getCivicsClipBase64(..., 'questions')` (or `getCivicsClip`) to return a real question clip as the mocked `/transcript` `audioData` and its text as `responseText`; the app then plays that clip through its HTML audio element while the test controls the learner side through the fake microphone.
- **Specs:**
  - `voice-civics-clips.spec.ts` plays `2020-128/q-127/us_english` through the real browser VAD + Whisper pipeline and asserts the `/transcript` payload (`inputMethod: "voice"`).
  - `voice-full-audio-mode.spec.ts` tests both sides of a full voice turn: the app narrates a question clip as `audioData`, the learner answers with the matching answer clip, and a two-turn run covers questions and answers in sequence.
  - `voice-accent-clips.spec.ts` sends one real answer clip per generated accent (`us_english`, `indian`, `spanish`, `arabic`, `french`) through the browser VAD + Whisper pipeline in one session and asserts each voice transcript and tutor reply.
  - `voice-leakage.spec.ts` injects the app's own question clip into the live microphone while that clip is playing (speaker bleed / self-listening). It also closes the loop for real: `installControllableMicrophone(page, { leakage })` taps the app's actual Polly `<audio>` element and feeds it back into the fake mic through a modelled speaker path (delay, band-limiting, attenuation, room noise), then asserts the app stays Speaking, sends no second voice turn, and that the leak really reached the mic and the VAD. It asserts the app does not transcribe or answer its own narration, does not interrupt itself, still accepts a real learner answer as a barge-in, and still transcribes the same question clip when the learner repeats it after narration ends.
  - All of these need the local Supabase stack and the clip corpora, and use long timeouts (300-420 s) because browser model setup + inference is slow. When a corpus is absent the suite skips cleanly via `hasCivicsCorpus()` / `test.skip` with an `ALLOW_SKIP` reason; restore `tests/fixtures/audio/civics-answers` and `tests/fixtures/audio/civics-questions`, or set `CIVICS_AUDIO_DIR` to the directory containing them, to run locally.

## CI artifacts
All runs upload `playwright-report/`, `test-results/` (includes `junit.xml`), traces/screenshots/videos on retry/failure.
