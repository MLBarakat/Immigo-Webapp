# UI implementation plan — running progress

**Branch:** `dev` (working directly on `dev`, no other branch; never push/merge)
**Date:** 2026-12-25
**Plan:** `docs/plans/ImmiGO_UI_Specification_and_Design_System_Implementation_Plan_v1.md` (owner approvals §19.1, stop gate §19.2)
**Order:** 0A (cards) → 0 (authority) → 1 (tokens + dead-class fixes) → 1B (primitives) → 5a (visual CI) → 2 (contracts) → 3 → 4 → 5b → 6

## Resume checklist (read after a context reset)

1. Read the plan §18–§19 and this file.
2. Check `git status`; the working tree should be clean. HEAD is the last finished unit (see `git log --oneline -5`).
3. Phase 0/0A, Phase 1 tokens/fonts, and Phase 2 catalogue/contracts/geometry/ownership/traceability are done or Draft. Phase 3 journey specs are Draft pending owner review; the Phase 3 completion assessment is recorded below (2026-12-26): the generated matrix is done, but owner approval and missing scenario rows remain open. Phase 4 responsive viewport matrix and Draft direction contract (`UI-DIR-01`) are recorded; next units: Phase 4 a11y contract and content rules, then gated Phase 4 code items, then Phase 1 component migration or Phase 1B primitives (both need owner review and visual proof).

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
| Phase 0A visible implementation | done | Owner approved the impact note ("yes, I approve"). D1–D13 implemented; unit conformance 22 passed, ratchet 4 passed, geometry CRD-36…CRD-45 21 passed, existing card specs green. Receipt: `docs/receipts/2026-12-25-Phase0A-card-actions-receipt.md`. |
| Phase 1 token foundation | done | `tokens.json`, generator + drift check, generated CSS/Tailwind/docs, contrast test 25 passed, token ratchet 7 passed, wired into `verify:governance`. Receipt: `docs/receipts/2026-12-25-Phase1-tokens-foundation-receipt.md`. |
| Phase 1 fonts (Q7) | done | Inter 400/500/700 self-hosted in `public/fonts/` (same woff2 files Google served); Google `@import` removed; CSP tightened; service worker caches `/fonts/`; test `tests/governance/self-hosted-fonts.test.ts` 4 passed. Receipt: `docs/receipts/2026-12-25-Phase1-fonts-self-host-receipt.md`. |
| Phase 1 remaining (component migration) | not started | Needs pixel-identical proof (before/after screenshots or geometry) before landing. |
| Phase 2 component catalogue (§6.1) | done | `scripts/generate-ui-inventory.mjs` + `--check`, generated `docs/ui-spec/04-component-catalogue.md` (98 files: 14 shared, 79 feature-local, 5 private), npm scripts `ui:inventory` / `ui:inventory:check`, drift check wired into `verify:governance` and the font test added there. Receipt: `docs/receipts/2026-12-25-Phase2-component-catalogue-receipt.md`. |
| Phase 2 component contracts (§6.2–6.3) | Approved (2026-12-27) | Seven contracts in `docs/ui-spec/specs/` (card system, composer/activity, panel primitives, overlays, forms/settings, analytics/reports, shell), written from code at `da7cae9` and approved 2026-12-27 (`2f84f28`); `specs/primitives.md` is the Phase 1B contract (Draft pending owner review). Index `specs/README.md`. Catalogue regenerated. Receipt `docs/receipts/2026-12-25-Phase2-component-contracts-receipt.md`. |
| Phase 2 geometry contract (§6.4) | Approved (2026-12-27) | `docs/ui-spec/03-layout-and-responsive.md`: shell variants, breakpoints, height buckets and panel defaults, widths, scroll owners, sticky regions, safe areas, card fit, z-layers, test fixtures. Approved 2026-12-27 (`2f84f28`). Receipt `docs/receipts/2026-12-25-Phase2-geometry-contract-receipt.md`. |
| Phase 2 `App.tsx` ownership mapping (§6.5) | done | Generator now emits rendered overlays/cards/panels/shell and all 24 `useEffect` rows (line, owning component, dependencies) into `04-component-catalogue.md`. Backlog item recorded: add a characterization test before any extraction. Receipt `docs/receipts/2026-12-25-Phase2-app-ownership-receipt.md`. |
| Phase 2 traceability (§6.6) | done | Optional `uiSpec`/`component` scenario fields documented in `tests/ui-agent/schemas/ui-acceptance.schema.json`; generated `docs/ui-spec/06-traceability-index.md` (10 specs, 157 scenarios; behaviour 156 vs visual 1) via `scripts/generate-ui-traceability-index.mjs` with `--check` wired into `verify:governance`. Receipt `docs/receipts/2026-12-25-Phase2-traceability-index-receipt.md`. |
| Phase 2 contracts owner review | done (2026-12-27) | Owner approved all seven component contracts plus geometry, direction and accessibility contracts on 2026-12-27 (`2f84f28`); open questions in each spec remain open for later owner decisions. |
| Phase 3 journey specs (§7.1–7.3) | Approved (2026-12-27) | Five journey specs in `docs/ui-spec/journeys/` written from code at `fecf317` and approved 2026-12-27 (`2f84f28`): onboarding/first activity, interview, practice/study, daily return, interruption/recovery. Rules §7.2 recorded in `journeys/README.md`. Open questions remain: `CARD_ORDER` constant vs `resolveCards` order; TTS failure, backgrounded tab, replaced session, onboarding save failure and failed end write have no scenario. Receipt `docs/receipts/2026-12-25-Phase3-journey-specs-receipt.md`. |
| Phase 3 generated state matrix (§7.4) | done (Draft, owner review) | `tests/governance/ui-state-matrix.test.ts` (4 tests) generates `docs/ui-spec/journeys/06-state-matrix.md` from the real `resolveCards` over named contexts and an exhaustive gate grid; asserts no ended state has an active composer. Wired into `verify:governance` (19 tests pass). Regenerate with `UPDATE_UI_STATE_MATRIX=1 npx vitest run tests/governance/ui-state-matrix.test.ts`. Receipt `docs/receipts/2026-12-25-Phase3-state-matrix-receipt.md`. |
| Phase 3 journeys owner review | done (2026-12-27) | Five journey specs **Approved** 2026-12-27 (`2f84f28`). Open questions remain in each spec (failed onboarding save; first-activity report ownership; `CARD_ORDER` vs `resolveCards`; fatigue end / failed `activity_summary`; browser-local day state; Daily Brief failed plan surface; idle >300 s cue; TTS failure; backgrounded tab; replaced session). |
| Phase 3 completion assessment (§7.4) | assessed 2026-12-26 — specs now Approved; scenario gaps remain | Matrix exit criterion met (`06-state-matrix.md` generated, 4 governance tests pass). Five journey specs are now Approved (2026-12-27; they were Draft at assessment). Many states have scenario IDs, but the following have **no scenario**: onboarding Welcome/Goal/Mode/Handoff pending, onboarding/starting activity start, TTS/playback failure, tab backgrounded, online end-write failure. `**no scenario**` cells are listed in the spec open questions. Existing `ui-acceptance.json` has 157 scenarios (155 passing, 2 waived: INT-04, PRC-05). Receipt `docs/receipts/2026-12-26-Phase3-completion-assessment-receipt.md`. |
| Phase 4 responsive viewport matrix (§8.1) | done (docs/tests; no visible change) | `tests/governance/ui-responsive-matrix.test.ts` (4 tests, wired into `verify:governance`, 23 governance tests pass): locks the five existing viewports plus Q11 `tabletPortrait` 768×1024, `tabletLandscape` 1024×768, `shortLandscape` 844×390, `largeDesktop` 1920×1080, `reflow320` 320×568 in `ui-acceptance.json`; optional `viewportCategories` schema field assigns four surfaces (Shell and panels, Cards, Composer, Overlays) to existing scenario categories; `docs/ui-spec/03-layout-and-responsive.md` documents keyboard/visualViewport, long-string expansion, 200% zoom/reflow, one-handed reach, inputs below 640 px. Receipt `docs/receipts/2026-12-26-Phase4-responsive-matrix-receipt.md`. Extended viewport geometry checks, direction table, a11y contract and content rules remain open. |
| Phase 4 direction contract (§8.3) | done (Approved 2026-12-27; docs/tests; no visible change) | `docs/ui-spec/02-direction-contract.md` (`UI-DIR-01`, Approved 2026-12-27; global LTR rule, 15-row per-surface table, bidi isolation rules, gated open questions); `src/utils/bidi.ts` pure helpers (not imported by components) with 6 unit tests; `tests/governance/ui-direction-contract.test.ts` (3 tests, wired into `verify:governance`); 4 Playwright scenarios `I18N-04`–`I18N-07` in `direction.spec.ts` (4 passed on 2026-12-26, local desktop project); catalogue regenerated. Receipt `docs/receipts/2026-12-26-Phase4-direction-contract-receipt.md`. |
| Phase 4 a11y contract and content rules (§8.2, §8.4) | done (Approved 2026-12-27; gated fixes done) | `05-accessibility-contract.md` (`UI-A11Y-01`) and `docs/GLOSSARY.md` content rules are Approved 2026-12-27 (`2f84f28`). Owner-approved gated accessibility fixes landed in `cc85bda`; receipt `docs/receipts/2026-12-27-Phase4-gated-a11y-fixes-receipt.md`. Open: manual a11y checklist, gated copy/Footer decisions and missing E2E scenarios. |
| Phase 1B `Button` primitive + `CardActionGrid` migration (§18.3 N-01, Q14) | done (pixel-identical; receipt) | `src/components/ui/Button.tsx` (12 unit tests) and `CardActionGrid` migrated with the same classes/DOM/props; `specs/primitives.md` Draft contract; ratchet baseline `CardActionGrid.tsx` 1 → 0; catalogue 99 files; `npm run verify:governance` exit 0 (8 files / 43 tests); card geometry Playwright `CRD-36`–`CRD-45` 21 passed. Receipt `docs/receipts/2026-12-27-Phase1B-button-primitive-receipt.md`. Other primitives (`Dialog`, fields, `Chip`, `Spinner`, `InlineError`) not built yet. |
| Phase 5a visual gate (CI, baseline policy, visual QA doc) | done (no visible change; receipt) | `scripts/check-visual-baseline-change.mjs`; `ui-agent.yml` `visual-baseline-policy` + `visual-smoke` jobs with pinned `mcr.microsoft.com/playwright:v1.65.2-jammy`; `tests/governance/ui-visual-gate.test.ts` (10 tests, wired into `verify:governance`); visual test titles carry `VIS-01 (UI-VISUAL-01 v1)`; `docs/ui-spec/07-visual-qa.md` (`UI-VISUAL-01`, Draft); traceability 20 specs / 161 scenarios; `npm run verify:governance` exit 0 (9 files / 53 tests). Receipt `docs/receipts/2026-12-27-Phase5a-visual-gate-receipt.md`. CI run not watched yet. |
| Phase 5b dev-only UI gallery (§9.1) | done (no visible change; receipt) | `gallery.html` → `src/gallery/main.tsx` → `GalleryApp.tsx`; controls for theme, locale, direction, content length and state; covers contract families 1–4 (cards, composer/activity, panels, non-portal overlays); excluded from `dist` and coverage. `tests/governance/ui-gallery.test.ts` (7 tests) wired into `verify:governance`. Dev render check: 5 sections, 5 controls, locale/theme/direction work, no errors. Receipt `docs/receipts/2026-12-27-Phase5b-ui-gallery-receipt.md`. Portal overlays, full panels/composer, live cards and charts not in the gallery yet. |
| Phase 5b quality-budget measurements (§9.3) | done (first run; no thresholds; receipt) | `tests/e2e/performance.spec.ts` measurement test records CLS/INP/LCP/long tasks and resource weight on desktop 1440×900, tablet 768×1024 and phone 390×844 against a local production preview; 1 passed (1.3m). First run: LCP 1133–1362 ms, CLS 0.0001–0.0715, INP 112–184 ms, app shell JS 2.45 MB, ONNX wasm 12.94 MB, total 15.76 MB. Table and repeat commands in `07-visual-qa.md`; receipt `docs/receipts/2026-12-27-Phase5b-quality-budget-measurements-receipt.md`. Thresholds wait two weeks of measurements. |
| Phase 6 agent enforcement (§10) | done (exit criteria met; receipts) | `AGENTS.md` `## UI change addendum` + `### UI change receipt additions`; `.agents/skills/ui-spec-conformance/SKILL.md`; `check-agent-docs.mjs` fails when the addendum, skill pointer or skill file is missing (red then green); skill index and `docs/ui-spec/README.md` updated. §10.3 pilot real UI change done (`ab629e2`, receipt addendum `b588afd`). Receipts `docs/receipts/2026-12-27-Phase6-agent-enforcement-receipt.md` and `docs/receipts/2026-12-27-Phase6-pilot-card-surface-tokens-receipt.md`. Fixing the lint-ratchet violations stays gated. |
| Phase 6 pilot real UI change (§10.3) | done (pixel-identical; receipt) | `CardFrame` background, subtitle and dismiss icon moved to `bg-surface-raised` / `text-text-secondary` / `text-text-muted`; before/after host-Chromium screenshots at 1440×900 and 390×844, light/dark, en-US/ar-SA show no pixel diff above 2/255 (same-code rerun noise is 1/255); token ratchet `dark` 859→856, `palette` 833→830; card unit 113 passed; card Playwright suite run recorded below. Change class C1; `UI-CARD-01` v1. Receipt `docs/receipts/2026-12-27-Phase6-pilot-card-surface-tokens-receipt.md`. |
| Phase 6 lint additions and ratchet (§18.3 N-09) | done (ratchet baseline; receipt) | Approved `eslint-plugin-jsx-a11y` devDependency; `eslint.config.js` enables the 27 jsx-a11y recommended rules with no current violations; the 7 rules with existing violations plus `<button>` without `type`, `window.confirm`/`window.alert` and physical direction classes are tracked by `scripts/check-ui-lint-ratchet.mjs` against `tests/governance/ui-lint-baseline.json` (baseline counts: 7/1/9/9/2/3/2, 50, 1, 0, 23; may only fall). Wired into `verify:governance`. `npm run lint` exit 0. Receipt `docs/receipts/2026-12-27-Phase6-lint-ratchet-receipt.md`. Fixing the violations stays gated. |
| Phase 4-code | partial (gated fixes done; open items remain) | Owner-approved §8.2 gated fixes landed (`cc85bda`); manual a11y checklist, gated copy/Footer decisions, missing E2E scenarios and visual validation remain open. |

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

