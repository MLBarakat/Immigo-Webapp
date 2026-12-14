# PR-D — Left panel (Performance/Reports) and Right panel (Next Step + weekly goal)

**Branch:** `dev` (started after PR-C `c19f556`)
**Date:** 2026-12-13
**Status:** PR-D is complete. Left panel removes the saved-focus block, the Interview Simulation start link/button, and the Bank journey "By area" link; it replaces collapsed preview with coverage details state and adds the Activity calendar strip. Right panel renders the Recommended Next Step card (preview == settings PATCH via shared pure helper, up to 2 reason chips, ≤2 Or rows, busy/inline error/Retry) plus the weekly-goal education block driven by server `pacing.explain`. No database, schema, engine, or API contract changes.

## What is done

| Task | State |
|---|---|
| LeftPanel: removed saved-focus block/dialog/state/props and App call sites (`canApplySavedFocus`/`onApplySavedFocus`) | done |
| LeftPanel: removed simulations Start link/button and `onStartSimulation` chain | done |
| LeftPanel: removed Bank journey "By area"/`onOpenCoverage` | done |
| LeftPanel: removed Activity report footer/`onOpenReport` | done |
| LeftPanel: `onStartSimulation` prop renamed to `onStartPractice` (report viewer CTA preserved, deviation noted below) | done |
| LeftPanel: `CategoryMastery` reworked with `detailsOpen`/`onToggleDetails`; `left.questionMastery.details` added to `LAYOUT_SECTION_KEYS` | done |
| LeftPanel: new `ActivityCalendar` presentational strip + `deriveActivityStreak` moved to `src/utils/activityCalendar.ts` | done |
| RightPanel: Next Step card (kicker/title, mode/focus/time chips, one-line reason, preview with `data-preview-keys`, set-size row `data-preview-source="nextSet"`, ≤2 reason chips, full-width CTA with spinner/busy, inline error + Retry, ≤2 secondary Or rows) | done |
| RightPanel: weekly-goal education from `pacing.explain` (suggested, why/whyDefault, today line, 3-step details, footnote; default-target fallback; absent `explain` one-line fallback) | done |
| RightPanel: `READINESS_*` reasons filtered out (D-02/R-5); `weeklyGoalRecommended` duplicate fallback line removed | done |
| `src/utils/recommendationApply.ts`: pure `buildRecommendationSettingsPatch`; `App.applyAndStart` calls it | done |
| `src/utils/reasonParams.ts`: extracted safe params (non-component, fixes react-refresh warning) | done |
| `src/utils/activityCalendar.ts`: extracted streak math (non-component, fixes react-refresh warning) | done |
| `ChartFrame` exported + `summaryPlacement`; Activity calendar renders summary below strip | done |
| `PanelSubsection`/`PanelDisclosure`: `collapsedPreview` removed | done |
| `App.tsx`: `applySavedLearningFocus` removed; both LeftPanel call sites use `onStartPractice` | done |
| `ProgressPanel`: props trimmed; calendar/active-day wiring | done |
| `recommendationActions.ts`: `secondaryActions`, `nextSet`, `todayProgress`; `buildRecommendationPanel` fills them | done |
| `apiClient.ts`: `RecommendationPacingExplainView` + strict parser; `todayProgress`; `recommendationProgressFromPlan` preserves `explain` | done |
| Fixtures `activePlan`/`newPlan` got `secondaryActions: []` | done |
| Four-locale copy (en-US/es-ES/fr-FR/ar-SA): 34 new `workspace.right.nextStep.*`/`workspace.right.weeklyExplain.*`/`workspace.progress.activity.*` keys; 27 removed keys; parity across all four locales | done (34 additions / 27 removals per file) |
| New locale regression test: removed keys absent, removed values absent, conversation parity, forbidden R-5 vocab in all four locales | done |

## Tests added

| File | Tests |
|---|---|
| `src/components/analytics/__tests__/ActivityCalendar.test.tsx` | 8 (14 cells, two locale weeks, today/future, active days 0/1/14, localized weekday letters + day labels in 4 locales, RTL, empty fallback, streak) |
| `src/i18n/__tests__/retiredTerms.test.ts` | PR-D retired-copy + R-5 forbidden-word + locale-parity additions |

## Tests updated

