# UI implementation plan — running progress

**Branch:** `dev` (working directly on `dev`, no other branch; never push/merge)
**Date:** 2026-12-25
**Plan:** `docs/plans/ImmiGO_UI_Specification_and_Design_System_Implementation_Plan_v1.md` (owner approvals §19.1, stop gate §19.2)
**Order:** 0A (cards) → 0 (authority) → 1 (tokens + dead-class fixes) → 1B (primitives) → 5a (visual CI) → 2 (contracts) → 3 → 4 → 5b → 6

## Resume checklist (read after a context reset)

1. Read the plan §18–§19 and this file.
2. Check `git status` — Phase 0A red tests and spec changes are intentionally uncommitted while the §19.2 impact note is unanswered.
3. The next action is the **stop gate** in section "Pending stop gate" below. If the owner answered "yes", continue at "Work after approval"; if "no", revert the Phase 0A working-tree changes and log the decision.

## Current position

| Phase / unit | Status | Notes |
|---|---|---|
| Phase 0A audit (`card-actions-audit.md`) | done | Committed in `5ca50f6` (same commit as the voice work). |
| Phase 0A red unit conformance tests | done (red, uncommitted) | `src/components/cards/__tests__/CardActionConformance.test.tsx`: 16 failed / 10 passed on 2026-12-25. |
| Phase 0A governance ratchet | done (green, uncommitted) | `tests/governance/card-action-ratchet.test.ts`: 4 checks pass; corrected the wrong paths from the earlier draft. |
| Phase 0A geometry spec + scenarios | done (red, uncommitted) | `tests/ui-agent/specs/features/cards/card-action-geometry.spec.ts`; CRD-36…CRD-45 registered in `ui-acceptance.json`. Full run before the last two test fixes: 12 failed / 9 passed. After fixes: CRD-42 passes individually; CRD-43 fails for tile heights individually. Full file not re-run after those fixes. |
| `docs/features.json` F-19 test mappings | done | Added the three new test paths (272 mappings; `verify:governance` passes). The F-19 invariant "max 4 / 560 px" still needs the approved spec delta (part of the stop note). |
| Phase 0 authority docs | done (committed) | README, 00-ui-constitution, FRESHNESS, decision log, specs/README pointer; receipt `docs/receipts/2026-12-25-Phase0-authority-docs-receipt.md`. |
| Phase 0 `uiSpecs` field + `check-feature-coverage` warning | done (committed) | Warning-only; 12 warnings; `verify:governance` passes. Receipt `docs/receipts/2026-12-25-Phase0-uiSpecs-linkage-receipt.md`. |
| Phase 0 AGENTS.md + adapter line | done (committed) | One line in AGENTS.md + six adapters; `verify:governance` passes. Receipt `docs/receipts/2026-12-25-Phase0-agent-ui-pointer-receipt.md`. |
| Phase 0A visible implementation | **blocked at §19.2 stop gate** | Impact note not yet posted. |
| Phase 1, 1B, 5a, 2, 3, 4, 5b, 6 | not started | |

## 5-line plans (per work unit)

### Unit P0A-prep — red tests, ratchet, scenarios (F-19)

- Feature ID: F-19 Workspace Card System (protected).
- Behavior: enforce one action layout per card (max 3 per row, 44 px, no text-link rows, header targets 44 px, action rows in the footer, report pending actions in the grid, report tiles equal height).
- Files: `CardActionConformance.test.tsx`, `card-action-geometry.spec.ts`, `card-action-ratchet.test.ts`, `ui-acceptance.json`, `docs/features.json`, `docs/ui-spec/PROGRESS.md`.
- Tests: unit conformance (red), governance ratchet (green), geometry spec CRD-36…CRD-45 (red).
- Risk: none user-visible; red tests fail the unit suite until the gated migration lands.

**Red evidence kept (2026-12-25):**