## 5-line plan — Unit P0A-migration (F-19)

- Feature ID: F-19 Workspace Card System (protected; owner-approved spec delta).
- Behavior: every card action uses `CardActionGrid` in rows of up to 3 equal 44 px buttons (no 3+1 wrap, no text-link rows); dismiss X and Details are 44 px targets; Resume confirm/retry and Interview Not Started rows move to the footer; report Save/Back/Use this focus/retry use the grid; report tiles have equal row heights; `CardActions.tsx` retired.
- Files: `CardActionGrid.tsx`, `CardFrame.tsx`, `DailyBriefCard.tsx`, `WelcomeBackCard.tsx`, `ResumeInterviewCard.tsx`, `InterviewNotStartedCard.tsx`, `SessionSummaryCard.tsx`, `report/ReportDecision.tsx`, `report/InterviewReportContent.tsx`, `index.css`, ratchet, unit tests, `ui-acceptance.json`, `features.json`, `FEATURES.md`, decision log, receipt.
- Tests: `CardActionConformance.test.tsx`, `CardActionGrid.test.tsx`, `card-action-ratchet.test.ts`, `card-action-geometry.spec.ts` (CRD-36…CRD-45), existing card unit + Playwright specs.
- Risk: visible layout change; rollback is the single commit.

## Stop gate (§19.2) — RESOLVED (owner approved 2026-12-25)

The Phase 0A impact note was approved ("yes, I approve"). It covered:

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

### Work done after approval

1. Implemented on `dev`: `CardFrame` 44 px targets (D4/D5); `CardActionGrid` rows of up to 3 (D1); Daily Brief report action in grid (D2); Welcome Back ordering (D1); Resume confirm/retry and Interview Not Started rows in the footer (D1/D11); Session Summary secondary actions in the grid (D3); ReportDecision Save/Back/Use this focus/retry in grid and equal-height tiles (D8/D9/D10); Interview Report load retry in grid; `CardActions.tsx` + its test retired and the `CardLayering` block removed (D13); ratchet baselines lowered; `index.css` comment corrected; F-19 invariant updated in `features.json` and `FEATURES.md`.
2. Overflow mechanism recorded in `docs/ui-spec/decisions/ui-decision-log.md` (chunked rows of 3; no new copy or component).
3. Tests: unit conformance 22/22, ratchet 4/4, geometry CRD-36…CRD-45 21/21, existing cards specs (card-layout, crd, daily-brief-lifecycle) 24/24 after Session Summary row fix, report-decisions + unfinished-card + practice-summary-exit 15/15, `npm run typecheck:test` clean, `npm run verify` (see receipt).
4. Screenshots: geometry measured in the rendered browser at 1280×800, 1024×600, 390×844, 360×640 and `ar-SA`. Visual before/after screenshot files were not kept (audit shots live outside the repo; the red-run failure shots were overwritten by the after run); the geometry spec is the rendered evidence. UI was not visually reviewed by a person.
5. Continue with Phase 1.

## 5-line plan — Unit P3-assessment (2026-12-26, docs only)

- Feature ID: n/a (docs/governance assessment; supports F-19 and the journey specs).
- Behavior: none user-visible; records the Phase 3 exit-criteria assessment honestly.
- Files: `docs/ui-spec/PROGRESS.md`, `docs/receipts/2026-12-26-Phase3-completion-assessment-receipt.md`.
- Tests: `npm run verify:governance` (unchanged checks, 19 governance tests pass).
- Risk: none; no code, spec status, or test changed.

### Phase 3 completion assessment (§7.4)

| Exit criterion | Status | Evidence / gap |
|---|---|---|
| Five journey specs Approved | **not met** | Five Draft specs exist (`01`–`05`); owner Draft → Approved review has not happened, so none is marked Approved. |
| Each state has a scenario ID | **not met** | Many states cite existing scenario IDs; the following rows have **no scenario** and are listed under open questions: onboarding Welcome, Goal, Mode and Handoff pending (`journeys/01`); Activity starting (`journeys/01`); Practice/Study Starting (`journeys/03`); TTS/playback failure and tab backgrounded and online end-write failure (`journeys/05`). Daily Brief failed plan surface and failed `activity_summary` surface are open questions (`journeys/03`, `04`). |
| Generated state × composer × card matrix with no impossible combination | **met** | `docs/ui-spec/journeys/06-state-matrix.md` is generated by `tests/governance/ui-state-matrix.test.ts` (4 tests) from the real `resolveCards` over 20 named contexts and the exhaustive gate grid; the composer mapping covers every activity state and asserts no ended/interrupted state pairs with an active composer. Regenerate with `UPDATE_UI_STATE_MATRIX=1 npx vitest run tests/governance/ui-state-matrix.test.ts`. |
| §7.2 rules written down and tested | **partial** | The five rules are recorded in `journeys/README.md`. Existing tests cover account switch (`AUTH-05`), no active composer after end (unit/state matrix), stale recommendations (`RES-02`/`RES-03`), failed unfinished lookup (`INT-18`) and omitted summary numbers (`PRC`/unit). No dedicated scenario yet for the failed onboarding save, TTS failure, backgrounded tab, or online end-write failure. |

No journey spec status was changed. No test, source file, or registry entry was changed for this assessment.

## 5-line plan — Unit P4-responsive (2026-12-26, docs/tests only)

- Feature ID: F-06, F-08, F-10, F-17, F-19 (geometry contract `UI-GEO-01`); no behavior change.
- Behavior: none user-visible; adds the Q11 named viewport registry/schema and writes the responsive rules (keyboard, long strings, 200% zoom/reflow, one-handed reach, inputs below 640 px) into the geometry contract.
- Files: `tests/governance/ui-responsive-matrix.test.ts`, `tests/ui-agent/ui-acceptance.json`, `tests/ui-agent/schemas/ui-acceptance.schema.json`, `package.json`, `docs/ui-spec/03-layout-and-responsive.md`, `docs/ui-spec/PROGRESS.md`, receipt.
- Tests: new governance test (4 tests) red then green; wired into `verify:governance`.
- Risk: none user-visible; registry keeps all 157 scenarios and existing five viewports unchanged.

**Red evidence kept (2026-12-26):** `npx vitest run tests/governance/ui-responsive-matrix.test.ts` → 4 failed: `tabletPortrait must be added: expected undefined to deeply equal [[768, 1024]]`; `viewportCategories must exist`; `schema must define viewportCategories`; `doc mentions tabletPortrait`.

**Green evidence (2026-12-26):** `npm run verify:governance` → exit 0 (design tokens, component catalogue, traceability 16 specs / 157 scenarios, feature registry 19 / 271 mappings, skipped tests, agent docs; 5 governance test files, 23 tests passed).

**Open / not done:** tablet portrait/landscape, short landscape and 1920 shell geometry checks are not written yet; only `HelpPopover` subscribes to `visualViewport` resize; the one-handed reach rule is a manual checklist item. No Playwright run was made for this unit.

## 5-line plan — Unit P4-direction (2026-12-26, docs/tests only)

- Feature ID: F-01, F-06, F-08, F-09, F-10, F-11, F-17, F-19 (direction contract `UI-DIR-01`); no behavior change.
- Behavior: none user-visible; records the per-surface direction contract (global root LTR rule, mirrors, icons, numbers/dates, bidi isolation), adds an unused `bidi.ts` helper module, and four Playwright direction scenarios.
- Files: `docs/ui-spec/02-direction-contract.md`, `src/utils/bidi.ts`, `src/utils/__tests__/bidi.test.ts`, `tests/governance/ui-direction-contract.test.ts`, `tests/ui-agent/specs/features/locale/direction.spec.ts`, `tests/ui-agent/ui-acceptance.json`, `tests/governance/ui-responsive-matrix.test.ts`, `docs/ui-spec/03-layout-and-responsive.md`, `docs/ui-spec/README.md`, `package.json`, generated `04-component-catalogue.md` / `06-traceability-index.md`, `PROGRESS.md`, receipt.
- Tests: 6 unit tests for the bidi helpers, 3 governance tests, 4 Playwright scenarios `I18N-04`–`I18N-07`.
- Risk: none user-visible; `bidi.ts` is not imported by any component; any direction wiring or DOM/copy fix stays gated by §19.2.

**Red evidence kept (2026-12-26):**

- `npx vitest run tests/governance/ui-direction-contract.test.ts` before registration/README: 2 failed / 1 passed — `front matter scenario I18N-04 is in ui-acceptance.json: expected false to be true`; `surface table references I18N-04: expected false to be true`. After registration a test regex bug (`[A-Z]{3,5}` skipped `I18N` because it contains digits) was corrected to `[A-Z0-9]{3,5}`; no assertion was weakened.
- First `direction.spec.ts` run failed with `ReferenceError: describe is not defined` (test bug; fixed to `test.describe`). Next run: 3 passed / 1 failed — `I18N-04` timed out waiting for `centerpanel-input` because P11 starts on the Daily Brief card with the `chooseStart` ended-composer placeholder. Test flow fixed only (dismiss Brief via the Arabic `notNow` catalog label, select and Begin Practice); no product code changed.
- `npx vitest run src/utils/__tests__/bidi.test.ts` → 6 passed.

**Green evidence (2026-12-26):**

- Playwright: `tests/ui-agent/specs/features/locale/direction.spec.ts` run locally with `.env.e2e` sourced, `E2E_BASE_URL=http://localhost:3000`, `--project=ui-desktop --workers=1 --reporter=line --output=test-results/phase4-direction` → **4 passed (38.1s)** (`I18N-04` desktop root LTR + textarea RTL + left panel header mirror; `I18N-05` overlay `dir=rtl` and LTR/auto machine fields; `I18N-06` phone nav rows and RTL menu anchor; `I18N-07` anonymous sign-up language switch).
- `npm run verify:governance` → exit 0: design tokens/catalogue current, traceability index up to date (17 specs, 161 scenarios; 4 linked by `uiSpec`), feature registry 19 / 271 mappings, skipped-test and agent-doc checks OK; 6 governance files / 26 tests passed.
- `npm run verify` → exit 0: governance, `db:verify`, `docs:db:check`, lint, `typecheck:test`, coverage run (208 test files passed, 1 skipped file; 1,944 tests passed, 3 skipped — existing), perf 1 passed, production build OK. `src/utils/bidi.ts`: 93.33% statements, 90% branches, 100% functions; project overall 78.66% statements.

**Open / not done:** manual accessibility passes (NVDA/VoiceOver, forced colors, human keyboard/zoom checklist) not run; dedicated E2E direction scenarios still missing for AccountDeletedPage, Subscription, MicConsent, Privacy, Terms, Welcome, session-replaced dialog, RightPanel mode dialog, composer geometry, ConversationHistory and ActivityExitDialog; direction contract is Draft pending owner review; wiring `bidi.ts`/`<bdi>`/`dir` changes and any copy/number-policy change remain gated by §19.2.

## 5-line plan — Unit P4-accessibility-contract (2026-12-26, docs/tests only)

