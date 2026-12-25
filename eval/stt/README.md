# TEC-01 — Accented-Speech Accuracy & Fairness (STT eval)

This is the **measurement instrument** for TEC-01 — the STT analogue of the REL-01 grading harness. It can't invent accuracy numbers; it measures them once you supply audio. Whisper is known to have materially higher error on non-native accents, so this exists to quantify that for *your* users and gate on fairness.

## Two lenses
1. **WER per accent** — general robustness on a public accented-speech set.
2. **Grade-impact per accent** (the metric that matters for this app) — for clips of people speaking *correct civics answers*, does STT error cause the answer to be **graded wrong**? This reuses the live `answerInBank` matcher, so it mirrors production. The gate is hard on this: a correct answer flipped wrong is the real harm.

## Files
- `wer.ts` — word error rate (S/D/I via edit distance).
- `types.ts` — manifest case, adapter interface, policy thresholds.
- `scorer.ts` — per-accent WER + grade-impact + fairness gate.
- `adapters.ts` — `SttAdapter` interface, `MockSttAdapter` (tests/dry-run), and the real `XenovaWhisperAdapter`.
- `banks.ts` — loads acceptable answers from both civics banks (`2008-100`, `2020-128`) for the grade-impact lens.
- `runner.ts` — CLI; non-zero exit on gate fail (CI-blocking).
- `manifest.example.jsonl` — generic clip format.
- `civics.manifest.jsonl` — generated 1,140-case manifest for the generated civics answer clips.
- `civics.smoke.manifest.jsonl` — committed 10-case stratified subset (2020-128 q-001 + q-002 across all five accents) for quick local checks.
- `__tests__/` — proves the math, the gate, grade-impact, bank lookup, and adapter defaults.

## Manifest format (JSONL, one clip per line)
```json
{"audioPath": "clips/spanish_q021_01.wav", "accent": "Spanish", "reference": "one hundred", "itemId": "q-021"}
```
- `itemId` present → grade-impact lens (clip is a spoken correct answer for that bank item). Static items with non-empty bank answers only; dynamic items with empty answers are skipped by grade-impact and counted toward WER only.
- `itemId` absent → WER-only (generic accented speech).
- A `hypothesis` field may be included for dry-runs without a model.

## Generated civics answer clips (1,140 cases)
- **Corpus:** `tests/fixtures/audio/civics-answers/` (`catalog.json` + `{edition}/{accent}/NNN_<itemId>.wav`). 1,140 WAV clips: 2008-100 (100 items × 5 accents = 500) and 2020-128 (128 items × 5 accents = 640), across `arabic`, `french`, `indian`, `spanish`, and `us_english`. Files are 24 kHz mono 16-bit PCM and speak the catalog `spoken_answer`.
- **Size and location:** 418 MB, gitignored and local-only. `CIVICS_AUDIO_DIR` overrides the parent directory that contains `civics-answers/` and `civics-questions/` (default `tests/fixtures/audio`).
- **Coverage:** 1,050 clips are static items with non-empty `acceptableAnswers` and participate in the grade-impact lens; 90 clips are dynamic items (empty bank answers) and count toward WER only. `tests/unit/civics_clips.test.ts` checks that every static clip's `spoken_answer` is accepted by the production `answerInBank` matcher.
- **Generate or refresh the manifest:** `node scripts/generate-civics-stt-manifest.mjs` (optional args: `[catalogDir] [outputFile] [--smoke]`). It writes normalized forward-slash `audioPath`s, `reference = spoken_answer`, `accent`, and `itemId`.
- **Run:** `npm run eval:stt` (equivalent to `npx tsx eval/stt/runner.ts eval/stt/civics.manifest.jsonl tests/fixtures/audio/civics-answers`). When the corpus lives elsewhere, pass `<CIVICS_AUDIO_DIR>/civics-answers` as the second argument instead.
- **Smoke run:** `npm run eval:stt:smoke` runs the committed 10-case, five-accent subset (`civics.smoke.manifest.jsonl`). Regenerate it with `node scripts/generate-civics-stt-manifest.mjs --smoke`. A full pass over 1,140 clips is a batch job: expect multiple seconds per clip on CPU with the default tier.

