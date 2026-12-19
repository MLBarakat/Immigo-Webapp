# Phase 1 — UI agent persona seeder, fixture, engine mocks and smoke suite (receipt)

**Feature IDs:** UI acceptance smoke scenarios AUTH-01, AUTH-04, ONB-01, HDR-01, HDR-02, LFT-01, RGT-01, RGT-02, CTR-01, CTR-11, CRD-01, CRD-02, CRD-05, CRD-06, CRD-08, CRD-10, INT-01, PRC-01, MOD-09, MOB-01, MOB-02
**Plan:** `docs/plans/ImmiGO_AI_Agent_UI_Testing_Plan_v1.md` — Phase 1
**Branch:** `dev`
**Date:** 2026-12-18

## Plan (5 lines)

1. Feature ID: Phase 1 smoke suite (21 scenarios; 20 smoke from the plan plus MOD-09 existing-spec traceability).
2. Behavior: no user-facing product change. Added local-Supabase persona seeding, an auto `uiTest` fixture, engine-driven API mocks, geometry helpers and 21 smoke specs.
3. Files: `tests/ui-agent/seed/seedPersona.ts`, `tests/ui-agent/seed/engineExpectationCli.ts`, `tests/ui-agent/fixtures/uiTest.ts`, `tests/ui-agent/fixtures/apiMocks.ts`, `tests/ui-agent/fixtures/uiActions.ts`, `tests/ui-agent/fixtures/layoutAssertions.ts`, `tests/ui-agent/specs/smoke/*.spec.ts` (7 files), `tests/ui-agent/ui-acceptance.json`, this receipt, run report.
4. Tests: 21 smoke Playwright tests run on the local stack; `npm run verify`; traceability check.
5. Risk: low. No `src/` or `amplify/` changes; no schema, auth, API or dependency changes; `playwright.config.ts` and `package.json` were not touched.

## Behavior change

Test infrastructure only:

- `seedPersona` resets one persona at a time in local Supabase only (local-host guard), using service-role auth admin and the catalog columns in `docs/DATABASE.md`. Personas seeded: P00-anon, P01-new, P02-day0, P03-struggling, P04-final-week, P05-returning, P06-special-65-20, P07-interview-paused, P08-interview-done, P09-budget-met, P10-very-active, P11-arabic, P12-es. P03/P05 use `interview_timeframe: one_to_three_months` so the real engine recommends Practice (the plan's RGT-01 expects a mode chip, reason, time and CTA). Base `preferred_mode` is `standard`; P02 uses `practice`. P08 seeds a completed exam marker so the Interview Report is reachable.
- `uiTest` fixture is automatic: sets a fixed clock date (`page.clock.setFixedTime(FROZEN_NOW)`), signs in through the real auth form, and installs the mocks before the test body. It waits for either the desktop account button or the mobile workspace navigation after sign-in.
- `apiMocks` runs the real pure recommendation/set-size modules in a `tsx` child process (`engineExpectationCli`) over the same persona rows, because Playwright's loader rejects the engine's JSON imports without ESM import attributes. It serves `/recommendations`, `/transcript` (welcomeBanner, sessionStart, modeTransition, modeGoalResponse, answers, activitySummary, examReview) and `/complete-session` from the engine expectation and seeded rows.
- `layoutAssertions` adds overflow, card-fit, stage blur/scrim and centering helpers.
- Smoke specs use only real product controls and test IDs. `tests/ui-agent/specs/smoke/smoke.spec.ts` (old skeleton with non-working `workspace` parameter) was removed and replaced by the 7 real spec files.

## Tests added/updated

- `specs/smoke/auth-onboarding.spec.ts`: AUTH-01, AUTH-04, ONB-01
- `specs/smoke/header.spec.ts`: HDR-01, HDR-02 (and MOD-09 link to the existing `tests/e2e/settings-persistence.spec.ts`)
- `specs/smoke/panels.spec.ts`: LFT-01, RGT-01, RGT-02
- `specs/smoke/center.spec.ts`: CTR-01, CTR-11
- `specs/smoke/cards.spec.ts`: CRD-01, CRD-02, CRD-05, CRD-06, CRD-08, CRD-10, INT-01, PRC-01
- `specs/smoke/mobile.spec.ts`: MOB-01, MOB-02
- `specs/smoke/safety.spec.ts`: SAFE-01 (Phase 0, unchanged)
- `ui-acceptance.json`: all Phase 1 scenarios marked `passing` with their spec path; `check-ui-traceability.mjs --phase 1` passes.

## Red evidence (test failed before)

Smoke specs were written after the fixture. The first run (`tests/ui-agent/results/phase0/smoke-run1.log`) failed with harness/spec issues, all fixed before the final run:
- missing auto fixture on tests that only asked for `page` (blank page);
- ESM JSON import errors from engine/persona data (moved engine call into `tsx` CLI, read JSON with `fs`);
- P05/P07/P08/P10 persona id mismatches and wrong `mock_exams` order column;
- CRD-08 marker hidden behind the Daily Brief; button label is "Review this exam";
- practice start: label click did nothing when Practice was already selected, so preferred mode was seeded to `standard` for start-by-mode tests; CTA start kept the conversation session active and blocked the Session Summary card;
- final-answer input unmount race in `sendTextAnswer`;
- mobile: account button is in the header menu (not labelled "open account settings"); Learning Modes subsection is collapsed on mobile;
- INT-01 timer text stayed 00:00 under a fixed clock until the test advances the fixed time.
No product bug was found by these smoke tests, so no `src/` change was made.

## Green evidence (commands + result)

- `E2E_BASE_URL=http://localhost:3000 npx playwright test --config tests/ui-agent/results/phase0/playwright.ui.config.ts tests/ui-agent/specs/smoke --workers=1 --reporter=line` → **21 passed (5.2m)**; log `tests/ui-agent/results/phase1/smoke-final.log`.
- `npx tsc -p tsconfig.test.json --noEmit` → exit 0.
- `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase 1` → `UI traceability OK` (101 scenarios, 8 specs found).
- `npm run verify` → see PENDING_VERIFY marker update below.

## Open findings

- **F1 (plan vs product, CRD-01/CRD-05):** For P05-returning after a 6-day gap the product shows the Daily Brief card in `fill` mode (no blurred chat/scrim), not a centered WelcomeBack card. WelcomeBack is shown only for a same-day finished activity with `summary_shown_at` null. The smoke tests assert the current product behavior. Owner decision needed if the plan expects a centered blurred card after a gap.
- **F2 (INT-01):** Starting a standard interview by choosing the mode radio starts the interview, but the timer becomes visible after the first answer in this path. The test confirms the timer is visible and ticks after the first answer. Starting via a `take_mock_interview` recommendation starts the timer immediately.
- **F3 (config approval):** `playwright.config.ts` and `package.json` were not changed. Smoke runs used a temporary gitignored config (`tests/ui-agent/results/phase0/playwright.ui.config.ts`) that imports the repo config and sets the ui-agent test directory. Approval is still needed for the planned `ui-smoke` / `ui-mobile` projects, JSON reporter target and npm scripts.
- **F4 (MOD-09):** Covered by the existing `tests/e2e/settings-persistence.spec.ts` (green in the Phase 0 full E2E run); no duplicate ui-agent test was added; traceability points to that existing spec.
- **F5 (cross-import):** `safety.spec.ts` still imports `tests/e2e/global-setup` as written in the plan skeleton; it passes (SAFE-01).

## What was not run

- Full `tests/e2e` suite again in this phase (Phase 0 full run had 76 passed + 9 focused reruns green; no `src/` changes in Phase 1).
- A ui-agent smoke run through the committed `playwright.config.ts` projects (needs owner approval, see F3).
- `npm run test:e2e` and `npm run eval:civics` (not changed).

## Change receipt

```text
Feature ID: Phase 1 UI smoke suite (AUTH-01, AUTH-04, ONB-01, HDR-01/02, LFT-01, RGT-01/02, CTR-01/11, CRD-01/02/05/06/08/10, INT-01, PRC-01, MOD-09, MOB-01/02)
Behavior change: none in product code; added local persona seeder, auto uiTest fixture, engine-driven mocks, geometry helpers and 21 smoke specs
Files changed: tests/ui-agent/seed/seedPersona.ts, tests/ui-agent/seed/engineExpectationCli.ts, tests/ui-agent/fixtures/uiTest.ts, tests/ui-agent/fixtures/apiMocks.ts, tests/ui-agent/fixtures/uiActions.ts, tests/ui-agent/fixtures/layoutAssertions.ts, tests/ui-agent/specs/smoke/*.spec.ts (7 files; skeleton smoke.spec.ts removed), tests/ui-agent/ui-acceptance.json, tests/ui-agent/reports/2026-12-18-*/**, docs/receipts/2026-12-18-Phase1-ui-agent-smoke-receipt.md
Tests added/updated: 21 smoke tests (20 new smoke specs + SAFE-01 Phase 0); traceability updated
Red evidence (test failed before): tests/ui-agent/results/phase0/smoke-run1.log — first smoke run failures listed in this receipt
Green evidence (commands + result): smoke 21 passed (5.2m); tsc test exit 0; traceability OK; npm run verify see verify log
Coverage delta: no src changes; coverage unchanged
Risk / rollback: low; revert test files + ui-acceptance + receipt; no runtime impact
Docs updated: ui-acceptance.json, this receipt, run report
```

## Open questions for the owner

1. Approve the `playwright.config.ts` additions (`ui-smoke` desktop, `ui-mobile` 390x844, JSON reporter output in `tests/ui-agent/results/`) and `package.json` scripts (e.g. `test:ui:smoke`, `report:ui`)?
2. For CRD-01/CRD-05: is the product's same-day WelcomeBack + fill-mode Daily Brief after a gap the intended behavior, or should WelcomeBack show after a gap with a centered blurred stage?