- Feature ID: F-01, F-06, F-08, F-10, F-11, F-12, F-17, F-19 (contract `UI-A11Y-01`; F-10 primary); no behavior change.
- Behavior: none user-visible; records WCAG 2.2 AA target, 2.2-specific items, focus model, per-component keyboard tables, dialog taxonomy, reduced-motion policy, manual checklist and test map, with docs/code discrepancies and gated work recorded as open questions.
- Files: `docs/ui-spec/05-accessibility-contract.md` (new; `UI-A11Y-01` Draft), `tests/governance/ui-accessibility-contract.test.ts` (new), `docs/ui-spec/README.md` (file map), `tests/ui-agent/ui-acceptance.json` (A11Y-01..04 linked to UI-A11Y-01), `package.json` (verify:governance), generated `04-component-catalogue.md` / `06-traceability-index.md`, `docs/ui-spec/PROGRESS.md`, receipt.
- Tests: new governance test (4 tests) red then green; wired into `verify:governance`; existing `A11Y-01`–`A11Y-04` remain the automated floor; no Playwright run for this docs-only change.
- Risk: none user-visible; any exposed a11y fix (LanguageSelector menu keys, settings radiogroup arrows, reduced-motion extension, target sizes, focus obscuring, Auth autocomplete, Escape doc sync, Backspace combobox behavior, root constitution edit) stays gated by §19.2.

**Red evidence kept (2026-12-26):** `npx vitest run tests/governance/ui-accessibility-contract.test.ts` → 1 failed: `A11Y-01 links to UI-A11Y-01: expected undefined to be 'UI-A11Y-01'` (scenario `uiSpec` not yet set); doc regen also flagged `overlays.md`/theme/font-size/mic-mode/barge-in claims as open questions (no assertion weakened).

**Green evidence (2026-12-26):** `npm run verify:governance` → exit 0: design tokens current, component catalogue current (98 files), traceability index current (18 specs / 161 scenarios; 8 linked by `uiSpec`), feature registry OK (19 features / 271 mappings; F-01..F-19 `uiSpecs` warnings pre-existing), skipped-test check OK, agent-document check OK; 7 governance files / 30 tests passed. `npm run typecheck:test` clean.

**Open / not done:** manual accessibility checklist (keyboard-only, NVDA, VoiceOver, 200% zoom, forced-colors) not run; focus-not-obscured not measured; wider target-size scan not automated; LanguageSelector menu keys, settings radiogroup arrows, global reduced-motion coverage, Backspace combobox behavior and per-modal Escape checks remain open questions; root `docs/CONSTITUTION.md` §1.5 WCAG 2.2 AA edit is governance-sensitive and unapproved.

## 5-line plan — Unit P4-content-rules (2026-12-26, docs/tests only)

- Feature ID: F-10 (supports plan §8.4 Content and microcopy, GAP-13); no behavior change.
- Behavior: extend docs/GLOSSARY.md (do not replace) with content/microcopy rules — sentence case, button verb rules, error message shape (what happened · what is preserved · what to do), empty-state shape, reading-level target, banned/retired terms, locale length budgets per component. Report gated copy findings as open questions; do not silently fix copy.
- Files: `docs/GLOSSARY.md` (extended), `tests/governance/ui-content-rules.test.ts` (new), `package.json` (verify:governance), `docs/ui-spec/PROGRESS.md`, receipt.
- Tests: new governance test (10 tests) red then green; wired into `verify:governance`; existing `src/i18n/__tests__/retiredTerms.test.ts` (12 tests) already gates retired terms across all four locales.
- Risk: none user-visible; docs-only; any copy change (error-shape rewrite, verb-led labels, length-budget-driven shortening) stays gated by §19.2.

**Red evidence kept (2026-12-26):** `npx vitest run tests/governance/ui-content-rules.test.ts` → 7 failed: sentence case, button verb rules, error shape ("what happened"/"what is preserved"/"what to do"), empty-state shape, reading-level target, banned/retired terms, and locale length-budget rules were all absent from `docs/GLOSSARY.md`. No assertion weakened.

**Green evidence (2026-12-26):** `npx vitest run tests/governance/ui-content-rules.test.ts` → 10 passed. `npm run verify:governance` → exit 0: design tokens current, component catalogue current (98 files), traceability index current (18 specs / 161 scenarios), feature registry OK, skipped-test check OK, agent-document check OK; 8 governance files / 40 tests passed. `npm run typecheck:test` clean, `npm run lint` clean. Full `npm run verify` test suite: 210 test files / 1960 tests passed (1 file / 3 tests pre-existing skipped).

**Open / not done:** copy fixes (error-shape rewrite, verb-led labels, length-budget-driven shortening) are gated findings, not implemented; measuring locale clipping against rendered es-ES / fr-FR / ar-SA UI is a gated visual change; any glossary term add/remove/rename needs a C2 proposal and all four locales updated together.

## Phase 4 gated accessibility fixes and overlay sync (2026-12-27)

Owner approved implementing all gated §8.2/§19.2 items listed in `docs/ui-spec/05-accessibility-contract.md`; every commit is local on `dev` only (not pushed, no branch change, voice commit `b02d31f` left untouched). Receipt: `docs/receipts/2026-12-27-Phase4-gated-a11y-fixes-receipt.md`.

| # | Unit | Commit | Status / evidence |
|---|---|---|---|
| 1 | Overlays Escape claim doc sync | `16e587e` | Done; docs-only correction, governance source checks cover Escape handlers |
| 2 | FocusAreaCombobox Backspace chip removal | `4455c88` | Done; 3 tests added, `forms-settings.md` corrected |
| 3 | Root constitution WCAG 2.2 AA naming | `8b4582c` | Done; `docs/CONSTITUTION.md` §1.5 names WCAG 2.2 AA + 44 px preferred / 24 px floor |
| 4 | LanguageSelector menu keyboard navigation | `31cded7` | Done; 6 tests, docs + governance updated |
| 5 | Settings radiogroup arrows/roving tabindex | `fc00101` | Done; 4 new tests (11 total), docs + governance updated |
| 6 | Reduced-motion extension + AppLoadingOverlay status semantics | `cb8cb30` | Done; 10 focused tests, global CSS policy + Footer suppression + overlay semantics |
| 7 | 44 px header/avatar/modal-close/chip targets | `2f73d06` | Done; 21 focused tests, docs/contract synced |
| 8 | AuthPage mode-appropriate autocomplete hints | `12b7b14` | Done; AuthPage + governance tests |
| 9 | Focus-not-obscured scroll padding + A11Y-01 measurement | `97d602b` | Done; 47 focused tests; A11Y-01 passed on ui-desktop (38.2s) |
| 10 | Overlay inventory sync + desktop HelpPopover reading-order test | `4e97b4a` | Done; 29 focused tests across 5 files; CRD-33/CRD-34 passed (31.0s) |

**Final verification (2026-12-27):** `npm run verify` -> exit 0: governance 8 files / 43 tests, `db:verify`, `docs:db:check`, lint, `typecheck:test`, coverage 213 test files passed / 1 skipped, 1,988 tests passed / 3 pre-existing skipped, perf 1 passed, production build OK. Overall coverage 78.92% statements / 76.28% branches / 75.71% functions / 78.92% lines. Playwright `A11Y-01` (1 passed) and `CRD-33`/`CRD-34` (2 passed) against local dev with `.env.e2e` sourced.

**Open / not done:** manual accessibility checklist not run (human keyboard-only journey, NVDA, VoiceOver, 200% zoom, forced-colors, reduced-motion human pass, touch-target spot check); Draft contracts/journey specs still await owner review; gated copy findings in `docs/GLOSSARY.md` remain unimplemented; Footer marquee pause control (N-12) and 10 px disclaimer review remain open; remaining compact controls outside N-05 remain in the manual spot check; stacked-overlay Escape closing only the topmost layer remains unverified; dedicated direction E2E scenarios for remaining listed surfaces are still missing.

## Owner approval of authored UI specs (2026-12-27, docs/tests only)

Owner approved all authored UI specs on 2026-12-27 ("Approved, complete all remaining steps"): seven component contracts (`docs/ui-spec/specs/*.md`), five journey specs (`docs/ui-spec/journeys/01–05*.md`), the geometry contract (`03-layout-and-responsive.md`), direction contract (`02-direction-contract.md`) and accessibility contract (`05-accessibility-contract.md`). Front matter moved from `status: Draft` to `status: Approved` with `reviewed: 2026-12-27`; the README/file-map tables, specs/journeys indexes and decision log were synced. Open questions inside each spec remain open for later owner decisions. Generated docs (`01-design-tokens.md`, `04-component-catalogue.md`, `06-traceability-index.md`, `journeys/06-state-matrix.md`) keep their generated `status: Draft` and are not separately approved; traceability regenerated because it lists the authored spec statuses.

- Files: 15 authored specs, `docs/ui-spec/README.md`, `docs/ui-spec/specs/README.md`, `docs/ui-spec/journeys/README.md`, `docs/ui-spec/decisions/ui-decision-log.md`, generated `docs/ui-spec/06-traceability-index.md`, `tests/governance/ui-direction-contract.test.ts`, `tests/governance/ui-accessibility-contract.test.ts`, `docs/ui-spec/PROGRESS.md`, receipt `docs/receipts/2026-12-27-UI-spec-owner-approval-receipt.md`.
- Tests: `npm run ui:traceability` regenerated the index (18 specs, 161 scenarios); `npm run verify:governance` passed 8 files / 43 tests with the `Approved` assertions.
- Not done / unchanged: `docs/features.json` `uiSpecs` linkage was not changed (protected registry; owner approval not specifically recorded for that edit; 12 warnings remain). Manual accessibility checklist and gated copy/footer/pause/E2E items remain open as reported in the previous receipt.

## Session close-out (2026-12-27): Phase 1B, Phase 5a, Phase 5b

Commits on `dev` (local only; not pushed):

| Commit | Unit |
|---|---|
| `ef9f86d` | Phase 1B `Button` primitive + `CardActionGrid` migration (N-01) |
| `b794776` | Phase 5a visual baseline gate, PR visual jobs, `UI-VISUAL-01` doc |
| `22d0242` | Phase 5b dev-only UI gallery (`/gallery.html`) |
| `88ea7c3` | Phase 5b quality-budget first measurements (§9.3) |
| `c9f822d` | Gallery uses the identity icon registry (icon ratchet fix) |

**Final verification (2026-12-27):**

- `npm run verify` first run: governance (10 files / 60 tests), `db:verify`, `docs:db:check`, lint, `typecheck:test` and coverage passed (216 test files passed / 1 skipped; 2017 tests passed / 3 pre-existing skipped; overall 78.93% statements). `test:perf` failed at 50.86 ms vs 50 ms on the loaded machine; the build step did not run because of that failure.
- `npm run test:perf` rerun on the idle machine: 1 passed (1.9 s). `npm run build`: exit 0; `dist` has no `gallery.html`.
- `npm run verify:governance` on the final tree: exit 0 (10 files, 60 tests).
- Focused suites earlier in the session: `Button` 12, `CardActionGrid` 3, card-action ratchet 4, iconRegistry 6, `ui-visual-gate` 10, `ui-gallery` 7; Playwright card geometry `CRD-36`–`CRD-45` 21 passed; gallery dev render check passed; quality-budget measurement 1 passed (1.3 m).

**Phase 5 exit criteria (§9.4) status:** gallery covers contract families 1–4 for non-portal components; tiered gate documented and PR smoke visual job + baseline-change script merged; first budget measurements recorded. **Not met / open:** the PR visual jobs were not watched in GitHub Actions; targeted and nightly gallery tiers and gallery baselines are not wired; portal overlays, full panels/composer, live payload cards and charts are not in the gallery; thresholds are not set (two-week window); the manual accessibility checklist and gated copy findings from Phase 4 remain open.

## §16 consistency coverage report (2026-12-27, corrected 2026-12-28)

A surface counts as consistent only when all five §16 layers exist for it. `—` means the layer is missing. **Correction 2026-12-28:** the 2026-12-27 draft listed contracts 2–4 as Draft; the owner approved all seven component contracts and five journeys on 2026-12-27 (`2f84f28`), so only layer 5's contract status changed (no layer ticks changed to yes beyond the Approved protocol status).

| Surface group | 1. Shared impl | 2. Source ratchets | 3. Geometry | 4. Visual baselines | 5. Agent protocol |
|---|---|---|---|---|---|
| Card system (contract 1) | yes (`CardFrame`, card actions; `CardActions.tsx` retired) | yes (`card-action-ratchet`, `ui-token-ratchet`, `ui-lint-ratchet`) | yes (`card-action-geometry.spec.ts`, CRD-36…CRD-45, plus CRD-02 fit at 2 viewports) | — (needs the pinned Docker image; not run) | yes (contract Approved; UI addendum + pilot receipt) |
| Composer / activity (contract 2) | yes (inventory + Approved contract) | yes (token and lint ratchets cover these files) | — (no geometry spec) | — | yes (contract Approved 2026-12-27; UI addendum/playbook apply) |
| Panel primitives (contract 3) | partial (inventory + Approved contract; shell tests exist) | yes | — | — | yes (contract Approved 2026-12-27; UI addendum/playbook apply) |
| Overlays (contract 4) | partial (inventory + Approved contract) | yes | — | — | yes (contract Approved 2026-12-27; UI addendum/playbook apply) |
| Cards, light/dark + `ar-SA`, 1440×900 and 390×844 | yes | yes | yes | before/after host-Chromium screenshots only for the pilot (not a committed baseline) | yes |

