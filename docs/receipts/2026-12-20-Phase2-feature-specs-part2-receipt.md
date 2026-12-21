Feature ID: Phase 2 feature specs (LFT-02/03/04/08, RGT-03/05/08/10, CTR-03, CRD-03/07/11/13, INT-02/03/05, PRC-02/03/06, MOD-01, MOB-04)
Behavior change: No production behavior change in this commit (test coverage only). Authored UI feature specs for all remaining 20 Phase 2 scenarios under `tests/ui-agent/specs/features/<category>/`, extended the engine-driven mock controller so interview lifecycle (`mock_exams` start/abandon/complete rows, resumed `current_index`, live scorecard) is data-backed, and hardened `startPracticeMode`/`startStandardInterview` to wait for the mode radio to be enabled before clicking.
Files changed:
- tests/ui-agent/specs/features/left/left.spec.ts — LFT-02 (P10 calendar/streak + P01 empty), LFT-03 (P03 mastery totals/due/weakest/degraded/empty), LFT-04 (P04 coverage toggle mouse+keyboard), LFT-08 (P02 no saved-focus copy)
- tests/ui-agent/specs/features/right/right.spec.ts — RGT-03 secondary + dismiss target, RGT-05 learning modes start activity + question bank persists, RGT-08 weekly goal why/how/today, RGT-10 theme/font/language persist
- tests/ui-agent/specs/features/center/center.spec.ts — CTR-03 fake mic stream starts/stops voice session
- tests/ui-agent/specs/features/cards/crd.spec.ts — CRD-03 extended, CRD-07 InterviewNotStarted starts exam row, CRD-11 bonus summary, CRD-13 equal-width ≥44px action grid on mobile
- tests/ui-agent/specs/features/interview/interview.spec.ts — INT-02 complete all questions + report + `mock_exams` row, INT-03 exit/resume index, INT-05 cross-version 2008→2020 resume
- tests/ui-agent/specs/features/practice/practice.spec.ts — PRC-02 study natural end next steps, PRC-03 bonus set own size, PRC-06 exit from practice/study/interview
- tests/ui-agent/specs/features/settings/settings.spec.ts — MOD-01 theme/language/font/audio devices persist + reopen saved
- tests/ui-agent/specs/features/mobile/mobile.spec.ts — MOB-04 card stage 360x640 fits, actions reachable
- tests/ui-agent/fixtures/apiMocks.ts — interview lifecycle DB rows, resumed `startIndex`, live exam review scorecard, activity reset on mode start
- tests/ui-agent/fixtures/uiActions.ts — wait for mode radio enabled in `startPracticeMode`/`startStandardInterview`
- tests/ui-agent/ui-acceptance.json — all 21 scenarios above set `status: automated` with spec paths
Tests added/updated:
- 21 Phase 2 scenarios now have automated specs (23 test cases incl. LFT-02 two personas)
Red evidence: MOD-01 failed on first run against the local stack (`html lang` switched to `es-ES`, DB `user_settings.language` stayed `en-US`); root-caused to a settings write race and fixed separately in ef098d0 (unit regression + receipt `2026-12-20-Phase2-MOD01-settings-write-queue-receipt.md`).
Green evidence (temp config `tests/ui-agent/results/phase2/playwright.ui.config.ts`, `E2E_BASE_URL=http://localhost:3000`, `--workers=1`):
- left.spec.ts → 5 passed (1.5m)
- right.spec.ts + center.spec.ts → 7 passed (2.7m)
- crd.spec.ts → 4 passed (1.8m)
- practice.spec.ts → 3 passed (1.4m)
- interview.spec.ts → 3 passed (1.3m)
- mobile.spec.ts + settings.spec.ts → MOB-04 passed; MOD-01 failed then passed after ef098d0; `--grep "MOD-01|RGT-10" --repeat-each=2` → 4 passed (1.6m)
- `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase 2` → UI traceability OK (101 scenarios, 18 spec files, 50 IDs referenced)
Coverage delta: +21 automated scenarios (all Phase ≤2 scenarios now automated; no `planned` left in phases 0–2).
Risk / rollback: Low — specs and fixtures only; rollback = revert this commit.
Docs updated: `tests/ui-agent/ui-acceptance.json` (status automated + spec paths). Status flips to `passing` after the full Phase 2 run.