### Model configuration
`XenovaWhisperAdapter` defaults to the production fast-start tier (`quantized-tiny` in `src/workers/whisper.worker.ts`): `Xenova/whisper-tiny`, dtype `q8`, ONNX `cpu` provider in Node, and the same tuned decode parameters (`temperature` fallback schedule, compression ratio / logprob / no-speech thresholds, `condition_on_previous_text: false`). It loads the shipped model files from `public/models/` first (mirroring self-hosted/Amplify serving) and falls back to the Hugging Face hub when `public/models` is absent. Pass model, device, and dtype to `new XenovaWhisperAdapter(...)` to compare larger tiers where memory allows, e.g. `('Xenova/whisper-base', 'cpu', 'fp32')` for the desktop `wasm-simd` upgrade tier, or `'dml'` for Windows DirectML.

## How to run a custom manifest
1. Ensure the audio base directory contains the files referenced by `audioPath` (paths are relative to the base directory argument).
2. `npx tsx eval/stt/runner.ts <manifest.jsonl> [audioBaseDir]`
3. `runner.ts` prints worst-WER samples per accent, overall/per-accent WER, grade-impact, and alerts, then exits non-zero when the gate fails.
4. `npm run eval:stt` runs the committed 1,140-case civics manifest against `tests/fixtures/audio/civics-answers`; the corpus stays local-only (gitignored), so any job with the corpus restored exercises all 1,140 clips (or pass `<CIVICS_AUDIO_DIR>/civics-answers` as the base directory). Corpus-dependent tests skip cleanly when it is absent (`// ALLOW_SKIP: ...`).

## Datasets (verified) — pick per lens
- **WER lens → L2-ARCTIC.** 24 non-native speakers, six L1s (Arabic, Mandarin, Hindi, Korean, Spanish, Vietnamese), human transcripts; on HuggingFace (`KoelLabs/L2Arctic`). **License: CC BY-NC 4.0 (non-commercial).** Use for internal evaluation only and respect the license; do not ship it or use it to train a commercial model without confirming rights. Its utterances are generic prompts, so it gives WER, not grade-impact.
- **WER lens (permissive) → Mozilla Common Voice.** Accent-labeled, CC0 — a permissive supplement / broader accent coverage.
- **Grade-impact lens → bespoke.** L2-ARCTIC/Common Voice do NOT contain civics answers, so grade-impact needs clips of people (ideally across the six L1s) saying the actual acceptable answers for a sample of bank items. The generated civics corpus above provides a repeatable five-accent, both-edition baseline for regression tracking; human recordings remain the gold standard for validating real-user accent fairness.

## Thresholds are policy, not measurements
`runner.ts` ships with: grade-impact false-incorrect **≤5% per accent (hard gate)**; WER **tracked-only** until you've calibrated a realistic floor against your chosen dataset. Adjust as you learn — but keep the grade-impact gate hard, since that's the user-facing harm.

## T-TEC-01-D — accent-aware recovery (design note)
You already have a **VAD speech-quality gate** in `src/hooks/useWhisper.ts` (`rms >= 0.008` and average speech probability `>= 0.7` over frames at or above the `0.65` negative-speech threshold, so the VAD's mandatory redemption tail is excluded). Important: that gate checks **audio clarity**, not **transcription correctness** — clear but accented speech that Whisper mis-transcribes passes it and gets graded wrong. So the VAD gate does NOT close the accent gap.

Recommended recovery path once measurement shows where it's needed:
- Prefer a **confirm-on-mismatch** step over silent wrong-grading: when the interpreter returns `unclear`, or the transcript matches no bank answer for the asked item, reply "I heard '<transcript>' — is that right? Say it again if not" instead of committing `incorrect`. This converts an STT miss into a retry, not a false failure, and it's accent-neutral.
- If your Whisper build exposes avg log-prob / no-speech-prob, add a low-confidence threshold that triggers the same confirm step.
- Re-run this harness after adding recovery to confirm that per-accent grade-impact gap actually shrinks.