Share with all five layers: 0 of 4 target surface groups. The card system has four of the five (missing visual baselines); the other three groups have three of the five (missing geometry and visual baselines), with layer 1 still partial for panels and overlays. Remaining work to reach the 100 % target for contracts 1–4: add geometry specs for composer/panels/overlays, run the pinned-Docker visual tier for all four groups, and finish shared implementations for panel primitives and overlays.

## Phase 6 unit — agent enforcement (2026-12-27, docs/governance only)

5-line plan:

- Feature ID: n/a (governance; supports all UI features).
- Behavior: none user-visible; adds the UI addendum to `AGENTS.md`, the `ui-spec-conformance` playbook, and a governance check for both.
- Files: `AGENTS.md`, `.agents/skills/ui-spec-conformance/SKILL.md`, `.agents/skills/README.md`, `docs/ui-spec/README.md`, `scripts/check-agent-docs.mjs`, `PROGRESS.md`, decision log, receipt.
- Tests: `node scripts/check-agent-docs.mjs` (three new checks, red then green) inside `npm run verify:governance`.
- Risk: none user-visible; no runtime code, spec status, test, registry or baseline changed.

**Red evidence kept (2026-12-27):** after the new checks were added and before the addendum/skill existed, `node scripts/check-agent-docs.mjs` exit 1: `AGENTS.md must include the UI change addendum`; `AGENTS.md must point to .agents/skills/ui-spec-conformance/SKILL.md`; `Missing required UI conformance skill: .agents/skills/ui-spec-conformance/SKILL.md`.

**Green evidence (2026-12-27):** `node scripts/check-agent-docs.mjs` OK; `npm run verify:governance` exit 0 (tokens, catalogue 99 files, traceability 20 specs / 161 scenarios, feature registry 19 / 271 mappings, skipped tests, agent docs; 10 governance files / 60 tests passed).

**Exit criteria (§10.3):** playbook merged (local commit) — met; `check-agent-docs.mjs` verifies the addendum and skill — met; one real UI change completed end-to-end with the new receipt as a pilot — **not yet**, waits for the next approved visible UI change.

## Phase 6 unit — lint additions and ratchet (2026-12-27, lint/governance only)

5-line plan:

- Feature ID: n/a (lint and governance; supports all UI features).
- Behavior: none user-visible; adds the approved `eslint-plugin-jsx-a11y` devDependency, enables the jsx-a11y rules that pass today, and ratchets the rest.
- Files: `package.json`, `package-lock.json`, `eslint.config.js`, `eslint.a11y.config.js`, `scripts/check-ui-lint-ratchet.mjs`, `tests/governance/ui-lint-baseline.json`, `PROGRESS.md`, decision log, receipt.
- Tests: ratchet script in `verify:governance`; `npm run lint` with 27 newly enabled rules.
- Risk: none user-visible; no runtime code, spec, test or baseline changed.

**Red evidence kept (2026-12-27):** with the baseline written as zeros, `node scripts/check-ui-lint-ratchet.mjs` exited 1: 7 jsx-a11y rules exceeded 0 (7/1/9/9/2/3/2), `buttonNoType: 50`, `windowConfirm: 1`, `physicalDirectionClass: 23`.

**Green evidence (2026-12-27):** `node scripts/check-ui-lint-ratchet.mjs` → `UI lint ratchet OK (189 files; jsx-a11y rules 7; buttonNoType 50/50; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 23/23).` `npx eslint . --report-unused-disable-directives --max-warnings 0` → exit 0. `npm run verify:governance` first run: ratchet OK and 9 governance test files passed; the 10th (`ui-accessibility-contract.test.ts`) lost its worker (`Worker exited unexpectedly`) with under 200 MB free RAM; its rerun passed 7/7.

**Open:** the 33 jsx-a11y violations, 50 missing `type` attributes, one `window.confirm` and 23 physical direction classes stay as baseline and their fixes are gated (§19.2). The ratchet adds about 2.5–3 minutes to `verify:governance` on this machine.

## Phase 6 close-out and consistency report correction (2026-12-28, docs only)

5-line plan:

