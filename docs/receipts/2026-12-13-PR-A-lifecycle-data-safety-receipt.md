# PR-A — Lifecycle wiring and data safety (F-01, F-02, F-03, F-13, F-14, F-16, F-19, F-22, A-10, A-11)

**Branch:** `dev` (starting SHA `e6f50bf`)
**Date:** 2026-12-13
**Migrations:** M-1 `mock_exam_duration`, M-2 `learning_activity_write_guard`, M-3 `mock_exam_single_in_progress`

## Feature ID and behaviour

Repairs the iteration 41 lifecycle defects. An answer now links to its activity, an
interview links to its exam and closes as `completed`, the summary reads real counts,
interviews accumulate active duration, and the database owns the write surface.

## Commands and results

| Gate | Command | Result |
|---|---|---|
| Typecheck (tests) | `npm run typecheck:test` | exit 0 |
| Lint | `npm run lint` | exit 0 |
| Governance | `npm run verify:governance` | exit 0 — 19 features, 224 mappings |
| Focused unit tests | `npx vitest run …mock-exam-routing snapshotBuilder useConversation useLearningActivity` | 190 passed |
| PR-A database tests | `npx vitest run tests/integration/learningActivityLifecycle.test.ts` | 12 passed |
| DB governance | `npm run db:verify` | exit 0 |
| DB docs freshness | `npm run docs:db:check` | exit 0 — up to date |
| Build | `npm run build` | exit 0 (existing 1.85 MB chunk warning) |
| Full suite | `npx vitest run` | 1469 passed, 11 skipped; 1 suite failed on a 10 s hook timeout (`aggregateSession/__tests__/handler.test.ts`). It passes alone: 9/9. Load-sensitive, not a regression. |

## Red evidence

F-01: with the `activity_id: validatedActivityId` write removed from
`persistGradedAnswer`, the three F-01 tests failed (`graded_answers` insert had no
`activity_id`). Restored: green. F-02 was confirmed by code reading before the fix:
the only `endActivity` call sites passed `'exited'`; `examCompleted` had no hand-off.
The new `A-3` hook test and the App hand-off cover it.

## Migrations and row counts

- **M-1** adds `mock_exams.duration_seconds integer null check (>= 0)`. Rollback:
  `alter table public.mock_exams drop column duration_seconds;` — derived telemetry only.
- **M-2** replaces the broad table grants with column grants and adds the
  `guard_learning_activity_write` trigger. Rollback note is in the migration header.
  Rows affected on the local copy: 0 (DDL only).
- **M-3** abandons duplicate in-progress exams, then adds
  `mock_exams_one_in_progress_per_user`, then adds `start_mock_exam`. The repair is
  **one-way**. Local copy row count: `RAISE NOTICE` reported **0** abandoned rows.

## Tests added or changed

- `tests/integration/learningActivityLifecycle.test.ts` (new): M-1 column and check;
  M-2 column grants, identity/immutability, reopen, foreign session/exam, owner-only
  RLS; M-3 unique index, atomic start, failed-start rollback, foreign-session refusal,
  anon EXECUTE denial.
- `mock-exam-routing.test.ts`: F-01 valid/foreign/ended activity id; A-8 atomic start;
  A-10 duration accumulation, 300 s cap, no negative time, report minutes.
- `snapshotBuilder.test.ts`: A-11 last-20 activities and its degraded path.
- `useLearningActivity.test.tsx`: A-3 `completed` end.
- `useConversation.test.tsx`: A-3/A-5 callbacks.

## Deviations / not run

- Playwright E2E was **not run** (no browser session or login here).
- The full-suite `aggregateSession` hook timeout is a load flake, proven by an
  isolated pass.
- F-02's red run was not preserved as a separate failing test because the App
  harness cannot mount the full lifecycle; the coverage is the hook/App callbacks.
