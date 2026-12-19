# UI Agent smoke run report — Phase 1

**Run ID:** `2026-12-19T10-42-55-301Z`
**Date:** 2026-12-19
**Branch / SHA:** `dev` @ `73d6167`
**Tier:** smoke (21 scenarios, Chromium desktop, `--workers=1`)
**Environment:** local Supabase `http://127.0.0.1:55321` (`localOnlyVerified: true`), local Vite dev server `http://localhost:3000` (`--mode e2e`), `.env.e2e`
**Started:** 2026-12-19T10:42:55.301Z · **Duration:** 5.0 min
**Command:** `E2E_BASE_URL=http://localhost:3000 npx playwright test --config tests/ui-agent/results/phase0/playwright.ui.config.ts tests/ui-agent/specs/smoke --workers=1`

## Verdict: PASS

**21 planned / 21 passed / 0 failed / 0 skipped / 0 flaky** — Playwright JSON stats:
`expected: 21, unexpected: 0, skipped: 0, flaky: 0`. No open findings
(`findings.json` is `[]`).

Raw evidence (git-ignored, local): `tests/ui-agent/results/phase1/playwright-smoke.json`,
`tests/ui-agent/results/phase1/smoke-final-json.log`.
Machine report: `run-report.json` (schema: `tests/ui-agent/schemas/run-report.schema.json`).

## Results by spec file

| Spec file | Tests | Passed | Failed | Scenarios |
|---|---:|---:|---:|---|
| `specs/smoke/auth-onboarding.spec.ts` | 3 | 3 | 0 | AUTH-01, AUTH-04, ONB-01 |
| `specs/smoke/header.spec.ts` | 2 | 2 | 0 | HDR-01, HDR-02 |
| `specs/smoke/panels.spec.ts` | 3 | 3 | 0 | LFT-01, RGT-01, RGT-02 |
| `specs/smoke/center.spec.ts` | 2 | 2 | 0 | CTR-01, CTR-11 |
| `specs/smoke/cards.spec.ts` | 8 | 8 | 0 | CRD-01, CRD-02, CRD-05, CRD-06, CRD-08, CRD-10, INT-01, PRC-01 |
| `specs/smoke/mobile.spec.ts` | 2 | 2 | 0 | MOB-01, MOB-02 |
| `specs/smoke/safety.spec.ts` | 1 | 1 | 0 | SAFE-01 |
| **Total** | **21** | **21** | **0** | |

MOD-09 is traced to the existing `tests/e2e/settings-persistence.spec.ts`
(green in the Phase 0 full E2E run).

## Open findings

None from the final run. Findings from earlier attempts that were triaged and fixed:

- **Test-defect (fixed):** `sendTextAnswer` let the next answer race the previous
  turn; the fifth answer raced the Session Summary transition. It now waits for
  that turn's `/transcript` response before returning. Covered by PRC-01, CRD-10,
  CTR-01 (focused rerun 4 passed).
- **Test-defect (fixed):** ONB-01 checked for the next step's button before the
  step rendered, then clicked a disabled Continue. It now waits for the
  skip/start control and each step transition. No assertion was loosened.
- **Flake (recorded):** HDR-01 failed once in the earlier JSON run with a 20s
  focus-trap wait, then passed focused (`2 passed`) and in the final run.
- **Plan-vs-product (open question for the owner):** For P05-returning after a
  6-day gap the product shows the Daily Brief card in `fill` mode, not a
  centered WelcomeBack card. CRD-01/CRD-05 assert the current product behavior.
- **INT-01 (documented behavior):** A standard interview started by choosing
  the mode radio shows the timer after the first answer; starting from a
  `take_mock_interview` recommendation shows it immediately.
- **Config approval still needed:** `playwright.config.ts` and `package.json`
  were not changed. Smoke runs used the temporary git-ignored config
  `tests/ui-agent/results/phase0/playwright.ui.config.ts`; no `ui-mobile`
  project exists yet (mobile scenarios set their viewport in the spec).

## Coverage vs `tests/ui-agent/ui-acceptance.json`

| Status | Count | Detail |
|---|---:|---|
| `passing` | 22 | SAFE-01 (phase 0) + 21 phase 1 scenarios |
| `planned` | 79 | Phases 2–6 |

Traceability: `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase 1`
→ `UI traceability OK` (`scenarios=101 specsFound=7 idsReferenced=23`).

## Gate evidence for this milestone

- `npm run verify` — **EXIT=0** (`tests/ui-agent/results/phase1/verify-final-run3.log`):
  governance, `db:verify`, `docs:db:check`, lint, typecheck, unit/integration
  coverage (183 test files passed / 1 pre-existing skipped; 1666 tests passed /
  2 pre-existing integration skips), `test:perf` (1 passed), build (37.24s).
  Coverage totals: 77.11% statements, 75.63% branches, 74.94% functions,
  77.11% lines.
- Earlier verify attempts failed on unrelated hook timeouts under parallel load
  (`aggregateSession` handler, then `useWhisper`); each affected test file
  passes in isolation. The final run was clean.
- Product fix red/green evidence: red run with the old sources failed 8 unit
  tests across the 5 changed test files (`tests/ui-agent/results/phase1/src-fixes-red.log`);
  with the fixes 49/49 pass.
- `npx tsc -p tsconfig.test.json --noEmit` — exit 0; `npm run lint` — exit 0.

## What was NOT run

- **Hosted Supabase** — never contacted; all traffic stayed on the local stack.
- **`ui-mobile` / `ui-smoke` Playwright projects** — need owner approval for
  `playwright.config.ts` and `package.json`; mobile viewports are set inside
  the specs instead.
- **Phase 2–6 scenarios** — not started in this milestone.
- **Full `tests/e2e` suite** again — no `src/` behavior outside card/activity
  flows changed; Phase 0 full suite remains the baseline.
- **Axe / visual baselines / WebKit / locale matrix** — later phases.

## Summary

1. Verdict: **PASS** — 21/21 smoke scenarios pass on `dev` @ `73d6167`.
2. Counts: 21 planned, 21 passed, 0 failed, 0 skipped, 0 flaky (5.0m);
   22/101 scenarios passing overall.
3. Top findings: none open; two smoke test-defect races fixed, one earlier
   HDR-01 flake recorded as passing on retry.
4. Not run: hosted Supabase, config-approved projects, Phase 2–6, axe/visual/WebKit.
5. Next step: Phase 2 (business workflows and core features).
