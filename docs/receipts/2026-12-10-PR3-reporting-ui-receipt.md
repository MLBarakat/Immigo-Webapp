# PR-3 change receipt — reporting UI (Progress subsection, charted daily report, print)

Date: 2026-12-10 · Branch: `dev` · Plan: `docs/plans/ImmiGO_Workspace_and_Reporting_Final_Build_Plan.md` (iteration 39), §7 U-1…U-6.

Feature IDs: **F-08** (daily report viewer + print), **F-17** (Progress consumes only the server plan).

## Behaviour change

- **Progress subsection (U-1).** `src/components/analytics/ProgressPanel.tsx` renders inside `PanelSubsection left.progress`, between Today's Analysis and Question Bank Coverage, only when the server plan carries a `reporting` block. Blocks: summary tiles (simulations passed, questions Strong with 7-day delta, due today) that scroll to and focus their block; Interview Simulations; Reviews; Weekly Learning Goal; Bank journey; First try on your own (10 / 30 thresholds); Activity. Footer link opens today's stored report.
- **Wiring (U-1 data).** `LeftPanel` fetches the Monday-start account-local weekly stats with the active test version when the reporting block exists (`fetchWeeklyProgressStats(userId, timezone, undefined, testVersion)`), passes the latest stored report's parsed facts, and routes the block's Start and Review actions through the existing recommendation/start paths in `App.tsx`.
- **Charted report viewer (U-2).** `ReportFactsView` now renders through one shared builder, `src/components/reports/reportFactsSections.tsx`, in the approved order, followed by the server narrative (`reportNarrative.ts`): intro under "What went well", the stored "What to practice next" with a Start button only for today's report, "Missed or partial questions" behind a disclosure, and the stored disclaimer. A null or malformed `report_facts` block renders the stored markdown only.
- **Localization.** Every new viewer/print string lives in `workspace.report.*` (plus `workspace.charts.showAsTable`) in en-US, es-ES, fr-FR and ar-SA. Print reads the same locale files (`printReport.tsx`), so printed headings, labels and tables match the screen.
- **Print (U-3).** `buildPrintDocument` renders the same chart components with `renderToStaticMarkup`, tables forced open, each section `break-inside: avoid`; `lang`/`dir` are still escaped from the caller; without facts print is unchanged.
- **Analytics (U-5).** `progress_viewed`, `progress_block_opened`, `report_opened` (`has_facts`), `report_table_toggled` (block id) and `report_printed` carry only `block_id`, `design_version` and `account_date`.

## Files changed

- `src/components/analytics/ProgressPanel.tsx` (wired, null-safe render data, tile reflow at narrow widths)
- `src/components/LeftPanel.tsx` (Progress subsection, weekly stats, viewer `isToday`/`onStartPractice`)
- `src/App.tsx` (two Progress actions on the existing start paths)
- `src/components/reports/reportFactsSections.tsx` (new shared builder)
- `src/components/reports/reportNarrative.ts` (new narrative splitter)
- `src/components/reports/ReportFactsView.tsx` (rewritten)
- `src/components/reports/ProgressReportViewer.tsx` (fact validation, `report_printed`)
- `src/components/reports/printReport.tsx` (shared builder, localized copy, tables in print)
- `src/services/liveProgressService.ts` (`report_facts` optional for pre-migration rows)
- `src/i18n/locales/{en-US,es-ES,fr-FR,ar-SA}/conversation.json` (`workspace.report.*`)
- `docs/features.json` (F-08 and F-17 entry points, tests, invariants)

## Tests added/updated

- `src/components/analytics/__tests__/ProgressPanel.test.tsx` — every block in the active / week-1 / new-learner states, tile focus, first-try thresholds at 9/10/29/30, no "most missed" before two simulations, no streak text, analytics payload.
- `src/components/__tests__/PanelHeaders.test.tsx` — Progress sits between Today's Analysis and Coverage only with reporting, and the weekly stats call uses the account timezone and active test version.
- `src/components/reports/__tests__/ProgressReportViewer.test.tsx` — section order, omission of missing blocks, markdown-only fallback for null and malformed facts, `report_opened` / `report_table_toggled` payloads.
- `src/components/reports/__tests__/printReport.test.ts` — static SVG charts plus tables with facts, escaping and `lang`/`dir` preserved, markdown-only without facts.
- `src/components/charts/__tests__/{ProgressCharts,ProgressCharts.interaction,SegmentBar}.test.tsx` — static render without `window`, tooltip on hover and keyboard focus, table parity, RTL/dark tokens.

## Red → green evidence

The viewer, print and panel-wiring tests above were written first and failed against the pre-existing implementation (headings list mismatch, `Cannot read properties of null (reading 'recent')` for sparse facts, missing `<table>` in print, missing Progress section). They pass after the change.

## Green evidence (run on this machine, Windows, no local Supabase)

- `npm run lint` → exit 0
- `npm run typecheck:test` → exit 0
- `npx vitest run` (full) → exit 0: 163 files passed, 1 skipped; 1408 tests passed, 2 skipped
- `npm run verify:governance` → exit 0: registry OK (19 features, 219 test mappings), skipped-test check OK, agent-docs check OK
- `npm run build` → exit 0

Not run here: Playwright (needs the running app + local Supabase stack), `npm ci` from a clean clone, `npm run db:verify` / `npm run docs:db:check` (PR-2 gates; no local Supabase on this machine).

## Risk / rollback

Client-only render path. Reverting this commit returns the viewer to markdown-only and removes the Progress subsection; stored facts and the migration are untouched.

## Docs updated

`docs/features.json` (F-08, F-17) and this receipt. No ADR change: the design contracts are in ADR 0009 (panel foundation) and ADR 0010 (report facts).

## Known deviations from §7

- **Today's answers and per-focus-area bars** use the existing `DayColumns` component with a single column rather than `SegmentBar`. `SegmentBar` reads i18n and direction from hooks, so it cannot be rendered by `renderToStaticMarkup` in the node print pipeline; sharing one component between screen and print was chosen over matching the bar primitive exactly.
- **"Today at a glance"** renders answered / correct / first-try tiles; the weekly goal ring lives in its own "Weekly Learning Goal" section so the first chart with a table on the screen is "Today's answers".
- **Progress facts** come from the latest stored report (journey, activity dots, days left) plus `plan.reporting`; when no report exists yet those history blocks show their empty states rather than a synthesized curve.
