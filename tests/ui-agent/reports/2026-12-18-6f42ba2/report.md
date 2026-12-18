# UI Agent full E2E run report — Phase 0 baseline

**Run ID:** `2026-12-18T15-57-19-964Z`
**Date:** 2026-12-18
**Branch / SHA:** `dev` @ `6f42ba2`
**Tier:** full (existing `tests/e2e` suite, Chromium, `--workers=1`)
**Environment:** local Supabase `http://127.0.0.1:55321` (`localOnlyVerified: true`), local Vite dev server `http://localhost:3000`, `.env.e2e`
**Started:** 2026-12-18T15:01:01.531Z · **Duration:** 43.9 min
**Command:** `E2E_BASE_URL=http://localhost:3000 npx playwright test --workers=1 --reporter=line --add-reporter=json`

## Verdict: PASS

**85 planned / 85 passed / 0 failed / 0 skipped / 0 flaky** — Playwright JSON stats:
`expected: 85, unexpected: 0, skipped: 0, flaky: 0`. No open findings
(`findings.json` is `[]`).

Raw evidence (git-ignored, local): `tests/ui-agent/results/phase0/playwright-full.json`,
`tests/ui-agent/results/phase0/full-run-phase0.log`.
Machine report: `run-report.json` (schema: `tests/ui-agent/schemas/run-report.schema.json`).

## Results by category

| Area / spec file | Tests | Passed | Failed | Duration |
|---|---:|---:|---:|---:|
| Auth (`auth.spec.ts`) | 2 | 2 | 0 | 0.3m |
| Edge cases (`edge-cases.spec.ts`) | 4 | 4 | 0 | 1.8m |
| Infinite scroll (`infinite-scroll.spec.ts`) | 1 | 1 | 0 | 0.4m |
| Lifecycle & multi-tab (`lifecycle.spec.ts`) | 2 | 2 | 0 | 1.0m |
| Network chaos (`network-chaos.spec.ts`) | 1 | 1 | 0 | 0.4m |
| Performance & memory (`performance.spec.ts`) | 2 | 2 | 0 | 0.5m |
| Safety guard SAFE-01 (`safety.spec.ts`) | 1 | 1 | 0 | 0.1m |
| Settings persistence (`settings-persistence.spec.ts`) | 1 | 1 | 0 | 0.5m |
| Soak / chaos (`soak_chaos.spec.ts`) | 2 | 2 | 0 | 0.2m |
| Text roundtrip (`text-roundtrip.spec.ts`) | 1 | 1 | 0 | 0.4m |
| Transcription flow (`transcription_flow.spec.ts`) | 2 | 2 | 0 | 0.1m |
| Visual regression (`visual-regression.spec.ts`) | 2 | 2 | 0 | 0.4m |
| Voice errors (`voice-errors.spec.ts`) | 2 | 2 | 0 | 0.7m |
| Voice permission denied (`voice-permission-denied.spec.ts`) | 1 | 1 | 0 | 1.1m |
| Voice roundtrip (`voice-roundtrip.spec.ts`) | 1 | 1 | 0 | 0.6m |
| Workspace cards F-19 (`workspace-cards.spec.ts`) | 45 | 45 | 0 | 31.5m |
| Workspace layout screens (`workspace-layout-screens.spec.ts`) | 5 | 5 | 0 | 0.9m |
| Workspace layout E-1/E-2/E-3 (`workspace-layout.spec.ts`) | 10 | 10 | 0 | 2.3m |
| **Total** | **85** | **85** | **0** | **43.9m** |

## Open findings

None. `findings.json` = `[]`.

Defects found and resolved during Phase 0 (full red→green history, root causes,
files changed and commands are in
`docs/receipts/2026-12-16-Phase0-ui-agent-baseline-receipt.md`):

- SAFE-01 negative guard added and passing (`tests/e2e/safety.spec.ts`,
  traceable copy at `tests/ui-agent/specs/smoke/safety.spec.ts`).
- E-P1 inert chat layer fixed (`src/App.tsx` `stageCard` only when a card is
  open) and ordinal `/transcript` mocks replaced with body-classified mocks.
- E-A2 document overflow from `sr-only` radio inputs fixed (`RightPanel.tsx`).
- E3 account-local midnight failure traced to a pre-existing F-19 coordinator
  rollover bug (`checkAccountDate` now reconciles against `state.accountDate`)
  plus a live-ticking Playwright clock; regression unit test added
  (`useCardCoordinator.test.tsx`, red→green).
- Settings persistence and E17 hardened (stateful `user_settings` mock and
  bounded start-surface wait); voice, layout, strict-mode hydration and ORT wasm
  path repairs listed in the receipt.

## Coverage vs `tests/ui-agent/ui-acceptance.json`

Catalogue total: **101 scenarios**.

| Status | Count | Detail |
|---|---:|---|
| `passing` | 1 | SAFE-01 (phase 0, smoke, desktop) — `tests/ui-agent/specs/smoke/safety.spec.ts` |
| `planned` | 100 | Not yet automated under `tests/ui-agent/`; protected by the existing `tests/e2e` suite where implemented |

Planned scenarios by phase/tier: phase 1 = 20 smoke + 1 core; phase 2 = 27
core; phase 3 = 32 core; phase 4 = 10 core + 6 full; phase 5 = 3 full;
phase 6 = 1 full.

Traceability gate:

- `node tests/ui-agent/scripts/check-ui-traceability.mjs` → `UI traceability OK`
  (`scenarios=101 specsFound=2 idsReferenced=4`).
- `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase 0` →
  `UI traceability OK`.

## What was NOT run

- **Hosted Supabase** — never contacted; all requests stayed on the local stack
  (`127.0.0.1:55321/55322`).
- **The 100 planned `ui-acceptance.json` scenarios** (Phases 1–6) — their specs
  and the persona seeder are Phase 1+ work and need owner approval for
  Playwright/Vite/package-script changes.
- **Parallel worker execution** — `npm run test:e2e` without arguments uses
  multiple workers on one shared seeded user, which causes cross-worker state
  deletion; this run used `--workers=1`. Fixing `workers: 1` in config or
  seeding per-persona users is Phase 1 work.
- **Additional browsers/matrices** — no WebKit/Firefox project, no new
  viewport/locale/theme matrix beyond the existing E2E specs, no axe scan, and
  no new visual baselines (existing `visual-regression.spec.ts` snapshots
  passed).
- **Phase 4 a11y/visual approval** — not started; no new dependency (axe) added.

## Gate evidence for this milestone

- `npm run build` — exit 0.
- `npm run verify` — EXIT=0 (governance, db verify, docs check, lint, typecheck,
  coverage, perf, build; 183 test files passed / 1 pre-existing skipped,
  1661 tests passed / 2 pre-existing integration skips).
- `npm run lint`, `npm run typecheck:test` — exit 0.

## Summary

1. Verdict: **PASS** — full local E2E suite is green on `dev` @ `6f42ba2`.
2. Counts: 85 planned, 85 passed, 0 failed, 0 skipped, 0 flaky (43.9m); 1/101 UI-acceptance scenarios passing, 100 planned.
3. Top findings: none open — E3 day-rollover product bug, E-P1 chat-layer bug, E-A2 overflow, SAFE-01 guard and harness defects were fixed red→green.
4. Not run: hosted Supabase, the 100 planned Phase 1–6 UI-agent scenarios, parallel-worker mode, extra browsers/matrix/axe.
5. Next step: Phase 0 closed and committed; Phase 1 needs owner approval for Playwright/Vite/package-script changes before persona seeder and the 21 smoke scenarios.