| File | Change |
|---|---|
| `src/components/__tests__/RightPanel.test.tsx` | Rewritten for R-3/R-4/R-5/R-6 (31 tests): preview==PATCH equality, weekly-target-when-changed, double-click/busy, stale/save_failed/start_failed/Retry, ≤2 Or rows 44px, pacing.explain weekly explain, default-target explain, absent-explain fallback, forbidden-word grep in 4 locales, READINESS_* filtering |
| `src/components/__tests__/PanelHeaders.test.tsx` | saved-focus tests removed; coverage details independence/persistence added (L-1/L-2/L-5) |
| `src/components/analytics/__tests__/ProgressPanel.test.tsx` | `reporting.activity.activeDaysLast14` deep-merge fixes for 1/14 cases |
| `src/components/analytics/__tests__/CategoryMastery.test.tsx` | details toggle assertions |
| `src/components/panels/__tests__/PanelDisclosurePreview.test.tsx` | collapsed subsection shows header only and no preview node |
| `src/utils/__tests__/layout.test.ts` | `left.questionMastery.details` persistence on desktop and mobile |

## Migration notes

No database, schema, or migration changes in PR-D. `npm run db:verify` and `npm run docs:db:check` not required (no DB files changed). `docs/DATABASE.md` unchanged.

## Asset acceptance self-assessment

- **Preview == PATCH (R-3):** both RightPanel preview and `App.applyAndStart` call `buildRecommendationSettingsPatch`; test compares `data-preview-keys` to `Object.keys(patch).sort().join(',')` and each patched row to a `data-setting` row; set-size row is `nextSet`-sourced with `data-preview-source="nextSet"`; weekly-target row appears only when the target changes.
- **Weekly explainer from server (R-4):** `pacing.explain` renders suggested/why/today/how/footnote; absent field → one-line fallback `workspace.right.weeklyGoalRecommended` removed in favor of education block owning the fallback; no client recompute.
- **No forbidden copy (R-5):** `READINESS_*` reasons filtered in RightPanel; forbidden-word grep (readiness/probability/projection/urgency/days-to-ready and translations) in `workspace.right.nextStep.*`, `workspace.right.weeklyExplain.*`, `workspace.progress.activity.*` across all four locales.
- **≤2 Or rows (R-6):** `secondaryActions` capped at 2; each row `min-h-11`, not disabled, `tabIndex=0`, keyboard operable; full-width CTA 44×44 via `min-h-11`.
- **Next Step chips:** mode/focus/time use `workspace.cards.choose*` labels and `nextSet.estMinutes`; CTA uses mode-specific `startPractice`/`startStudy`/`startStandard`.
- **Weekly education:** `tCommon` keys `onboarding.goal.timing.options.*` for timeframe labels; `usedDefault` shows default-target explanation; no `urgency`/projection.
- **Left panel:** coverage details independent of subsection collapse, persisted via `left.questionMastery.details` (default false); calendar strip is 14 cells = two locale weeks, today outlined, future days dashed, weekday letters via `Intl.DateTimeFormat(locale, {weekday:'narrow'})`, hidden table via `ChartFrame`, empty fallback when `last14Days` missing.
- **Direction:** `useDirection()`/logical CSS; `window.innerWidth` never used; `ar-SA` passes `direction="rtl"` directly.

## Gates run

| Gate | Result |
|---|---|
| `npm run verify:governance` | exit 0 — 19 features (16 protected, 3 active), 230 test mappings |
| `npm run lint` | exit 0 |
| `npm run typecheck:test` | exit 0 |
| `npx vitest run --no-file-parallelism` | **179 files passed (1 skipped); 1618 tests passed (2 skipped), 0 failed** |
| `npm run build` | exit 0 (pre-existing `index` chunk > 1500 kB warning only) |
| `npm run db:verify` / `docs:db:check` | not run — PR-D touches no DB files |

## Deviations

- **Report viewer "Start practice" CTA preserved:** plan §8 said to remove the simulations-block chain; LeftPanel's `onStartPractice` prop still forwards `ProgressReportViewer`'s today-report CTA to App's pre-existing `startProgressSimulation`. This keeps the report viewer's CTA working; only the simulations-block chain was removed. Documented per plan deviation decision.
- **`safeReasonParams` and `deriveActivityStreak` extracted to `src/utils/`:** the `react-refresh/only-export-components` rule forbids non-component exports from component files; moved to dedicated util modules rather than disabling the rule.
- **Removed duplicate right-panel weekly-goal fallback line:** the old standalone `weeklyGoalRecommended` was deleted; the education block now owns the missing-`explain` fallback.

## Stop-and-ask items

- Uncertain es/fr/ar strings listed for native review (per plan §12): the new `workspace.right.weeklyExplain.*` and `workspace.progress.activity.*` copy in es-ES/fr-FR/ar-SA was translated in this PR; a native speaker should confirm the weekly-goal idioms ("short sets", "study days", "work through") and the Arabic RTL rendering of the calendar strip.
- fr-FR `workspace.progress.weeklyGoal.headlineToGo` has a pre-existing typo `{{toGo}` (single brace); out of PR-D scope.
