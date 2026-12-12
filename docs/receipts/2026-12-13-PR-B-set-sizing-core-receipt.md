# PR-B (part 1) — Adaptive set sizing core, M-4 and engine `reco-2.0.0`

**Branch:** `dev` (started after PR-A `9ee9f6c`)
**Date:** 2026-12-13
**Status:** the pure engine, constants, M-4, the required test suites, the
server freezing path, `activityProgress`, and the summary options/come-back
fields are done. Report timing, the four-locale copy, the client cards and the
Playwright runs are **not** done.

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
| Client cannot write `set_size` / `set_reason`; service role can | done, DB test |
| Regenerated types and `docs/DATABASE.md` | done |
| Feature registry mappings | done |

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
- Local `npx supabase db reset` applied all migrations. The M-3 `RAISE NOTICE`
  reported **0** abandoned duplicate rows on the reset copy.
- `npm run db:verify` and `npm run docs:db:check` pass. Types regenerated with
  `npx supabase gen types typescript --local`.

## Gates run

| Gate | Result |
|---|---|
| `npm run typecheck:test` | exit 0 |
| `npm run lint` | exit 0 |
| `npm run verify:governance` | exit 0 — 228 test mappings |
| `npm run db:verify` | pass |
| `npm run docs:db:check` | up to date |
| `npx vitest run` (set-size files) | 39 passed |
| `npx vitest run` (recommendation-related files) | 157 passed |
| `npm run build` | exit 0 (existing chunk warning) |

## Part 2 — server freezing and contract

- `amplify/functions/transcript/turn/set-size.ts`:
  - `buildSetPlanInput` maps the snapshot and plan to §5.3 inputs.
  - `freezeSetSize` reads the activity, returns untouched when frozen, and
    writes through the service role only.
  - `evaluateActivityProgress` counts distinct questions, applies the natural
    end and the fatigue end, and returns `activityProgress`.
- The transcript Lambda freezes on the first graded turn, exposes
  `activityProgress` on the turn response, and writes `set_reason =
  'fatigue_end'` when fatigue ends the set.
- `SUPABASE_SERVICE_ROLE_KEY` is now a secret on the transcript Lambda. The
  M-2 trigger rejects any authenticated write to the frozen columns.
- The summary endpoint now returns `setPlan`, `options`, `todayProgress`,
  `comeBack` and `tomorrow` when the activity is Practice or Study.
- `apiClient` parses `activityProgress` and rejects a malformed value.
- `useConversation` fires `onSetComplete` once per activity; `App` closes the
  activity as `completed`.

### Part 2 gates

| Gate | Result |
|---|---|
| `npm run typecheck:test` | exit 0 |
| `npm run lint` | exit 0 |
| `npm run verify:governance` | exit 0 — 229 mappings |
| `npx vitest run` (set-size, transcript, DB, apiClient) | 144 + 26 passed |
| `npm run build` | exit 0 |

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

### Part 3 gates

| Gate | Result |
|---|---|
| `npm run typecheck:test` | exit 0 |
| `npm run lint` | exit 0 |
| `npm run verify:governance` | exit 0 — 229 mappings |
| `npx vitest run` (transcript + i18n) | 100 passed |
| `npm run build` | exit 0 |

## Not done (PR-B remainder)

1. The early-`completed` rejection on a separate end endpoint; the client end
   call is not server-verified yet.
2. Fatigue recovery question: three misses end the set immediately instead of
   serving one recovery question first.
3. The report-timing changes (F-04, F-08, F-12). F-10 is done.
4. Client display of the set plan, chips, bonus/soft-guidance flows and the
   come-back line.
5. The four-locale strings for the new copy.
6. The card/UI work and the Playwright runs. None of PR-C, D or E is started.

## Deviations

- `computeSetPlan` returns a typed plan; the `pool_empty` reference reason is
  expressed as `pool_limit` because `SetReason` is the plan's code list.
- `buildNextOptions` sends codes and numbers only; the prose keys are for the
  client to localise.
- The 15 persona fixtures were bumped from `reco-1.0.0` to `reco-2.0.0`
  because the plan requires the engine version bump.
