# PR-B — Adaptive set sizing core, M-4/M-5 and engine `reco-2.0.0`

**Branch:** `dev` (started after PR-A `9ee9f6c`)
**Date:** 2026-12-13
**Status:** PR-B is complete for the server, database, engine, report timing
and card-policy behaviour. The visual card redesign (set-plan chips, option
frames, stop button, come-back line rendering) is PR-C work and is not part of
this receipt.

## What is done

| Task | State |
|---|---|
| `setSize.ts` with `computeSetPlan`, `shouldEndSetEarly`, `computeComeBack`, `buildNextOptions` | done, pure |
| Every constant in `params.ts` under `SET_PARAMS` | done |
| `ENGINE_VERSION` `reco-2.0.0` | done |
| Golden fixture (8 personas) | done, exact |
| Property tests (40,000 random learners) | done |
| 30-day simulation harness (8 learners) | done |
| M-4 `learning_activities.set_size` / `set_reason` | done, local only |
| M-5 early-`completed` rejection | done, local only |
| Client cannot write `set_size` / `set_reason`; service role can | done, DB test |
| Regenerated types and `docs/DATABASE.md` | done |
| Feature registry mappings | done |
| Server set freezing, `activityProgress`, summary options | done |
| F-12 report timing (server and client) | done |
| F-08 Daily Brief suppression | done |
| Fatigue recovery question (§5.7(c)) | done |
| Four-locale set-sizing copy | done |
| Client parsing of set plan, options, today, come-back, tomorrow | done |

## Golden table: TypeScript beside the asset