- Feature ID: n/a (governance/docs; supports UI plan §10 and §16).
- Behavior: none user-visible; marks Phase 6 exit criteria done in the status table and corrects stale Draft contract statuses in the §16 coverage report.
- Files: `docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, `docs/receipts/2026-12-28-Phase6-closeout-receipt.md`.
- Tests: `node scripts/check-agent-docs.mjs` and `npm run verify:governance` (docs/governance only; no source or test changes).
- Risk: none; rollback is this docs commit.

**Green evidence (2026-12-28):** `node scripts/check-agent-docs.mjs` -> Agent-document and workflow check OK; `npm run verify:governance` -> exit 0 (design tokens/catalogue/traceability up to date: 20 specs / 161 scenarios; feature registry 19 / 271 mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK 189 files; 10 governance files / 60 tests passed). Receipt `docs/receipts/2026-12-28-Phase6-closeout-receipt.md`.

## Lint ratchet burn-down - explicit `type="button"` on the 50 matches (2026-12-28, lint/governance only)

5-line plan:

- Feature ID: n/a (governance ratchet N-09; protects all UI features); change class C1 (conformance), UI spec IDs `UI-A11Y-01` (v1, Approved) and `UI-CARD-01` (v1, Approved); scenarios: existing component suites, no behavior change; components reused: native `<button>` attributes only, no component or token added.
- Behavior: none user-visible. Adds explicit `type="button"` to the 49 untyped `<button>` elements in 16 files and fixes one JSDoc mention in `PanelDisclosure.tsx`. Every touched button is rendered outside a `<form>` (only `AccountSettingsPage`, `AuthPage` and `HelpSupportModal` contain forms, and their untyped buttons are outside them), so no button gains or loses submit behavior; `src/index.css` has no selector keyed on `type`, so no visual change. `buttonNoType` baseline lowered 50 -> 0. No accessibility-tree, copy, layout, theme, locale or RTL change.
- Files: `src/components/{AccountSettingsPage,ApplicationSettingsModal,AuthPage,CenterPanel,ChatInput,ConversationHub,Header,LeftPanel,MicConsentModal,MobileMenuOverlay,PrivacyModal,RightPanel,SubscriptionModal,TermsModal,VoiceHub}.tsx`, `src/ErrorBoundary.tsx`, `src/components/panels/PanelDisclosure.tsx`, `tests/governance/ui-lint-baseline.json`, `PROGRESS.md`, decision log, receipt.
- Tests: `node scripts/check-ui-lint-ratchet.mjs` (red on a temporarily reverted button against baseline 0, green after), `npm run lint`, `npm run typecheck:test`, `npx vitest run src/components`, `npm run verify:governance`.
- Risk: low; behavior-preserving attribute addition on non-form buttons; rollback is the commit.

**Red evidence kept (2026-12-28):** with `buttonNoType` baseline set to 0 and one migrated button (`src/ErrorBoundary.tsx`) temporarily reverted to `<button ...>`, `node scripts/check-ui-lint-ratchet.mjs` exited 1: `UI lint ratchet check failed: - buttonNoType: 1 exceeds baseline 0. Add type="button" or record an approved C3 note.` Restored the button -> ratchet OK.

**Green evidence (2026-12-28):** `node scripts/check-ui-lint-ratchet.mjs` -> `UI lint ratchet OK (189 files; jsx-a11y rules 7; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 23/23).` `npm run lint` -> exit 0. `npm run typecheck:test` -> exit 0. `npx vitest run src/components` -> 66 files / 537 tests passed. `npm run verify:governance` -> exit 0 (20 specs / 161 scenarios, registry 19 / 271 mappings with 12 pre-existing warnings, 10 governance files / 60 tests). Receipt `docs/receipts/2026-12-28-lint-ratchet-button-type-receipt.md`.

**Remaining ratchet baseline:** jsx-a11y 33 across 7 rules, `windowConfirm` 1 (`RightPanel.tsx:520`), `physicalDirectionClass` 23; visible or behavior/RTL-affecting fixes remain gated by §19.2.

## Lint ratchet burn-down - redundant roles and LTR-equivalent logical direction utilities (2026-12-28, lint/governance only)

5-line plan:

- Feature ID: n/a (governance ratchet N-09; protects all UI features); change class C1; UI spec IDs `UI-A11Y-01`, `UI-DIR-01`, `UI-CARD-01` (all v1, Approved); scenarios: existing component suites; components reused: none new.
- Behavior: none visible. Removes two redundant `role` attributes whose implicit roles are unchanged (`<button role="button">` in `ReasonChips`; `<section aria-labelledby role="region">` in `InterviewReportContent`) and promotes `jsx-a11y/no-redundant-roles` into the main ESLint config. Converts 21 physical direction utilities to logical equivalents only where the direction context resolves identically in every locale: `AuthPage` (inherits LTR, 10 matches), `CenterPanel` error banners (inherit LTR, 4), `ConversationHub` (no dir ancestor, 3), `AccountSettingsPage` mobile heading and `MobileMenuOverlay` plan badge (conditionals keyed to the same `isArabic` flag that sets `dir`; replaced with `ms-4` / `ms-auto`, 4). No copy, theme, locale, a11y-tree or RTL change.
- Files: `src/components/{AuthPage,CenterPanel,ConversationHub,MobileMenuOverlay,AccountSettingsPage}.tsx`, `src/components/cards/ReasonChips.tsx`, `src/components/cards/report/InterviewReportContent.tsx`, `src/components/cards/__tests__/CardActionConformance.test.tsx` (comment only), `eslint.config.js`, `scripts/check-ui-lint-ratchet.mjs` (comment only), `tests/governance/ui-lint-baseline.json`, `PROGRESS.md`, decision log, receipt.
- Tests: lowered baseline first -> red `check-ui-lint-ratchet.mjs` (2 `no-redundant-roles`, 23 physical); then edits; `check-ui-lint-ratchet.mjs`, a11y ESLint scan, `npm run lint`, `npm run typecheck:test`, focused component tests, full `npx vitest run src/components` (66 files / 537 tests), `npm run verify:governance`.
- Risk: low; rollback is the commit. Remaining physical-direction baseline is 2 (`ChatInput.tsx` `pr-14` on the RTL textarea; `Button.tsx` spinner `border-r-transparent`) because converting either would change RTL rendering; those and the remaining jsx-a11y/`windowConfirm` items stay gated.

**Red evidence kept (2026-12-28):** after lowering the baseline (`no-redundant-roles` 2 -> 0, `physicalDirectionClass` 23 -> 2) and before source edits, `node scripts/check-ui-lint-ratchet.mjs` exited 1: `jsx-a11y/no-redundant-roles: 2 exceeds baseline 0`; `physicalDirectionClass: 23 exceeds baseline 2`. After source edits, the first run exited 1 with `jsx-a11y rule set changed: baseline [... no-redundant-roles ...], found [...]`; resolved by removing `jsx-a11y/no-redundant-roles` from `tests/governance/ui-lint-baseline.json` and from `RATCHETED_A11Y_RULES` in `eslint.config.js` so the main lint enforces it.

**Green evidence (2026-12-28):** `node scripts/check-ui-lint-ratchet.mjs` -> `UI lint ratchet OK (189 files; jsx-a11y rules 6; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).` `npm run lint` -> exit 0 (now includes `no-redundant-roles`). `npm run typecheck:test` -> exit 0. Focused 9 files / 107 tests passed; `npx vitest run src/components` -> 66 files / 537 tests passed. `npm run verify:governance` -> exit 0 (20 specs / 161 scenarios, 10 governance files / 60 tests). Receipt `docs/receipts/2026-12-28-lint-ratchet-redundant-roles-and-logical-utilities-receipt.md`.

**Remaining ratchet baseline:** jsx-a11y 31 across 6 rules (`interactive-supports-focus` 7, `no-noninteractive-tabindex` 1, `click-events-have-key-events` 9, `no-noninteractive-element-interactions` 9, `label-has-associated-control` 2, `no-static-element-interactions` 3), `windowConfirm` 1 (`RightPanel.tsx:520`), `physicalDirectionClass` 2 (`src/components/ChatInput.tsx:44`, `src/components/ui/Button.tsx:64`).

## Token migration - analytics components to semantic tokens (2026-12-28, C1 pixel-identical)

5-line plan:

- Feature ID: n/a (design-token ratchet, plan §5.3; protects all UI features); change class C1 (conformance); UI spec IDs `UI-TOKENS-01` (Draft generated doc), `UI-ANALYTICS-01` v1 (Approved), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved); scenarios: existing analytics component suites; components reused: `MetricTile`, `CategoryMastery`, `ActivityCalendar`, `SessionAnalytics`, `ProgressPanel` unchanged, semantic token utilities only.
- Behavior: none visible. Replaces 41 exact light+dark color pairs with semantic token utilities whose computed RGB is identical in both themes: `bg-star-white dark:bg-gray-800` → `bg-surface-raised` (9), `bg-immigo-gray-100 dark:bg-gray-700` → `bg-surface-subtle` (2), `border-immigo-gray-200 dark:border-gray-700` → `border-border-subtle` (9), `text-immigo-gray-600 dark:text-gray-300` → `text-text-secondary` (8), `text-immigo-gray-500 dark:text-gray-400` → `text-text-muted` (13). Mismatched pairs and state pairs that are not exact in both themes are left unchanged. No layout, copy, state, focus, theme, locale, RTL or accessibility-tree change.
- Files: `src/components/analytics/{MetricTile,CategoryMastery,ActivityCalendar,SessionAnalytics,ProgressPanel}.tsx`, `tests/governance/ui-token-baseline.json`, `PROGRESS.md`, decision log, receipt.
- Tests: lowered `ui-token-baseline.json` first (`palette` 830 -> 789, `dark` 856 -> 815) -> red `ui-token-ratchet.test.ts`; then migration -> green token ratchet, focused analytics suites, full `npx vitest run src/components`, `npm run lint`, `npm run typecheck:test`, `npm run verify:governance`, `npm run build`.
- Risk: low; each swap is value-identical in light and dark (verified against `src/styles/tokens.json` and `src/index.css` CSS vars), so no rendered change; rollback is the commit.

**Red evidence kept (2026-12-28):** with baseline lowered to `palette 789` / `dark 815` before source edits, `npx vitest run tests/governance/ui-token-ratchet.test.ts` exited 1: `palette: 830 exceeds baseline 789`; `dark: 856 exceeds baseline 815` (2 failed / 5 passed).

**Green evidence (2026-12-28):** `npx vitest run tests/governance/ui-token-ratchet.test.ts` -> 7 passed; measured totals exactly `palette 789`, `dark 815` (41 palette + 41 dark removed). Focused `npx vitest run src/components/analytics/__tests__` -> 5 files / 33 tests passed. Full `npx vitest run src/components` -> 66 files / 537 tests passed. `npm run lint` -> exit 0. `npm run typecheck:test` -> exit 0. `npm run build` -> exit 0. `npm run verify:governance` -> exit 0 (20 specs / 161 scenarios; 19 features / 271 mappings with 12 pre-existing `uiSpecs` warnings; UI lint ratchet OK 189 files, jsx-a11y rules 6, physicalDirectionClass 2/2; 10 governance files / 60 tests). Receipt `docs/receipts/2026-12-28-token-migration-analytics-receipt.md`.

**Remaining token baseline:** `palette` 789, `dark` 815, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115. Remaining pair candidates across other components stay for later C1 units; non-exact tone mismatches need owner decision (C2/C3) before any token change.

## Token migration - report card components to semantic tokens (2026-12-28, C1 pixel-identical)

5-line plan:

- Feature ID: n/a (design-token ratchet, plan §5.3; protects all UI features); change class C1 (conformance); UI spec IDs `UI-TOKENS-01` (Draft generated doc), `UI-CARD-01` v1 (Approved), `UI-ANALYTICS-01` v1 (Approved), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved); scenarios: existing report card suites (`ReportDetails`, `InterviewReportCard`, `CardActionConformance`, `CardHost`) under `UI-CARD-01` / `UI-ANALYTICS-01`; components reused: `ReportScorecard`, `ReportDecision`, `ReportOutcomes`, `InterviewReportContent` unchanged, semantic token utilities only.
- Behavior: none visible. Replaces 34 exact light+dark color pairs across the four report card components with semantic token utilities whose computed RGB is identical in both themes: `bg-white dark:bg-gray-800` -> `bg-surface-raised` (2) plus `bg-star-white dark:bg-gray-800` -> `bg-surface-raised` (1), `border-immigo-gray-200 dark:border-gray-700` -> `border-border-subtle` (10), `text-immigo-gray-600 dark:text-gray-300` -> `text-text-secondary` (15), `text-immigo-gray-500 dark:text-gray-400` -> `text-text-muted` (5), `hover:bg-immigo-gray-100 dark:hover:bg-gray-700` -> `hover:bg-surface-subtle` (1). Mismatched tones (e.g. `text-immigo-gray-600 dark:text-gray-400`, `bg-star-white dark:bg-gray-900`, `bg-white/70`), alpha variants, hover palette pairs and all emerald/rose/amber/blue palette pairs are left unchanged. No layout, copy, state, focus, theme, locale, RTL or accessibility-tree change.
- Files: `src/components/cards/report/{ReportScorecard,ReportDecision,ReportOutcomes,InterviewReportContent}.tsx`, `tests/governance/ui-token-baseline.json`, `PROGRESS.md`, decision log, receipt.
- Tests: lowered `ui-token-baseline.json` first (`palette` 789 -> 755, `dark` 815 -> 781) -> red `ui-token-ratchet.test.ts`; then migration -> green token ratchet, focused report card suites, full `npx vitest run src/components`, `npm run lint`, `npm run typecheck:test`, `npm run verify:governance`, `npm run build`.
- Risk: low; each swap is value-identical in light and dark (verified against `src/styles/tokens.json` and `src/index.css` CSS vars), so no rendered change; rollback is the commit.

**Red evidence kept (2026-12-28):** with baseline lowered to `palette 755` / `dark 781` before source edits, `npx vitest run tests/governance/ui-token-ratchet.test.ts` exited 1: `palette: 789 exceeds baseline 755`; `dark: 815 exceeds baseline 781` (2 failed / 5 passed).

**Green evidence (2026-12-28):** `npx vitest run tests/governance/ui-token-ratchet.test.ts` -> 7 passed; measured totals exactly `palette 755`, `dark 781` (34 palette + 34 dark removed). Focused `npx vitest run src/components/cards/report/__tests__/ReportDetails.test.tsx src/components/cards/__tests__/{InterviewReportCard,CardActionConformance,CardHost}.test.tsx` -> 4 files / 54 tests passed. Full `npx vitest run src/components` -> 66 files / 537 tests passed. `npm run lint` -> exit 0. `npm run typecheck:test` -> exit 0. `npm run verify:governance` -> exit 0 (20 specs / 161 scenarios; 19 features / 271 mappings with 12 pre-existing `uiSpecs` warnings; UI lint ratchet OK 189 files, jsx-a11y rules 6, physicalDirectionClass 2/2; 10 governance files / 60 tests). `npm run build` -> exit 0. Receipt `docs/receipts/2026-12-28-token-migration-report-cards-receipt.md`.

**Remaining token baseline:** `palette` 755, `dark` 781, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115. Remaining exact pair candidates in top-level `cards/` (50 pairs) and other components stay for later C1 units; non-exact tone mismatches need owner decision (C2/C3) before any token change.

## Token migration - top-level card components to semantic tokens (2026-12-28, C1 pixel-identical)

5-line plan:

- Feature ID: n/a (design-token ratchet, plan §5.3; protects all UI features); change class C1 (conformance); UI spec IDs `UI-TOKENS-01` (Draft generated doc), `UI-CARD-01` v1 (Approved), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved); scenarios: `UI-CARD-01` (`CRD-01`, `CRD-02`, `CRD-03`, `CRD-05` to `CRD-10`, `CRD-13` to `CRD-16`, `CRD-26`, `CRD-30`, `CRD-36` to `CRD-45`) exercised through the existing cards suites; components reused: `ActivityInProgressBanner`, `CardFrame`, `CardSkeleton`, `DailyBriefCard`, `InterviewNotStartedCard`, `ReasonChips`, `ResumeInterviewCard`, `SessionSummaryCard`, `WelcomeBackCard` unchanged, semantic token utilities only.
- Behavior: none visible. Replaces 50 exact light+dark color pairs across the nine top-level card components with semantic token utilities whose computed RGB is identical in both themes: `bg-star-white dark:bg-gray-800` -> `bg-surface-raised` (3), `bg-immigo-gray-100 dark:bg-gray-700` -> `bg-surface-subtle` (19), `hover:bg-immigo-gray-100 dark:hover:bg-gray-700` -> `hover:bg-surface-subtle` (1), `text-immigo-gray-600 dark:text-gray-300` -> `text-text-secondary` (18), `text-immigo-gray-500 dark:text-gray-400` -> `text-text-muted` (9). Non-exact pairs (`text-immigo-gray-600 dark:text-gray-200`, `text-immigo-gray-700 dark:text-gray-200`, `border-immigo-gray-200 dark:border-gray-600`, `dark:border-gray-700`, `bg-star-white dark:bg-gray-900`), alpha variants (`text-star-white/80`, `bg-white/70`) and palette pairs are left unchanged. No layout, copy, state, focus, theme, locale, RTL or accessibility-tree change.
- Files: `src/components/cards/{ActivityInProgressBanner,CardFrame,CardSkeleton,DailyBriefCard,InterviewNotStartedCard,ReasonChips,ResumeInterviewCard,SessionSummaryCard,WelcomeBackCard}.tsx`, `tests/governance/ui-token-baseline.json`, `docs/ui-spec/04-component-catalogue.md` (regenerated), `PROGRESS.md`, decision log, receipt.
- Tests: lowered `ui-token-baseline.json` first (`palette` 755 -> 705, `dark` 781 -> 731) -> red `ui-token-ratchet.test.ts`; then migration -> green token ratchet, focused cards suites, full `npx vitest run src/components`, `npm run lint`, `npm run typecheck:test`, `npm run verify:governance`, `npm run build`.
- Risk: low; each swap is value-identical in light and dark (verified against `src/styles/tokens.json` and `src/index.css` CSS vars), so no rendered change; rollback is the commit.

**Red evidence kept (2026-12-28):** with baseline lowered to `palette 705` / `dark 731` before source edits, `npx vitest run tests/governance/ui-token-ratchet.test.ts` exited 1: `palette: 755 exceeds baseline 705`; `dark: 781 exceeds baseline 731` (2 failed / 5 passed).

**Green evidence (2026-12-28):** `npx vitest run tests/governance/ui-token-ratchet.test.ts` -> 7 passed; measured totals exactly `palette 705`, `dark 731` (50 palette + 50 dark removed). Focused `npx vitest run src/components/cards` -> 14 files / 118 tests passed. Full `npx vitest run src/components` -> 66 files / 537 tests passed. `npm run lint` -> exit 0. `npm run typecheck:test` -> exit 0. `npm run verify:governance` -> exit 0 (20 specs / 161 scenarios; 19 features / 271 mappings with 12 pre-existing `uiSpecs` warnings; UI lint ratchet OK 189 files, jsx-a11y rules 6, physicalDirectionClass 2/2; 10 governance files / 60 tests). `npm run build` -> exit 0 (built in 36.70s). Receipt `docs/receipts/2026-12-28-token-migration-cards-receipt.md`. The component catalogue was regenerated (`ReportOutcomes.tsx` has-spec `no` -> `yes`) because the report-cards decision-log entry cites its name, per the generator's `has-spec` base-name rule.

**Remaining token baseline:** `palette` 705, `dark` 731, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115. Remaining exact pair candidates in other components stay for later C1 units; non-exact tone mismatches need owner decision (C2/C3) before any token change.

## Token migration - shell and panel components to semantic tokens (2026-12-28, C1 pixel-identical)

5-line plan:

- Feature ID: n/a (design-token ratchet, plan §5.3; protects all UI features); change class C1 (conformance); UI spec IDs `UI-TOKENS-01` (Draft generated doc), `UI-SHELL-01` v1 (Approved), `UI-PANEL-01` v1 (Approved), `UI-OVERLAY-01` v1 (Approved), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved); scenarios: `UI-SHELL-01` (`AUTH-04`, `HDR-01` to `HDR-04`, `LGL-01`, `MOB-01`, `THM-01`, `A11Y-02`), `UI-PANEL-01` (`LFT-01`, `LFT-07`, `RGT-01`, `RGT-05`, `RGT-07`, `CRD-33`, `CRD-34`, `A11Y-02`), `UI-OVERLAY-01` (`HDR-01` to `HDR-04`, `LFT-05`, `MOD-04` to `MOD-08`, `ONB-01`, `A11Y-01`, `CRD-42`) exercised through existing shell/panel/overlay suites; components reused: `Header`, `LeftPanel`, `CenterPanel`, `RightPanel`, `ConversationHistory`, `MobileMenuOverlay`, `HelpPopover` and the `App.tsx` shell unchanged, semantic token utilities only.
- Behavior: none visible. Replaces 74 exact light+dark color pairs across the shell and panel components with semantic token utilities whose computed RGB is identical in both themes: `bg-star-white dark:bg-gray-800` / `bg-white dark:bg-gray-800` -> `bg-surface-raised` (13), `bg-immigo-gray-100 dark:bg-gray-700` -> `bg-surface-subtle` (2), `hover:bg-immigo-gray-100 dark:hover:bg-gray-700` -> `hover:bg-surface-subtle` (8), `bg-immigo-gray-50 dark:bg-gray-900` -> `bg-surface-canvas` (3), `border-immigo-gray-200 dark:border-gray-700` -> `border-border-subtle` (13), `border-immigo-gray-300 dark:border-gray-600` -> `border-border-strong` (2), `text-immigo-gray-600 dark:text-gray-300` -> `text-text-secondary` (22), `text-immigo-gray-500 dark:text-gray-400` -> `text-text-muted` (11). Non-exact pairs (`bg-immigo-gray-50/60 dark:bg-gray-900/40`, `hover:bg-immigo-gray-50 dark:hover:bg-gray-700`, `border-immigo-gray-200 dark:border-gray-600`, `border-immigo-gray-300 dark:border-gray-700`, `text-immigo-gray-500 dark:text-gray-300`, `bg-star-white dark:bg-gray-900`), alpha variants and palette pairs are left unchanged. No layout, copy, state, focus, theme, locale, RTL or accessibility-tree change.
- Files: `src/App.tsx`, `src/components/{CenterPanel,ConversationHistory,Header,LeftPanel,MobileMenuOverlay,RightPanel}.tsx`, `src/components/help/HelpPopover.tsx`, `tests/governance/ui-token-baseline.json`, `PROGRESS.md`, decision log, receipt.
- Tests: lowered `ui-token-baseline.json` first (`palette` 705 -> 631, `dark` 731 -> 657) -> red `ui-token-ratchet.test.ts`; then migration -> green token ratchet, focused shell/panel/overlay suites, full `npx vitest run src/components`, `npm run lint`, `npm run typecheck:test`, `npm run verify:governance`, `npm run build`.
- Risk: low; each swap is value-identical in light and dark (verified against `src/styles/tokens.json` and `src/index.css` CSS vars), so no rendered change; rollback is the commit.

**Red evidence kept (2026-12-28):** with baseline lowered to `palette 631` / `dark 657` before source edits, `npx vitest run tests/governance/ui-token-ratchet.test.ts` exited 1: `palette: 705 exceeds baseline 631`; `dark: 731 exceeds baseline 657` (2 failed / 5 passed).

**Green evidence (2026-12-28):** `npx vitest run tests/governance/ui-token-ratchet.test.ts` -> 7 passed; measured totals exactly `palette 631`, `dark 657` (74 palette + 74 dark removed). Focused `npx vitest run` on `App.cardCharacterization`, `CenterPanel`, `ConversationHistory`, `Header`, `MobileMenuOverlay`, `PanelHeaders`, `RightPanel`, `HelpPopover*` (6 suites) -> 12 files / 156 tests passed. Full `npx vitest run src/components` -> 66 files / 537 tests passed. `npm run lint` -> exit 0. `npm run typecheck:test` -> exit 0. `npm run verify:governance` -> exit 0 (20 specs / 161 scenarios; 19 features / 271 mappings with 12 pre-existing `uiSpecs` warnings; UI lint ratchet OK 189 files, jsx-a11y rules 6, physicalDirectionClass 2/2; 10 governance files / 60 tests). `npm run build` -> exit 0. Receipt `docs/receipts/2026-12-28-token-migration-shell-panels-receipt.md`.

**Remaining token baseline:** `palette` 631, `dark` 657, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115. Remaining exact pair candidates in modals/overlays/settings, charts/reports and primitives stay for later C1 units; non-exact tone mismatches need owner decision (C2/C3) before any token change.

## Token migration - modals, overlays and settings to semantic tokens (2026-12-28, C1 pixel-identical)

5-line plan:

- Feature ID: n/a (design-token ratchet, plan §5.3; protects all UI features); change class C1 (conformance); UI spec IDs `UI-TOKENS-01` (Draft generated doc), `UI-OVERLAY-01` v1 (Approved), `UI-FORM-01` v1 (Approved), `UI-COMPOSER-01` v1 (Approved), `UI-PANEL-01` v1 (Approved), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved); scenarios: `UI-OVERLAY-01` (`HDR-01` to `HDR-04`, `LFT-05`, `MOD-04` to `MOD-08`, `ONB-01`, `A11Y-01`, `CRD-42`), `UI-FORM-01` (`AUTH-01` to `AUTH-03`, `MOD-01` to `MOD-03`, `MOD-09`, `RGT-07`, `RGT-10`, `A11Y-03`), `UI-COMPOSER-01` (`CTR-01` to `CTR-04`, `CTR-11`, `CTR-12`, `PRC-06`, `CRD-22`, `CRD-24`, `CRD-42`, `MOD-08`) exercised through existing modal/settings/activity suites; components reused: `ApplicationSettingsModal`, `NotificationsPanel`, `HelpSupportModal`, `AudioDeviceSettings`, `InviteFriendsModal`, `FocusAreaCombobox`, `SubscriptionModal`, `ActivityExitDialog`, `EndedComposer`, `EnglishStageActions`, `Button`, `FontSizeSelector` unchanged, semantic token utilities only.
- Behavior: none visible. Replaces 92 exact light+dark color pairs across the modal/overlay/settings components with semantic token utilities whose computed RGB is identical in both themes: `bg-star-white`/`bg-white dark:bg-gray-800` -> `bg-surface-raised` (14), `bg-immigo-gray-100 dark:bg-gray-700` -> `bg-surface-subtle` (9), `hover:bg-immigo-gray-100 dark:hover:bg-gray-700` -> `hover:bg-surface-subtle` (10), `border-immigo-gray-200 dark:border-gray-700` -> `border-border-subtle` (25), `border-immigo-gray-300 dark:border-gray-600` -> `border-border-strong` (14), `text-immigo-gray-600 dark:text-gray-300` -> `text-text-secondary` (16), `text-immigo-gray-500 dark:text-gray-400` -> `text-text-muted` (4). Non-exact pairs (`bg-star-white dark:bg-gray-700`, `bg-star-white dark:bg-gray-900`, `bg-immigo-gray-50 dark:bg-gray-800`, `hover:bg-immigo-gray-50 dark:hover:bg-gray-700`, `border-immigo-gray-200 dark:border-gray-600`, `dark:border-gray-600`, `text-immigo-gray-600/700 dark:text-gray-400`, `text-immigo-gray-700 dark:text-gray-300`), alpha variants (`dark:bg-gray-900/40`, `dark:hover:bg-gray-700/50`, `dark:bg-gray-700` with `bg-star-white`) and palette pairs are left unchanged. No layout, copy, state, focus, theme, locale, RTL or accessibility-tree change.
- Files: `src/components/{ApplicationSettingsModal,AudioDeviceSettings,FocusAreaCombobox,FontSizeSelector,HelpSupportModal,InviteFriendsModal,NotificationsPanel,SubscriptionModal}.tsx`, `src/components/activity/{ActivityExitDialog,EndedComposer}.tsx`, `src/components/english/EnglishStageActions.tsx`, `src/components/ui/{Button.tsx,__tests__/Button.test.tsx}`, `tests/governance/ui-token-baseline.json`, `docs/ui-spec/04-component-catalogue.md` (regenerated), `PROGRESS.md`, decision log, receipt.
- Tests: lowered `ui-token-baseline.json` first (`palette` 631 -> 539, `dark` 657 -> 565) -> red `ui-token-ratchet.test.ts`; after migration update `Button.test.tsx` class assertions to the semantic utilities (it had asserted the old palette classes; behavior unchanged), then green token ratchet, focused modal/settings/activity suites, full `npx vitest run src/components`, `npm run lint`, `npm run typecheck:test`, `npm run verify:governance`, `npm run build`.
- Risk: low; each swap is value-identical in light and dark (verified against `src/styles/tokens.json` and `src/index.css` CSS vars), so no rendered change; rollback is the commit.

**Red evidence kept (2026-12-28):** with baseline lowered to `palette 539` / `dark 565` before source edits, `npx vitest run tests/governance/ui-token-ratchet.test.ts` exited 1: `palette: 631 exceeds baseline 539`; `dark: 657 exceeds baseline 565` (2 failed / 5 passed). After source migration and before updating `Button.test.tsx`, `npx vitest run` on the focused suites failed 2 tests in `Button.test.tsx` (`secondary has bg-star-white`, `tertiary has bg-immigo-gray-100`) because the primitive test asserted the old palette class names; the assertions were updated to `bg-surface-raised` / `bg-surface-subtle` (no behavior change) and rerun green.

**Green evidence (2026-12-28):** `npx vitest run tests/governance/ui-token-ratchet.test.ts` -> 7 passed; measured totals exactly `palette 539`, `dark 565` (92 palette + 92 dark removed). Focused modal/settings/activity/primitive suites (`ApplicationSettingsModal`, `AccountSettingsPage`, `FocusAreaCombobox`, `FontSizeSelector`, `HelpSupportModal`, `RtlOverlays`, `ConversationHub`, `activity/ActivitySurfaces`, `activity/ActivityExitButton`, `english/EnglishStageActions`, `ui/Button`, `useNotifications`) -> 12 files / 79 tests passed after the `Button.test.tsx` update (77 passed / 2 failed before). Full `npx vitest run src/components` -> 66 files / 537 tests passed. `npm run lint` -> exit 0. `npm run typecheck:test` -> exit 0. `npm run verify:governance` -> exit 0 (20 specs / 161 scenarios; 19 features / 271 mappings with 12 pre-existing `uiSpecs` warnings; UI lint ratchet OK 189 files, jsx-a11y rules 6, physicalDirectionClass 2/2; 10 governance files / 60 tests). `npm run build` -> exit 0. Receipt `docs/receipts/2026-12-28-token-migration-modals-settings-receipt.md`. The generated component catalogue was regenerated (`AudioDeviceSettings.tsx` and `EnglishStageActions.tsx` has-spec `no` -> `yes`) because the decision log cites their names, per the generator's `has-spec` base-name rule.

**Remaining token baseline:** `palette` 539, `dark` 565, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115. Remaining exact pair candidates in charts/reports/panels/primitives stay for later C1 units; non-exact tone mismatches need owner decision (C2/C3) before any token change.

## Token migration - charts, reports and panels to semantic tokens (2026-12-28, C1 pixel-identical)

5-line plan:

- Feature ID: n/a (design-token ratchet, plan §5.3; protects all UI features); change class C1 (conformance); UI spec IDs `UI-TOKENS-01` (Draft generated doc), `UI-ANALYTICS-01` v1 (Approved), `UI-CARD-01` v1 (Approved), `UI-PANEL-01` v1 (Approved), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved); scenarios: `UI-ANALYTICS-01` (`LFT-01` to `LFT-05`, `RGT-01`, `RGT-04`, `RGT-08`, `THM-01`, `I18N-03`), `UI-CARD-01` chart surfaces, `UI-PANEL-01` (`LFT-01`, `LFT-07`, `RGT-01`, `RGT-05`, `RGT-07`, `CRD-33`, `CRD-34`, `A11Y-02`) exercised through existing charts/reports/panels suites; components reused: `ProgressCharts`, `SegmentBar`, `PanelSubsection`, `PanelStack`, `ReportFactsView`, `reportFactsSections` unchanged, semantic token utilities only.
- Behavior: none visible. Replaces 23 exact light+dark color pairs across the charts/reports/panels components with semantic token utilities whose computed RGB is identical in both themes: `bg-star-white dark:bg-gray-800` -> `bg-surface-raised` (3), `bg-immigo-gray-100 dark:bg-gray-700` -> `bg-surface-subtle` (3), `border-immigo-gray-200 dark:border-gray-700` -> `border-border-subtle` (8), `border-immigo-gray-300 dark:border-gray-600` -> `border-border-strong` (1), `text-immigo-gray-600 dark:text-gray-300` -> `text-text-secondary` (6), `text-immigo-gray-500 dark:text-gray-400` -> `text-text-muted` (2). Non-exact pairs (`bg-immigo-gray-50 dark:bg-gray-800`, `dark:border-gray-600`, `text-immigo-gray-700 dark:text-gray-300`, `bg-art-blue-*`, `text-art-red-*`, `text-emerald-*`) and alpha variants are left unchanged. No layout, copy, state, focus, theme, locale, RTL or accessibility-tree change.
- Files: `src/components/charts/{ProgressCharts,SegmentBar}.tsx`, `src/components/panels/{PanelSubsection,PanelStack}.tsx`, `src/components/reports/{ReportFactsView,reportFactsSections}.tsx`, `src/components/panels/__tests__/{PanelSection,PanelSpacing}.test.tsx` (assertion update only), `tests/governance/ui-token-baseline.json`, `PROGRESS.md`, decision log, receipt.
- Tests: lowered `ui-token-baseline.json` first (`palette` 539 -> 516, `dark` 565 -> 542) -> red `ui-token-ratchet.test.ts`; after migration updated `PanelSection.test.tsx` and `PanelSpacing.test.tsx` assertions from `bg-star-white` to `bg-surface-raised` (behavior unchanged); then green token ratchet, focused charts/reports/panels suites, full `npx vitest run src/components`, `npm run lint`, `npm run typecheck:test`, `npm run verify:governance`, `npm run build`.
- Risk: low; each swap is value-identical in light and dark (verified against `src/styles/tokens.json` and `src/index.css` CSS vars), so no rendered change; rollback is the commit.

**Red evidence kept (2026-12-28):** with baseline lowered to `palette 516` / `dark 542` before source edits, `npx vitest run tests/governance/ui-token-ratchet.test.ts` exited 1: `palette: 539 exceeds baseline 516`; `dark: 565 exceeds baseline 542` (2 failed / 5 passed). After source migration, focused run failed 2 tests (`PanelSection.test.tsx`, `PanelSpacing.test.tsx`) asserting `bg-star-white`; assertions updated to `bg-surface-raised` and rerun green.

**Green evidence (2026-12-28):** `npx vitest run tests/governance/ui-token-ratchet.test.ts` -> 7 passed; measured totals exactly `palette 516`, `dark 542` (23 palette + 23 dark removed). Focused `npx vitest run` on charts/reports/panels suites (`ProgressCharts`, `ProgressCharts.interaction`, `SegmentBar`, `PanelDisclosurePreview`, `PanelSection`, `PanelStack`, `PanelSpacing`, `ReportArchive`) -> 8 files / 43 tests passed. Full `npx vitest run src/components` -> 66 files / 537 tests passed. `npm run lint` -> exit 0. `npm run typecheck:test` -> exit 0. `npm run verify:governance` -> exit 0 (20 specs / 161 scenarios; 19 features / 271 mappings with 12 pre-existing `uiSpecs` warnings; UI lint ratchet OK 189 files, jsx-a11y rules 6, physicalDirectionClass 2/2; 10 governance files / 60 tests). `npm run build` -> exit 0. Receipt `docs/receipts/2026-12-28-token-migration-charts-reports-panels-receipt.md`.

**Remaining token baseline:** `palette` 516, `dark` 542, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115. All exact light+dark palette/`immigo-gray` pairs identified by the scanner across `src/` have now been migrated; only non-exact tone mismatches, alpha variants and palette pairs remain (owner-gated C2/C3). Token migration burn-down is complete.

## Lint ratchet burn-down - interactive-supports-focus (radiogroup/menu focusability) (2026-12-29, lint/governance only)

5-line plan:

- Feature ID: n/a (governance ratchet N-09; protects all UI features); change class C1 (conformance), UI spec IDs `UI-A11Y-01` (v1, Approved) and `UI-FORM-01` (v1, Approved); scenarios: existing settings/onboarding/language-selector suites, no behavior change; components reused: native `<div>` radiogroup/menu containers only, no component or token added.
- Behavior: none user-visible for mouse/touch. Adds `tabIndex={0}` to 7 containers that act as keyboard option groups/menus but were not reachable by Tab: theme/font/mic-mode/barge-in radiogroups in `ApplicationSettingsModal.tsx` (4), the language menu in `LanguageSelector.tsx` (1), the learning-mode radiogroup in `onboarding/LearningModeStep.tsx` (1), and the profile-question radiogroup in `onboarding/ProfileQuestion.tsx` (1). Keyboard users now Tab to each container then arrow through options; screen readers and announced labels are unchanged; no colors, spacing, layout, theme, locale or RTL change.
- Files: `src/components/ApplicationSettingsModal.tsx` (4), `src/components/LanguageSelector.tsx` (1), `src/components/onboarding/LearningModeStep.tsx` (1), `src/components/onboarding/ProfileQuestion.tsx` (1), `eslint.config.js` (enable rule), `tests/governance/ui-lint-baseline.json` (remove rule), `PROGRESS.md`, decision log, receipt.
- Tests: `node scripts/check-ui-lint-ratchet.mjs` (red with rule enabled and baseline still counting, green after removing rule from baseline), `npm run lint`, `npm run typecheck:test`, `npx vitest run src/components`, `npm run verify:governance`.
- Risk: low; adds keyboard reachability to containers that already announce their purpose via `aria-label`; rollback is the commit.

**Red evidence kept (2026-12-29):** with `interactive-supports-focus` enabled in `eslint.config.js` and still counted in the baseline (7 allowed), `npx eslint src` failed on 7 radiogroup/menu containers; `node scripts/check-ui-lint-ratchet.mjs` also reported a rule-set mismatch until the rule was removed from the baseline. Removed the rule from `tests/governance/ui-lint-baseline.json` -> ratchet OK.

**Green evidence (2026-12-29):** `npx eslint src` -> exit 0 with `interactive-supports-focus` enabled (0 violations). `node scripts/check-ui-lint-ratchet.mjs` -> `UI lint ratchet OK (189 files; jsx-a11y rules 5; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).` `npm run typecheck:test` -> exit 0. `npx vitest run src/components` -> 66 files / 537 tests passed. `npm run verify:governance` -> exit 0. `npm run build` -> exit 0. Receipt `docs/receipts/2026-12-29-lint-ratchet-interactive-supports-focus-receipt.md`.

**Remaining ratchet baseline:** jsx-a11y 24 across 5 rules (`no-noninteractive-tabindex` 1, `click-events-have-key-events` 9, `no-noninteractive-element-interactions` 9, `label-has-associated-control` 2, `no-static-element-interactions` 3), `windowConfirm` 1 (`RightPanel.tsx:520`), `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`); visible or behavior/RTL-affecting fixes remain gated by §19.2.

## Lint ratchet burn-down - no-noninteractive-tabindex (Footer disclaimer exception) (2026-12-29, lint/config only)

5-line plan:

- Feature ID: n/a (governance ratchet N-09; protects all UI features); change class C1 (conformance), UI spec IDs `UI-A11Y-01` (v1, Approved) and `UI-SHELL-01` (v1, Approved); scenarios `LGL-01`, `A11Y-02`, existing Footer tests; components reused: `Footer` unchanged, no component or token added.
- Behavior: none user-visible. Keeps the Footer disclaimer `<p tabIndex={0}>` focusable and its focus/hover marquee intact per `UI-SHELL-01`; instead of removing the deliberate keyboard affordance, configures `jsx-a11y/no-noninteractive-tabindex` with `tags: ['p']` (owner-approved 2026-12-29, option 1) so a focusable `<p>` passes while any other non-interactive element with positive tabindex still fails. No change to markup, styles, announcements, copy, theme, locale or RTL.
- Files: `eslint.config.js` (enable rule with `<p>` exception), `eslint.a11y.config.js` (keep same exception for the ratchet scan), `tests/governance/ui-lint-baseline.json` (remove rule), `PROGRESS.md`, decision log, receipt.
- Tests: `npx eslint src` (red at `Footer.tsx:66`, green with the `<p>` exception), `node scripts/check-ui-lint-ratchet.mjs`, `npm run typecheck:test`, `npx vitest run src/components/__tests__/Footer.test.tsx`, full `npx vitest run src/components`, `npm run verify:governance`, `npm run build`.
- Risk: low; exception is narrowly scoped to `<p>` elements and documented in both lint configs; rollback is the commit.

**Red evidence kept (2026-12-29):** enabling `jsx-a11y/no-noninteractive-tabindex` at `error` with default options and running `npx eslint src` failed at `Footer.tsx:66:11` (`tabIndex` should only be declared on interactive elements). After adding the documented `tags: ['p']` exception and removing the rule from the baseline -> green.

**Green evidence (2026-12-29):** `npx eslint src` -> exit 0; `node scripts/check-ui-lint-ratchet.mjs` -> `UI lint ratchet OK (189 files; jsx-a11y rules 4; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).`; `npm run typecheck:test` -> exit 0; `npx vitest run src/components/__tests__/Footer.test.tsx` -> 8 passed; `npm run verify:governance` -> exit 0 (10 governance files / 60 tests); full `npx vitest run src/components` and `npm run build` recorded in receipt. Receipt `docs/receipts/2026-12-29-lint-ratchet-footer-disclaimer-tabindex-receipt.md`.

**Remaining ratchet baseline:** jsx-a11y 23 across 4 rules (`click-events-have-key-events` 9, `no-noninteractive-element-interactions` 9, `label-has-associated-control` 2, `no-static-element-interactions` 3), `windowConfirm` 1 (`RightPanel.tsx:520`), `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`); visible or behavior/RTL-affecting fixes remain gated by §19.2.

## Lint ratchet burn-down - modal backdrop clicks and Interview report Escape handler (2026-12-29, behavior-preserving)

5-line plan:

- Feature ID: n/a (governance ratchet N-09; protects all UI features); change class C1 (conformance), UI spec IDs `UI-OVERLAY-01` (v1, Approved), `UI-HELP` (`UI-SHELL-01` v1, Approved), `UI-REPORTS` (`UI-ANALYTICS-01` v1, Approved), `UI-CARD-01` (v1, Approved); scenarios `MOD-04`–`MOD-08`, `HDR-01`–`HDR-04`, `LFT-05`, `RGT-05`, `CRD-33`, `CRD-34`, `CRD-42`, `A11Y-01`, `A11Y-02`; components reused: existing modal/panel/backdrop markup, no component or token added.
- Behavior: none user-visible. Eight backdrop/panel click handlers now close only when the click target is the backdrop itself (`event.target === event.currentTarget`), removing the inner panels' `stopPropagation` click handlers (Help & Support, Invite Friends, Mobile menu, Notifications, Right Panel unfinished-interview dialog, Subscription, Help popover mobile sheet, Progress report viewer). Progress report viewer moves `role="dialog"`, `aria-modal` and `aria-labelledby` from the outer fixed wrapper to the inner panel section; the wrapper becomes `role="presentation"`. Interview report card keeps the same guarded Escape behavior via a native `keydown` listener on its section ref instead of inline JSX `onKeyDown`. Clicking inside a panel still does nothing; clicking the dimmed backdrop still closes; Escape still closes. No visual, copy, focus, layout, theme, locale or RTL change.
- Files: `src/components/{HelpSupportModal,InviteFriendsModal,MobileMenuOverlay,NotificationsPanel,RightPanel,SubscriptionModal}.tsx`, `src/components/help/HelpPopover.tsx`, `src/components/reports/ProgressReportViewer.tsx`, `src/components/cards/report/InterviewReportContent.tsx`, `eslint.config.js` (remove two rules from ratchet override so recommended config enforces them), `tests/governance/ui-lint-baseline.json` (remove two rules; `no-static-element-interactions` 3 -> 2), `PROGRESS.md`, decision log, receipt.
- Tests: `npx eslint src` (0 violations with the rules enforced), `node scripts/check-ui-lint-ratchet.mjs`, `npm run typecheck:test`, focused 11 component test files / 105 tests, full `npx vitest run src/components`, `npm run verify:governance`, `npm run build`.
- Risk: low; behavior-preserving click/keyboard wiring and role relocation between wrapper and panel, covered by existing modal, RTL overlay, report viewer and report card suites; rollback is the commit.

**Red evidence kept (2026-12-29):** before the edits, the `eslint.a11y.config.js` scan reported `click-events-have-key-events: 9`, `no-noninteractive-element-interactions: 9`, `no-static-element-interactions: 3` at the 9 listed sites (HelpSupportModal 157, InviteFriendsModal 194, MobileMenuOverlay 57, NotificationsPanel 95, RightPanel 1088, SubscriptionModal 29, HelpPopover 263, ProgressReportViewer 82/90, InterviewReportContent 209). After the edits the enforced rules report 0 and the baseline drops to 2 static + 2 label.

**Green evidence (2026-12-29):** `npx eslint src` -> exit 0; `node scripts/check-ui-lint-ratchet.mjs` -> `UI lint ratchet OK (189 files; jsx-a11y rules 2; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).`; `npm run typecheck:test` -> exit 0; focused suites 11 files / 105 tests passed; full `npx vitest run src/components` and `npm run build` recorded in receipt. Receipt `docs/receipts/2026-12-29-lint-ratchet-modal-backdrop-clicks-receipt.md`.

**Remaining ratchet baseline:** jsx-a11y 4 across 2 rules (`label-has-associated-control` 2, `no-static-element-interactions` 2), `windowConfirm` 1 (`RightPanel.tsx:520`), `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`); visible or behavior/RTL-affecting fixes remain gated by §19.2.

## Lint ratchet burn-down - label-has-associated-control (depth-3 wrapped labels) (2026-12-29, lint/governance only)

5-line plan:

- Feature ID: n/a (governance ratchet N-09; protects all UI features); change class C1 (conformance), UI spec IDs `UI-A11Y-01` (v1, Approved) and `UI-OVERLAY-01` (v1, Approved); scenarios `MOD-04`–`MOD-08`, `LFT-05`, `RGT-07`, `A11Y-01`, `A11Y-03`, existing Help & Support and Right Panel suites; components reused: existing wrapping labels unchanged, no component or token added.
- Behavior: none user-visible. Both flagged labels already wrap their checkbox/radio input and visible text correctly (Help & Support "Share diagnostics" checkbox at `HelpSupportModal.tsx:317`, Right Panel learning-mode radio cards at `RightPanel.tsx:728`), but their text sits one wrapper level deeper than the rule default scans. Owner-approved option 1 configures `jsx-a11y/label-has-associated-control` with `{ depth: 3 }` in `eslint.config.js` and mirrors the option in `eslint.a11y.config.js`, then removes the rule from the baseline. No component, markup, copy, announcement, focus, theme, locale, RTL or visual change.
- Files: `eslint.config.js` (enable rule with depth 3), `eslint.a11y.config.js` (mirror depth-3 option for the ratchet scan), `tests/governance/ui-lint-baseline.json` (remove rule), `PROGRESS.md`, decision log, receipt.
- Tests: `npx eslint src` (red at default depth 2 on `HelpSupportModal.tsx:317` and `RightPanel.tsx:728`; green with depth 3), `node scripts/check-ui-lint-ratchet.mjs`, `npm run typecheck:test`, full `npx vitest run src/components` (no component code changed; run per unit pattern), `npm run verify:governance`, `npm run build`.
- Risk: low; configuration-only change with the rule still enabled for labels lacking a control or accessible text inside 3 levels; rollback is the commit.

**Red evidence kept (2026-12-29):** enabling `jsx-a11y/label-has-associated-control` at `error` with the default depth of 2 and running `npx eslint src` failed with 2 errors: `src/components/HelpSupportModal.tsx:317:17` and `src/components/RightPanel.tsx:728:21` — `A form label must have accessible text` (`jsx-a11y/label-has-associated-control`). With `{ depth: 3 }` and the rule removed from the baseline, `npx eslint src` exits 0 and the ratchet passes.

**Green evidence (2026-12-29):** `npx eslint src` -> exit 0; `node scripts/check-ui-lint-ratchet.mjs` -> `UI lint ratchet OK (189 files; jsx-a11y rules 1; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).`; `npm run typecheck:test` -> exit 0; `npm run verify:governance` -> exit 0 (design tokens/catalogue/traceability up to date; 19 features / 271 test mappings + 12 pre-existing `uiSpecs` warnings; skipped tests and agent docs OK; UI lint ratchet OK; 10 governance files / 60 tests passed); full `npx vitest run src/components` and `npm run build` recorded in receipt. Receipt `docs/receipts/2026-12-29-lint-ratchet-label-depth-receipt.md`.

**Remaining ratchet baseline:** jsx-a11y 2 across 1 rule (`no-static-element-interactions` 2: `activity/ActivityExitDialog.tsx:48`, `cards/CardStage.tsx:101`), `windowConfirm` 1 (`RightPanel.tsx:520`), `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`); visible or behavior/RTL-affecting fixes remain gated by §19.2.

## Lint ratchet burn-down - no-static-element-interactions (backdrop role and CardStage Escape listener) (2026-12-29, behavior-preserving)

5-line plan:

- Feature ID: n/a (governance ratchet N-09; protects all UI features); change class C1 (conformance), UI spec IDs `UI-OVERLAY-01`, `UI-COMPOSER-01`, `UI-CARD-01` and `UI-A11Y-01` (all v1, Approved); scenarios `MOD-08`, `CTR-11`, `CTR-12`, `CRD-42`, `A11Y-01`, exercised through the existing activity/card-stage suites; components reused: `ActivityExitDialog`, `CardStage` unchanged visually, no component or token added.
- Behavior: none user-visible. Add `role="presentation"` to the exit dialog's dimmed backdrop (same pattern as the other overlays), keeping the same `onMouseDown` target check and busy guard. Move `CardStage`'s same guarded Escape handler from JSX `onKeyDown` to a native `keydown` listener on the same stage `<section>` ref (same approach as the Interview report card in the previous item). Backdrop clicks still cancel unless busy; Escape still dismisses only when `onDismiss` is provided; focus, layout, announcements, theme, locale and RTL unchanged.
- Files: `src/components/activity/ActivityExitDialog.tsx`, `src/components/cards/CardStage.tsx`, `eslint.config.js` (remove the last ratchet override so the recommended `no-static-element-interactions` rule enforces), `tests/governance/ui-lint-baseline.json` (remove the rule; jsx-a11y baseline now empty), `PROGRESS.md`, decision log, receipt.
- Tests: `npx eslint src` (red at the two listed sites, green after edits), `node scripts/check-ui-lint-ratchet.mjs`, `npm run typecheck:test`, focused `ActivitySurfaces` + `CardStage` suites (2 files / 19 tests), full `npx vitest run src/components`, `npm run verify:governance`, `npm run build`.
- Risk: low; behavior-preserving handler and role changes covered by existing tests; rollback is the commit.

**Red evidence kept (2026-12-29):** with `no-static-element-interactions` enforced and still counted in the baseline, `npx eslint src` failed with 2 errors: `ActivityExitDialog.tsx:48:5` and `CardStage.tsx:101:7` ("Avoid non-native interactive elements..."). After the edits and removing the rule from the baseline, `npx eslint src` exits 0 and the ratchet reports `jsx-a11y rules 0`.

**Green evidence (2026-12-29):** `npx eslint src` -> exit 0; `node scripts/check-ui-lint-ratchet.mjs` -> `UI lint ratchet OK (189 files; jsx-a11y rules 0; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).`; `npm run typecheck:test` -> exit 0; focused `npx vitest run src/components/activity/__tests__/ActivitySurfaces.test.tsx src/components/cards/__tests__/CardStage.test.tsx` -> 2 files / 19 tests passed; `npm run verify:governance` -> exit 0 (10 governance files / 60 tests); full `npx vitest run src/components` and `npm run build` recorded in receipt. Receipt `docs/receipts/2026-12-29-lint-ratchet-static-interactions-receipt.md`.

**Remaining ratchet baseline:** jsx-a11y 0 across 0 rules; `windowConfirm` 1 (`RightPanel.tsx:520`), `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`); visible or behavior/RTL-affecting fixes remain gated by §19.2.

## Lint ratchet burn-down - window.confirm replaced by inline clear confirmation on collapsed RightPanel (2026-12-29, owner-approved visible flow)

5-line plan:

- Feature ID: n/a (governance ratchet N-09; protects F-01/F-10 UI); change class C1 (conformance), UI spec IDs `UI-OVERLAY-01` (v1, Approved) and `UI-A11Y-01` (v1, Approved); scenarios `LFT-05`, `A11Y-01`, existing RightPanel/RTL overlay suites; components reused: the existing `RightPanel` inline clear-confirmation `role="group"` and existing copy (`clearConfirmTitle`, `clearConfirmMessage`, `confirmClear`, `cancel`) in all 4 locales; no component, copy or token added.
- Behavior (owner-approved option 1): clicking the Clear trash icon on the collapsed right rail now expands the RightPanel and opens the existing in-panel red confirmation group instead of the browser's native `window.confirm` popup. Confirming clears as before; Cancel/Escape closes the group and returns focus to the Clear button; the empty-conversation and request-in-flight disabled states are unchanged. Expanded panel behavior and copy are unchanged; the existing Cancel focus return now runs after the Clear button re-mounts.
- Files: `src/components/RightPanel.tsx`, `tests/governance/ui-lint-baseline.json` (`windowConfirm` 1 -> 0), `src/components/__tests__/RightPanel.test.tsx` (2 tests added for collapsed clear flow and focus return), `PROGRESS.md`, decision log, receipt.
- Tests: `npx vitest run src/components/__tests__/RightPanel.test.tsx -t "collapsed clear confirmation"` red before the fix; then `npx eslint src`, `node scripts/check-ui-lint-ratchet.mjs`, `npm run typecheck:test`, focused RightPanel + PanelHeaders + RtlOverlays suites, full `npx vitest run src/components`, `npm run verify:governance`, `npm run build`.
- Risk: low; reuses the already-approved inline confirmation and copy, covered by new and existing tests; visible change is the panel expanding instead of a browser popup; rollback is the commit.

**Red evidence kept (2026-12-29):** the 2 new tests in `RightPanel.test.tsx` failed before the fix: the collapsed Clear click did not call `onToggleCollapse` (it called `window.confirm`), and the expanded inline confirmation never appeared after expanding.

**Green evidence (2026-12-29):** `npx eslint src` -> exit 0; `node scripts/check-ui-lint-ratchet.mjs` -> `UI lint ratchet OK (189 files; jsx-a11y rules 0; buttonNoType 0/0; windowConfirm 0/0; windowAlert 0/0; physicalDirectionClass 2/2).`; `npm run typecheck:test` -> exit 0; focused `RightPanel`, `PanelHeaders`, `RtlOverlays` -> 3 files / 65 tests passed; `npm run verify:governance` -> exit 0 (10 governance files / 60 tests); full `npx vitest run src/components` and `npm run build` recorded in receipt. Receipt `docs/receipts/2026-12-29-lint-ratchet-window-confirm-receipt.md`.

**Remaining ratchet baseline:** jsx-a11y 0 across 0 rules; `windowConfirm` 0; `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`); visible or behavior/RTL-affecting fixes remain gated by §19.2.

## Lint ratchet burn-down - physicalDirectionClass (logical direction classes) (2026-12-29, owner-approved RTL fix)

5-line plan:

- Feature ID: n/a (governance ratchet N-09; protects all UI features); change class C1 (conformance), UI spec IDs `UI-DIR-01` (v1, Approved), `UI-COMPOSER-01` (v1, Approved), `UI-PRIM-01` (Draft) and `UI-A11Y-01` (v1, Approved); scenarios `I18N-02`, `I18N-03`, `I18N-04`, `CTR-01`, `CRD-42`, `A11Y-01` exercised through direction/gallery/Button suites; components reused: `ChatInput` (gallery-only) and `Button`; no component, copy or token added.
- Behavior: none visible in LTR. `ChatInput` swaps `pr-14` -> `pe-14` and its paired send button `right-3` -> `end-3`; `Button` busy spinner swaps `border-r-transparent` -> `border-e-transparent`. In RTL the gallery composer send button and text padding mirror to the trailing (left) edge and the reduced-motion spinner gap mirrors; spinning spinner and all LTR rendering are unchanged.
- Files: `src/components/ChatInput.tsx`, `src/components/ui/Button.tsx`, `src/components/ui/__tests__/Button.test.tsx` (spinner logical-class assertion), `tests/governance/ui-lint-baseline.json` (`physicalDirectionClass` 2 -> 0), `docs/ui-spec/specs/primitives.md` (Draft busy-spinner recipe), `docs/ui-spec/specs/composer-activity.md` (Geometry/Direction notes), `PROGRESS.md`, decision log, receipt.
- Tests: lowered baseline first -> ratchet red; after edits `npx eslint src`, `node scripts/check-ui-lint-ratchet.mjs`, `npm run typecheck:test`, focused `Button.test.tsx` + `ui-direction-contract.test.ts` + `ui-gallery.test.ts`, full `npx vitest run src/components`, `npm run verify:governance`, `npm run build`.
- Risk: low; logical utilities are value-identical in LTR and satisfy `UI-DIR-01`; rollback is the commit.

**Red evidence kept (2026-12-29):** with the baseline lowered to `physicalDirectionClass: 0` before any source edits, `node scripts/check-ui-lint-ratchet.mjs` failed: `physicalDirectionClass: 2 exceeds baseline 0. Use logical properties (ms/me/ps/pe/start/end/text-start/text-end/border-s/border-e)...` (exit 1).

**Green evidence (2026-12-29):** `npx eslint src` -> exit 0; `node scripts/check-ui-lint-ratchet.mjs` -> `UI lint ratchet OK (189 files; jsx-a11y rules 0; buttonNoType 0/0; windowConfirm 0/0; windowAlert 0/0; physicalDirectionClass 0/0).`; `npm run typecheck:test` -> exit 0; focused `Button.test.tsx` (12 tests), `ui-direction-contract.test.ts` (3 tests), `ui-gallery.test.ts` (7 tests) -> 3 files / 22 tests passed; `npm run verify:governance` -> exit 0 (10 governance files / 60 tests); full `npx vitest run src/components` and `npm run build` recorded in receipt. Receipt `docs/receipts/2026-12-29-lint-ratchet-physical-direction-receipt.md`.

**Remaining ratchet baseline:** all tracked rules at 0 — jsx-a11y 0 across 0 rules, `buttonNoType` 0, `windowConfirm` 0, `windowAlert` 0, `physicalDirectionClass` 0. No ratcheted violations remain.

## Constraints reminder

- Never push/merge; never touch `main`; local Supabase only.
- Do not touch the owner's `playwright-report/`; run Playwright with `--reporter=line --output=test-results/phase0a`.
- Shell env has hosted Supabase values; always source `.env.e2e` before Playwright: `set -a; . ./.env.e2e; set +a; E2E_BASE_URL=http://localhost:3000 npx playwright test ...`.
- Local dev server (port 3000) and Supabase (127.0.0.1:55321) were already running; do not stop or restart them.
