# Phase 0A — Card action-row conformance progress

**Branch:** `ui/phase-0a` (from `dev` at `90dface`)  
**Feature:** F-19 Workspace Card System (protected)  
**Plan:** `docs/plans/ImmiGO_UI_Specification_and_Design_System_Implementation_Plan_v1.md` §3A  
**Audit:** `docs/ui-spec/audits/card-actions-audit.md`

## Status

| Unit | Status | Notes |
|------|--------|-------|
| PROGRESS.md created | in progress | This file |
| Red geometry spec (`card-action-geometry.spec.ts`) | planned | `tests/ui-agent/specs/features/cards/card-action-geometry.spec.ts` |
| Red unit conformance tests (per card) | planned | `src/components/cards/__tests__/*` additions |
| Governance ratchet (`card-action-ratchet.test.ts`) | planned | `tests/governance/card-action-ratchet.test.ts` |
| `ui-acceptance.json` scenario entries (CRD-36+) | planned | Registered after tests exist |
| `docs/features.json` F-19 tests update | planned | New test file paths added |
| Local commit (prep, no visible change) | planned | Waiting on PROGRESS + tests + ratchet |
| §19.2 UI-impact note posted | blocked | Cannot post until prep work is ready |
| Visible implementation | blocked | Requires §19.2 approval first |

## Next

1. Write red geometry spec covering G1–G21 (equal width/height/top ±1px, min 44px, inside card, no wrap, ar-SA, four viewports).
2. Write red unit tests per card asserting `data-testid="card-action-grid"`, max-3 rows, footer/body placement, header hit target 44px.
3. Add governance ratchet failing on raw `<button` under `src/components/cards/` and `src/components/activity/` outside the allowlist.
4. Register CRD-36+ in `ui-acceptance.json` and add test paths to `docs/features.json` F-19.
5. Commit red/prep locally; then post §19.2 impact note and wait for approval.
