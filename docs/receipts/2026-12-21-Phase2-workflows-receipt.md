Feature ID: Phase 2 workflows (WF-01, WF-02, WF-03, WF-04, WF-05, WF-06, WF-07, WF-11)

Behavior change: No production behavior change in this commit (tests and fixtures only). Adds the eight Phase 2 business workflow specs, extends the engine-driven mock controller/fixtures for workflow journeys, and aligns the existing INT-02/INT-05 interview feature specs with owner commit `e5e633b` (Interview Report is no longer auto-opened; the learner opens it from the "Review this exam" link on the last feedback bubble).

Files changed:
- tests/ui-agent/specs/workflows/wf-01-first-time-learner.spec.ts — WF-01 onboarding → first practice → summary (P01-new)
- tests/ui-agent/specs/workflows/wf-02-daily-routine-bonus.spec.ts — WF-02 daily brief → practice → summary → bonus → DB completed (P09-budget-met)
- tests/ui-agent/specs/workflows/wf-03-struggling-remediation.spec.ts — WF-03 mastery → study → practice → analytics (P03-struggling)
- tests/ui-agent/specs/workflows/wf-04-full-mock-interview.spec.ts — WF-04 start → timer tick → all answers → review link → report → DB completed (P02-day0)
- tests/ui-agent/specs/workflows/wf-05-interrupted-interview.spec.ts — WF-05 resume → exit → reload resume card → finish → review link → report (P07-interview-paused)
- tests/ui-agent/specs/workflows/wf-06-returning-gap.spec.ts — WF-06 gap return brief → recommended CTA → practice → summary (P05-returning)
- tests/ui-agent/specs/workflows/wf-07-weekly-goal.spec.ts — WF-07 weekly goal education → change target persisted → sized practice set → summary (P04-final-week)
- tests/ui-agent/specs/workflows/wf-11-mobile-learner.spec.ts — WF-11 390x844 bottom nav → CTA to centre → practice → summary + no horizontal overflow (P03-struggling)
- tests/ui-agent/fixtures/apiMocks.ts — mock controller reads live engine expectations on every route; `refreshExpectation()` recomputes plans/set sizes; live `loadInProgressExam` with `question_ids` for resume totals and `current_index`; non-standard `sessionStart` focus-gate `modeGoalPending` backed by `user_settings.learning_goal`/closure state; `modeGoalResponse` marks focus stored; live exam start/resume/complete DB lifecycle
- tests/ui-agent/fixtures/uiActions.ts — added `dismissDailyBrief(page)` and `completeCurrentSet(page, size, prefix)`
- tests/ui-agent/specs/features/interview/interview.spec.ts — assert report does not auto-open, click "Review this exam" link to open the report (matches owner commit `e5e633b`)

Tests added/updated:
- 8 new workflow specs (WF-01, WF-02, WF-03, WF-04, WF-05, WF-06, WF-07, WF-11)
- INT-02/INT-05 feature spec flow updated to the owner-approved review-link behavior; no assertion loosened

Red evidence (triage of earlier runs, logs under `tests/ui-agent/results/phase2/`):
- `workflows-batch1.log`: WF-01 failed at composer input (WF-01 app bug, fixed in `e5e633b`); WF-06/WF-11 failed because the Session Summary card did not appear after a text-only set (fixed in `3f9b90b`); WF-07 failed because the Learning Goals section only renders outside Standard mode (fixed by starting Practice before opening the section).
- `workflows-batch2.log`: WF-04/WF-05 failed waiting for an auto-opened `interview-report-card` after owner commit `e5e633b` (fixed by clicking the review link, matching the new owner behavior); WF-03 failed before opening the Question Mastery subsection (`mastery-weakest-marker` count 0).
- `wf03-first.log`: WF-03 failed because `panel-section-right.learningGoals` is not rendered in Standard mode (fixed by moving the RGT-07 assertion after starting Study mode).

Green evidence (temp git-ignored config `tests/ui-agent/results/phase2/playwright.ui.config.ts`, `E2E_BASE_URL=http://localhost:3000`, `--workers=1`, local Supabase `127.0.0.1:55321` only):
- `tests/ui-agent/results/phase2/workflows-all.log` — `tests/ui-agent/specs/workflows` → 8 passed (3.8m)
- `tests/ui-agent/results/phase2/features-interview-retest.log` — `features/interview/interview.spec.ts` → 3 passed (1.4m)
- `tests/ui-agent/results/phase2/wf04-05-retest.log` — WF-04 + WF-05 → 2 passed (1.7m)
- `tests/ui-agent/results/phase2/wf03-retest.log` — WF-03 → 1 passed (1.0m)
- `npx tsc --noEmit` → clean
- `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase 2` → `UI traceability OK` (101 scenarios, 26 specs, 53 IDs referenced)

Coverage delta: +8 workflow specs; existing feature specs unchanged in assertion strength.
Risk / rollback: Low — test/fixture changes only except the already-recorded product fixes (`e5e633b`, `3f9b90b`). Rollback = revert this commit.
Docs updated: receipts for the two workflow product findings (`2026-12-21-Phase2-WF01-onboarding-first-activity-receipt.md`, `2026-12-21-Phase2-text-only-set-summary-receipt.md`); registry statuses and run report follow in the Phase 2 completion commit.
