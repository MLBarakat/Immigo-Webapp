# PR-E (part 2) — Card tests, E2E harness work, and blockers

**Branch:** `dev`
**Starting `dev` SHA:** `d3e7f82` (PR-E part 1 receipt)
**Commits:** `f53c976` (card unit tests). The E2E changes are **uncommitted**.
**Date:** 2026-12-14
**Status:** Part 2 is partial. E-1 is now complete. E-2 is started but not verified. E-3 is not done. PR-E is **not** complete.

## Done and verified

| Item | State | Evidence |
|---|---|---|
| E-1 tests for `ResumeInterviewCard` | done | `src/components/cards/__tests__/ResumeAndNotStarted.test.tsx`, 9 tests, all pass |
| E-1 tests for `InterviewNotStartedCard` | done | same file; "not measured" and inline error cases included |
| E-1 abandon-all server path | already covered | `tests/integration/learningActivityLifecycle.test.ts:273` (PR-A). It needs the local DB to run; not run in this part |
| E-1 `aggregateSession` reasons (F-12) | already covered | `amplify/functions/aggregateSession/__tests__/handler.test.ts` (skip / return stored / regenerate) |
| E-2 cross-version resume | spec added and **passed** | `E-P4` passed against a local-only server (`E2E_BASE_URL=http://localhost:3001`), 1.1 min |

## E-2 work in the tree, not verified

`tests/e2e/workspace-cards.spec.ts` (uncommitted) adds a `practiceSet` fixture to `setupCards`: a `start_mode practice` plan, `learning_activities` insert/update mocks, turns with `activityProgress`, and an `activitySummary` response with `setPlan`, `options`, `todayProgress` and `comeBack`. New tests: `E-P1` natural end with options, `E-P2` soft-guidance ordering, `E-P3` come-back line.

- `E-P1` did not pass. The set ends and the summary request succeeds, but the Session Summary card does not appear. Root cause not found.
- `E-P2` and `E-P3` were not run.
- Many existing specs were stale after the redesign. I fixed the CTA name (`Start an Interview Simulation`), the `Confirm test` CTA in `E19`, and two ambiguous locators. The full file still has 28 pre-existing failures on the old dev server; I did not fix them.

## Blocker found: E2E ran against the hosted Supabase project

`playwright.config.ts` refuses a non-local Supabase URL, but it checks `process.env` after loading `.env.e2e`. The Vite dev server does not read `.env.e2e`, and `reuseExistingServer` reused a dev server already on port 3000 that was started with `.env`. `.env` points at the hosted project.

Result: the browser logged `VITE_SUPABASE_URL: https://zpbydnnyfpswywghasbu.supabase.co`, and auth calls to the hosted project returned 429. REST calls were mocked by the test harness, and the settings updates hit the 429 limit, but auth traffic did go to the hosted project.

- I ran no E2E after I found this, except against a separate local-only server on port 3001 with the local URL and anon key.
- I did not stop the dev server on port 3000, because it is yours.
- Fix options: (a) make the config reject a reused server whose env is not local, (b) add an `E2E_BASE_URL` requirement so the suite never reuses a server, or (c) load `.env.e2e` as a Vite mode (`.env.e2e` → `vite --mode e2e`). This is a test-infrastructure change, so it needs your approval.

## Gates run in this part

| Command | Result |
|---|---|
| `npx vitest run src/components/cards/__tests__/ResumeAndNotStarted.test.tsx` | exit 0 — 9 tests pass |
| `npx playwright test ... -g "E-P4"` with `E2E_BASE_URL=http://localhost:3001` | exit 0 — 1 passed |
| `npx playwright test ... -g "E-P1"` | exit 1 — summary card not found |

The full gate set for part 1 is in `2026-12-14-PR-E-part1-tests-locales-receipt.md`.

## Not done

- E-2: natural end, bonus, soft-guidance and come-back specs are unverified. Exit-from-each-mode, ended input, Resume after Exit, Welcome back, next-day interruption and account switch specs do not exist.
- E-3: no screenshots.
- E-4: PR-1/2/3 receipts not re-issued.
- E-7: optional extraction not started.

## Follow-up in this part (after your decision)

- `playwright.config.ts`: the web server now starts as `npm run dev -- --mode e2e` so Vite loads `.env.e2e` (local URL), and `reuseExistingServer` is `false` so an old server cannot be reused.
- `tests/e2e/global-setup.ts`: reads the Supabase URL the app really booted with and stops the run when it is not local. This is the check that would have caught the hosted run.
- Verified: `E-P4` passed with `E2E_BASE_URL=http://localhost:3001` against `vite --mode e2e` (48.7 s). The guard did not fire, as expected.
- The guard was not proven against a remote server, because that needs a non-local URL.

## Still open in the tree (uncommitted)

`tests/e2e/workspace-cards.spec.ts`: the `practiceSet` fixture, `E-P1`…`E-P3`, and selector fixes for the redesigned copy. `E-P1` still fails: after the Practice radio is chosen the run does not reach an enabled composer in the local harness. The natural-end, bonus, soft-guidance and come-back specs are not green.

## Risk / rollback

The committed change is tests only. The uncommitted E2E changes are not part of any green gate; revert them or finish them before the PR-E receipt claims E-2.