The asset (Python and the calculator's JS agree) and the new test agree on
every row.

| Persona | Asset first set | TS first set | Asset day | TS day | Reasons |
|---|---|---|---|---|---|
| New learner, fluent | 5 | 5 | 5 | 5 | new_learner, struggling, weekly_share |
| Slow speaker, 1 month, Study | 5 | 5 | 5+5+5 | 5+5+5 | struggling, time_cap, weekly_share |
| Struggling, 1–3 months | 8 | 8 | 8 | 8 | struggling, weekly_share |
| Final week, confident | 16 | 16 | 16+14 | 16+14 | final_week, weekly_share |
| Back after 6 days | 6 | 6 | 6 | 6 | warmup, weekly_share |
| 65/20 special list | 5 | 5 | 5 | 5 | weekly_share |
| Daily budget met by 11 am | 6 (bonus) | 6 (bonus) | — | — | bonus |
| Very active day | 6 (bonus, Finish first) | 6 (bonus, Finish first) | — | — | bonus |

## Property and simulation counts

- Properties: 5 tests over 40,000 seeded random learners. Bounds, determinism,
  budget within −2/+4, no bonus after two dismissals, no forbidden text.
- Simulation: 8 learners (fast/slow × strong/weak × regular/irregular) × 30
  days. Every core set is 5–20, each set is at most 12 expected minutes, and
  every full week lands between 25 and 45 answers for a 30-answer target.

## Migration notes

- **M-4** `20261213000300_learning_activity_set_size.sql`: adds
  `set_size smallint null check (set_size between 1 and 40)` and
  `set_reason text null`. Rollback:
  `alter table public.learning_activities drop column set_reason, drop column set_size;`
- **M-5** `20261213000400_learning_activity_completion_guard.sql`: replaces
  `public.guard_learning_activity_write()` in place. `outcome = 'completed'` is
  rejected on an authenticated write when the frozen `set_size` exists, the row
  is not already completed, `set_reason <> 'fatigue_end'`, and the activity has
  fewer than `set_size` distinct linked `graded_answers`. Standard interviews
  (`set_size` null) are unaffected. No data is changed by this migration.
  Rollback: re-apply the M-2 function body from
  `20261213000100_learning_activity_write_guard.sql`; dropping the trigger also
  works but re-opens the whole write surface. Rollback loses no rows.
- Local `npx supabase db reset` applied all migrations end to end. The M-3
  `RAISE NOTICE` reported **0** abandoned duplicate rows on the reset copy; the
  M-5 copy-run changed **0** rows (function replacement only).
- `npm run db:verify` and `npm run docs:db:check` pass. Types regenerated with
  `npx supabase gen types typescript --local`; `docs/DATABASE.md` regenerated
  with `npm run docs:db`.

## Part 2 — server freezing and contract

- `amplify/functions/transcript/turn/set-size.ts`:
  - `buildSetPlanInput` maps the snapshot and plan to §5.3 inputs.
  - `freezeSetSize` reads the activity, returns untouched when frozen, and
    writes through the service role only.
  - `evaluateActivityProgress` counts distinct questions, applies the natural
    end and the fatigue end, and returns `activityProgress`.
  - `endedSetKind` labels the ended set from the frozen row (core/bonus/none).
  - `studyNewIntroduced` counts Study questions with no earlier answer, which
    gates the quick-quiz option.
- The transcript Lambda freezes on the first graded turn, exposes
  `activityProgress` on the turn response, and writes `set_reason =
  'fatigue_end'` when fatigue ends the set.
- `SUPABASE_SERVICE_ROLE_KEY` is now a secret on the transcript Lambda. The
  M-2 trigger rejects any authenticated write to the frozen columns.
- The summary endpoint now returns `setPlan`, `options`, `todayProgress`,
  `comeBack` and `tomorrow` when the activity is Practice or Study.
- `apiClient` parses `activityProgress` and rejects a malformed value; the
  summary parser returns `null` for each absent additive field.
- `useConversation` fires `onSetComplete` once per activity; `App` closes the
  activity as `completed`.

## Part 3 — locale copy and answer links

- `cards.setSizing` added to en-US, es-ES, fr-FR and ar-SA: the one-line set
  size, reason chips, option titles/details, the come-back line, the tomorrow
  teaser, the two closing lines and the start-failure line.
- F-10: `validateAnswerMessageIds` now accepts only the user's own USER
  messages in the same session. An assistant id, a foreign session or a missing
  row is dropped.

### Copy for native review (uncertain)

Listed for es-ES, fr-FR and ar-SA native review:

- `setSizing.chips.struggling` (shorter set to lock in tricky ones)
- `setSizing.chips.fatigue_end` (stopped while it still felt good)
- `setSizing.options.quickQuizDetail` (retrieval of what you just learned)
- `setSizing.closing.fatigue_end` (you did the hard part)
- `setSizing.comeBack` (ready again around a time)

## Part 4 — report timing, recovery and the completion guard

- **F-12 report timing.**
  - `aggregateSession` skips `activity_started` generation when today's report
    already exists, so the once-a-day marker is server-owned across devices.
  - `viewed` and `activity_ended` return the stored report untouched when no
    graded answer is newer than `daily_progress_reports.updated_at`; they
    regenerate only when an answer is newer.
  - New handler tests cover: stored report returned for `activity_ended` with no
    newer answer (no Bedrock call, no upsert), and regeneration when an answer
    is newer.
- **F-08 Daily Brief suppression.** A rendered Session Summary or Welcome back
  dispatches `banner_shown`; the reducer marks the daily Brief `superseded`, the
  coordinator persists that status for the account-local day, and a terminal
  record is never downgraded.
- **M-5 early completion.** The guard rejects an authenticated `completed`
  before the frozen size; a service-role `set_reason = 'fatigue_end'` is the one
  permitted early completion; Standard interviews are unaffected.
- **Fatigue recovery (§5.7(c)).** Three consecutive misses return
  `serveRecovery: true` and mark `set_reason = 'fatigue_end'` with the service
  role. The next committed answer ends the set (`endReason: 'fatigue_end'`)
  whether it was right or wrong. A navigation or clarification turn cannot end
  the set because recovery only completes on a committed answer.
- **Summary derivation.** `endedKind` comes from the frozen activity row, so a
  bonus set is never mislabeled by the next plan; the quick quiz requires a
  Study set that introduced at least three new questions.
- **Snapshot.** `learning_activities` projection and `ActivityRecord` now carry
  `setSize` and `setReason`, parsed against the known reason codes.

## Gates run

| Gate | Result |
|---|---|
| `npm ci` | exit 0 |
| `npx supabase start` / `npx supabase db reset` | applied all migrations through M-5 |
| `npm run db:verify` | pass |
| `npm run docs:db:check` | up to date after `npm run docs:db` |
| `npm run verify:governance` | exit 0 — 230 test mappings |
| `npm run lint` | exit 0 |
| `npm run typecheck:test` | exit 0 |
| `npx vitest run` (full suite, `--no-file-parallelism`) | 172 files passed, 1 skipped; **1546 passed, 2 skipped, 0 failed** |
| `npm run build` | exit 0 (pre-existing `index` chunk > 1500 kB warning only) |
| `tests/integration` serially | 47 passed, 2 skipped |

## Not done (moved to PR-C)

1. Client display of the set plan, reason chips, next-step option frames, the
   stop button and the come-back line (§5.8/§5.9 UI).
2. The card stage/`useCardFit` layout and the S-1…S-8 visual acceptance.
3. The Playwright runs for the new UI. None of PR-C, D or E is started.

## Deviations

- `computeSetPlan` returns a typed plan; the `pool_empty` reference reason is
  expressed as `pool_limit` because `SetReason` is the plan's code list.
- `buildNextOptions` sends codes and numbers only; the prose keys are for the
  client to localise.
- The 15 persona fixtures were bumped from `reco-1.0.0` to `reco-2.0.0`
  because the plan requires the engine version bump.
- The set-size copy landed in PR-B part 3 instead of PR-C so the server and the
  client share one vocabulary; no visual card work is included.
- `activityProgress.serveRecovery` is additive and optional; a client that
  ignores it simply sees `complete: false` until the next answer.