- Unit: `npx vitest run src/components/cards/__tests__/CardActionConformance.test.tsx` → 16 failed / 10 passed. Sample causes:
  - `CardFrame dismiss X is a 44x44 target (D4)`: class has `h-10 w-10`, expected `h-11`.
  - `Details toggle keeps a 44 px hit area (D5)`: class has `min-h-8`, expected `min-h-11`.
  - `Daily Brief ... Yesterday's report`: action must live in `CardActionGrid`, not a text-link row.
  - `Welcome Back same-day ...`: grid holds 4 actions (Continue, Choose another, Open today's report, Not now).
  - `Resume ... due warm-up`: grid holds 4 actions; confirm/retry grids are inside `resume-interview-card-body`.
  - `Interview Not Started ...`: grid holds 4 actions and lives in the body.
  - `Session Summary ...`: Choose another / Finish for now are outside the grid.
  - `ReportDecision`: no `card-action-grid` for Save/Back; Use this focus outside grid; tile row class lacks `auto-rows-fr`.
- Geometry (Playwright `ui-desktop`, local server `E2E_BASE_URL=http://localhost:3000`, local Supabase from `.env.e2e`): full run 12 failed / 9 passed. Red reasons:
  - CRD-36 (4 viewports), CRD-37, CRD-44: `Yesterday's report` / `تقرير الأمس` is not a `CardActionGrid` button.
  - CRD-39 confirm state, CRD-40 Not Started: action grid is inside the card body.
  - CRD-41 Session Summary: `Choose another` is not a `CardActionGrid` button.
  - CRD-43: outcome tile heights differ.
  - CRD-45: dismiss X width is 40 px (< 44).
  - CRD-42 (dialog) and CRD-43 had test-flow defects in the first run and were fixed. CRD-42 now passes; CRD-43 now fails for the right reason (tile heights). The full file was not re-run after these two fixes.
- Ratchet: `npx vitest run tests/governance/card-action-ratchet.test.ts` → 4 passed. Corrected baseline paths: `src/components/activity/ActivityExitDialog.tsx` and `src/components/cards/report/InterviewReportContent.tsx`.
- `npm run verify:governance` → passes (feature registry 272 mappings, skipped-test check OK, agent-docs OK).

**Not changed yet (gated visible changes):** all source components under `src/components/cards/**` and `src/components/activity/**` are untouched.

### Unit P0-docs — authority and traceability docs (F-19 / UI plan §4)

- Feature ID: n/a (docs only; supports all features).
- Behavior: no runtime behavior; adds the UI authority map, UI constitution, freshness table, and decision log.
- Files: `docs/ui-spec/README.md`, `00-ui-constitution.md`, `FRESHNESS.md`, `decisions/ui-decision-log.md`, `specs/README.md`, `docs/receipts/2026-12-25-Phase0-authority-docs-receipt.md`.
- Tests: `npm run verify:governance` (no skipped tests, registry/docs intact).
- Risk: none; docs only.

## Pending stop gate (§19.2) — Phase 0A visible card changes

The impact note is posted in the assistant message for this turn (no code committed for it yet). It covers:

1. **D1 — 4+ actions:** max 3 buttons per row; the 4th action on Welcome Back same-day (with or without a saved step), Resume with a due warm-up, and Interview Not Started with a recommendation moves out of the main row into the existing secondary/overflow list. No lone third-width button on a second row.
2. **D2 — Daily Brief:** "Yesterday's report" becomes a full 44 px grid action instead of a 36 px text link.
3. **D3 — Session Summary:** "Choose another", "Finish for today" / "Finish for now", and extra options become 44 px grid/single-column actions instead of 36 px text links.
4. **D4 — card close (X):** grows from 40×40 to 44×44 on every card header.
5. **D5 — Details/Back toggle** (Daily Brief): same look; 44 px hit area instead of 32 px.
6. **D11 — Resume (Start new confirm, lookup retry) and Interview Not Started:** action row moves from the scrolling body to the fixed footer so it cannot be clipped.
7. **D9 — Interview Report pending choice:** Save and Back become one equal 2-column grid; "Use this focus" becomes a grid action.
8. **D8 — Interview Report outcome tiles:** all four tiles have equal height in their grid.
9. **Contract text:** F-19 invariant updated from "max 4 / one column below 560 px" to the enforced max-3 row rule (no learner-visible change; docs sync).
10. **D13:** `CardActions.tsx` and its two test files are retired only if the owner confirms (Q13 pre-approved retirement; it changes no rendered screen because it has no production importer).

### Work after approval

1. Implement in one-card/one-context commits on `dev`: CardFrame (D4/D5, footer testids not needed), CardActionGrid consumers (D1/D2/D3/D11), ReportDecision (D8/D9), then update ratchet baseline downward per file.
2. Decide the overflow mechanism using existing patterns/copy only (single-column `CardActionGrid` secondary list; no new copy or component). Record in the UI decision log if any ambiguity remains.
3. Run unit tests, `npm run verify` (needs local Supabase; it is up now), and the relevant Playwright: `card-action-geometry.spec.ts`, existing cards scenarios (CRD-13/21/24 etc.) on `ui-desktop` and `ui-mobile`, visual smoke with before/after screenshots.
4. Compare after screenshots with the impact note; stop again only if they differ.
5. Update F-19 invariant in `docs/features.json`, write the receipt(s) with before/after screenshots and ratchet counts, commit.
6. Continue with Phase 0 remaining items (uiSpecs field + AGENTS line), then Phase 1.

## Constraints reminder

- Never push/merge; never touch `main`; local Supabase only.
- Do not touch the owner's `playwright-report/`; run Playwright with `--reporter=line --output=test-results/phase0a`.
- Shell env has hosted Supabase values; always source `.env.e2e` before Playwright: `set -a; . ./.env.e2e; set +a; E2E_BASE_URL=http://localhost:3000 npx playwright test ...`.
- Local dev server (port 3000) and Supabase (127.0.0.1:55321) were already running; do not stop or restart them.
