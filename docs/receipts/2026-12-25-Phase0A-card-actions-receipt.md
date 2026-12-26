# Change receipt — Phase 0A card action-row conformance

Date: 2026-12-25
Branch: `dev`
Plan: UI plan §3A.2 steps 3–6 (owner-approved audit decisions D1–D14, Q13; Phase 0A impact note approved by the owner: "yes, I approve")

## AGENTS.md change receipt

```text
Feature ID: F-19 Workspace Card System (protected; owner-approved spec delta)
Behavior change: Every card action uses CardActionGrid in rows of up to 3 equal 44 px buttons (no 3+1 wrap, no 36 px text-link rows). CardFrame dismiss X and Details toggle are 44 px targets. Daily Brief "Yesterday's report" is a grid action. Welcome Back puts "Open today's report" in a second full-width row when 4 actions exist. Resume confirm/retry rows and the Interview Not Started row move to the card footer. Session Summary "Choose another", Finish and extra options are grid actions. Interview Report Save/Back, "Use this focus" and both retry actions use the grid; outcome tiles have equal row heights. CardActions.tsx and its test are retired. No new copy, variants or components.
Files changed:
  src/components/cards/CardActionGrid.tsx
  src/components/cards/CardActions.tsx (deleted)
  src/components/cards/CardFrame.tsx
  src/components/cards/DailyBriefCard.tsx
  src/components/cards/InterviewNotStartedCard.tsx
  src/components/cards/ResumeInterviewCard.tsx
  src/components/cards/SessionSummaryCard.tsx
  src/components/cards/WelcomeBackCard.tsx
  src/components/cards/report/InterviewReportContent.tsx
  src/components/cards/report/ReportDecision.tsx
  src/index.css
  src/components/cards/__tests__/CardActionConformance.test.tsx (added)
  src/components/cards/__tests__/CardActionGrid.test.tsx
  src/components/cards/__tests__/CardActions.test.tsx (deleted)
  src/components/cards/__tests__/CardLayering.test.tsx (CardActions-only block removed)
  src/components/cards/__tests__/SessionSummaryCard.test.tsx
  src/components/cards/__tests__/WelcomeBackCard.test.tsx
  tests/governance/card-action-ratchet.test.ts (added)
  tests/ui-agent/specs/features/cards/card-action-geometry.spec.ts (added)
  tests/ui-agent/ui-acceptance.json (CRD-36..CRD-45)
  docs/features.json, docs/FEATURES.md (F-19 invariant + test mapping)
  docs/ui-spec/decisions/ui-decision-log.md, docs/ui-spec/PROGRESS.md
Tests added/updated:
  Added CardActionConformance.test.tsx, card-action-ratchet.test.ts, card-action-geometry.spec.ts (CRD-36..CRD-45).
  Updated existing tests only for the approved row-splitting contract: CardActionGrid.test (5 actions -> 2 rows),
  WelcomeBackCard.test (2 grid lookups -> first row), SessionSummaryCard.test (multiple rows allowed),
  CardLayering.test (removed the CardActions-only block, kept the CardFrame layering tests).
Red evidence (test failed before):
  Unit conformance: 16 failed / 10 passed before migration (dismiss h-10, Details min-h-8, Yesterday's report outside grid,
  4-action grids, footer placement, Session Summary text links, Report Save/Back/Use this focus not in grid, tiles lacking auto-rows-fr).
  Geometry: 12 failed / 9 passed before migration (Yesterday's report not in grid, grids in body, Choose another not in grid,
  unequal report tile heights, 40 px dismiss X).
  Ratchet: green (4 checks) with pre-migration baselines.
Green evidence (commands + result):
  npx vitest run CardActionConformance.test.tsx -> 22 passed.
  npx vitest run tests/governance/card-action-ratchet.test.ts -> 4 passed.
  npx vitest run card unit tests (11 files) -> all passed (98 tests, after Session Summary row fix).
  npx playwright test card-action-geometry.spec.ts --project=ui-desktop -> 21 passed (4.8m).
  npx playwright test card-layout.spec.ts crd.spec.ts daily-brief-lifecycle.spec.ts --project=ui-desktop -> 24 passed after the
    Session Summary second-row fix (CRD-12 re-run 1 passed; CRD-41 re-run 1 passed).
  npx playwright test report-decisions.spec.ts unfinished-card.spec.ts practice-summary-exit.spec.ts --project=ui-desktop -> 15 passed.
  npm run typecheck:test -> clean.
  npm run verify -> exit 0 (governance, db:verify, docs:db:check, lint, typecheck:test, test:coverage 201 passed / 1 skipped,
    test:perf, build). Coverage: All files 78.66% statements / 75.97% branches / 75.32% functions / 78.66% lines.
Coverage delta: not recorded separately before this run.
Risk / rollback: Visible layout change on card action rows and card headers; no API, schema, auth, dependency or copy change.
  Rollback: revert this commit.
Docs updated: features.json, FEATURES.md, ui-decision-log.md, PROGRESS.md, ui-acceptance.json.
```

## UI addendum

- **UI spec IDs / versions:** F-19 Workspace Card System; audit `docs/ui-spec/audits/card-actions-audit.md` D1–D14; decision log entry "Card action overflow mechanism".
- **Component contracts followed:** Plan v4 §6 C-1 + Phase 0A D1–D3, D4–D5, D8–D11, D13; `CardFrame` footer owns action rows; `CardActionGrid` owns all action buttons.
- **Viewports / themes / locales tested:** Geometry measured in the rendered browser at 1280×800, 1024×600, 390×844, 360×640, and `ar-SA` at 390×844 (CRD-36…CRD-45). Unit tests cover en-US; existing specs exercise light/dark/ar-SA where already present.
- **Before / after screenshots:** Not kept. The audit screenshots are outside the repo; the red-run failure screenshots in `test-results/phase0a` were overwritten by the after run. The geometry spec is the rendered evidence. No human visual review was done.
- **Baseline review outcome:** No visual baseline files touched.
- **Automated / manual a11y results:** Automated: 44 px minimum on all migrated actions and header controls, equal row geometry, RTL mirroring (CRD-44), 22 unit conformance assertions. Manual: not done.
- **Ratchet deltas:** DailyBriefCard 1 → 0; SessionSummaryCard 4 → 0; InterviewReportContent 2 → 1 (close exempt); ReportDecision 5 → 1 (tiles exempt); CardActions removed; CardFrame stays 2 (header controls), ActivityExitDialog stays 0 (uses grid), ReasonChips stays 1, InterviewPausedNotice stays 2 (separate notice contract).
- **Deviations / approved exceptions:** Overflow uses chunked rows of up to 3 equal columns inside the existing grid (no new component or copy); recorded in the decision log. Report outcome tiles (D8), report close and scorecard toggle (D10), ReasonChips (D6), and the paused notice (D7) stay exempt as approved.
- **Untested combinations:** Visual before/after screenshots were not compared; dark-mode and ar-SA were not re-measured for every migrated state; `ui-mobile` project was not run (the card specs exercise phone widths inside `ui-desktop`); `InterviewPausedNotice` and `ActivityInProgressBanner` geometry had no dedicated browser case beyond the existing specs.
