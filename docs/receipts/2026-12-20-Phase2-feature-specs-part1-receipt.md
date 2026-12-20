# Phase 2 — First six feature specs and engine mock support (receipt)

**Feature IDs:** AUTH-02, ONB-02, ONB-03, HDR-05, CTR-02, CTR-12
**Plan:** `docs/plans/ImmiGO_AI_Agent_UI_Testing_Plan_v1.md` — Phase 2
**Branch:** `dev`
**Date:** 2026-12-20

## Plan (5 lines)

1. Feature ID: Phase 2 feature scenarios AUTH-02, ONB-02, ONB-03, HDR-05, CTR-02, CTR-12.
2. Behavior: no product change; author specs over real seeded rows and the real engine, extend the mock controller for study set size, interview completion, focus gate, degraded plan, transcript delay and bonus summary options.
3. Files: `tests/ui-agent/fixtures/apiMocks.ts`, `tests/ui-agent/seed/{engineExpectationCli.ts,seedPersona.ts}`, `tests/ui-agent/specs/features/{auth,onboarding,header,center}/*`, `tests/ui-agent/ui-acceptance.json`.
4. Tests: six feature specs via the temporary Phase 2 config; traceability after the remaining phase scenarios are automated.
5. Risk: low. Test-only changes; no schema, auth, API contract, config, package or dependency change.

## Behavior change

- `engineExpectationCli.ts` also computes the real study set plan; `apiMocks.ts` serves mode-aware practice/study set sizes, focus-enable gating (`modeGoalPending`), bonus summary options, interview completion counters and the `transcriptDelayMs` / `forceDegraded` controls.
- `seedPersona.ts` adds `buildReportFacts` so seeded daily reports carry real facts for the Progress panel.
- Six feature specs:
  - `specs/features/auth/auth.spec.ts` — AUTH-02
  - `specs/features/onboarding/onboarding.spec.ts` — ONB-02, ONB-03
  - `specs/features/header/header.spec.ts` — HDR-05
  - `specs/features/center/center.spec.ts` — CTR-02, CTR-12
- HDR-05 was initially red because switching modes resolves asynchronously: the placeholder updates before the new activity is active, so a quick second mode switch skipped the exit dialog. The spec now waits for `activity-exit-button` after each switch; assertions are unchanged.
- `ui-acceptance.json` marks these six scenarios `automated` with their spec paths.

## Tests added/updated

Six Playwright specs listed above. No unit tests changed.

## Red evidence (test failed before)

- HDR-05 failed on the pre-fix run: second mode switch bypassed `activity-exit-dialog` because the new activity had not started yet (`tests/ui-agent/results/phase2/` header logs from the earlier run). Fixed by synchronising on `activity-exit-button`; no assertion loosened.

## Green evidence (commands + result)

- `E2E_BASE_URL=http://localhost:3000 npx playwright test --config tests/ui-agent/results/phase2/playwright.ui.config.ts tests/ui-agent/specs/features --workers=1` → **6 passed (2.3m), EXIT=0** (`tests/ui-agent/results/phase2/features-six-recheck.log`).

## Coverage delta

No production code changed; coverage unchanged.

## Risk / rollback

Low. Revert this commit; test-only changes under `tests/ui-agent/` plus this receipt.

## Docs updated

- This receipt.
- `tests/ui-agent/ui-acceptance.json`.

## What was not run

- Full Phase 2 tier, workflows, traceability `--phase 2`, flake runs and `npm run verify` — pending remaining Phase 2 scenarios.

## Change receipt

```text
Feature ID: AUTH-02, ONB-02, ONB-03, HDR-05, CTR-02, CTR-12
Behavior change: none in product; mock support for study/interview/bonus/degraded/focus gate; six feature specs
Files changed: tests/ui-agent/fixtures/apiMocks.ts, tests/ui-agent/seed/{engineExpectationCli.ts,seedPersona.ts}, tests/ui-agent/specs/features/{auth,onboarding,header,center}/*.spec.ts, tests/ui-agent/ui-acceptance.json, docs/receipts/2026-12-20-Phase2-feature-specs-part1-receipt.md
Tests added/updated: 6 Playwright feature tests
Red evidence (test failed before): HDR-05 race on asynchronous mode switch (dialog bypassed)
Green evidence (commands + result): feature specs 6 passed, EXIT=0
Coverage delta: none
Risk / rollback: low; revert this commit
Docs updated: this receipt, ui-acceptance.json
```
