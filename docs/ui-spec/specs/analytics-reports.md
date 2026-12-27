---
id: UI-ANALYTICS-01
title: Analytics and reports
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: da7cae9
features: [F-06, F-08, F-17]
adrs: [0008, 0010]
sources:
  - docs/adr/0008-left-panel-evidence-and-reports.md
  - docs/adr/0010-report-facts-and-reporting-block.md
  - src/components/analytics/*.tsx
  - src/components/charts/*.tsx
  - src/components/reports/*.tsx
scenarios: [LFT-01, LFT-02, LFT-03, LFT-04, LFT-05, RGT-01, RGT-04, RGT-08, THM-01, I18N-03]
snapshots: []
supersedes: null
open_questions:
  - "Server owns all numbers (D9); confirm which empty/degraded states are legal for each ProgressPanel block."
  - "The report facts builder and print path share one source; confirm the chart/palette mapping in reportFactsSections.tsx is the authority for report colours."
  - "Chart colours come from status and palette classes; confirm their mapping to semantic tokens before Phase 1 migration."
---

# Analytics and reports

**Purpose:** record performance panels, mastery, activity calendar, session analytics, chart primitives, metric tiles, segment bars and the report viewers, including empty, small-sample and degraded states.

**Owner / features:** F-06, F-08, F-17; ADR 0008 (left-panel evidence and reports), ADR 0010 (report facts). **The server owns every number and narrative line; the client renders payload values and never computes a score or readiness claim.**

## Components

- `ProgressPanel`: sections performance, simulations, reviews, journey and activity. An absent block renders its empty state, never a zero. Data comes from API props; empty copy keys are passed through.
- `CategoryMastery`: status-ladder mastery counts (`statusLadder`), totals, due badge, weakest marker, empty message (`data-testid="mastery-empty-message"`), coverage details toggle (`aria-expanded`, `aria-controls`, `min-h-11`). Degraded state falls back to an empty ladder message.
- `ActivityCalendar`: `role="group"` grid with `aria-label`, day cells `role="img"` with descriptive labels, `data-testid="activity-empty"` empty line, streak label.
- `SessionAnalytics`: today's answers, evaluation blocks; section `aria-label`s and `data-testid="session-analytics"`.
- `MetricTile`: `<section aria-label={label}>`, `h3` label, value is `valuePct%` or `unavailableLabel` when null (never 0), optional evidence and hint lines.
- `SegmentBar`: hand-built SVG stacked bar (`role="img"`, `aria-label`, `aria-describedby` summary), 2 px gaps, 4 px rounded outer ends, RTL segment order, focusable segments (`tabIndex=0`, `aria-label`), tooltip `role="tooltip"` on hover/focus, legend always prints label + count, optional `Show as table` `<details>` table.
- `ProgressCharts`: `ChartFrame`, `ScoreBars`, `DayColumns`, `GoalRing`, `WeekGoalBars`, `StackedWeeks`, `TrendLine`, `ActivityDots`, `UnlockBar`. SVGs are `role="img"` with labels; point marks carry tooltips/labels; `ActivityDots` is a `role="group"` with labelled day cells; `UnlockBar` exposes value/max through its label.
- `ReportFactsView` + `ReportMarkdown` + `reportFactsSections` + `printReport`: sections come from `report_facts` through the shared builder (viewer, print and tests draw the same thing); the qualitative narrative is inserted from server markdown; missed questions are a `<details>`; disclaimer is server text. `ProgressReportViewer` and `ReportArchive` list/open reports and print.

## Variants

Empty, small-sample/degraded, and populated blocks; chart types listed above; report printed vs on-screen; report facts vs narrative.

## Tokens used (current classes)

Status palette classes (`text-status-*`, `bg-status-*`, `fill-*`), gray/navy/blue classes, `bg-star-white`, `dark:` pairs, `z-popover` tooltip, `min-h-11` for the mastery toggle. No semantic `--color-*` token yet.

## Geometry

- Panels own their scrolling; chart SVGs are responsive (`viewBox` + full width); tooltips sit above the mark.
- `MetricTile` is a compact card (`p-2.5`, `rounded-lg`, 1 px border).
- Report bodies scroll within their viewer; print path uses `buildPrintDocument`.

## States

| Block | Empty | Degraded / null | Populated |
|---|---|---|---|
| Simulations / reviews / journey / activity | Empty title + description | Absent block stays empty, never zero | Server values via charts/tiles |
| CategoryMastery | Empty ladder message | Degraded fallback ladder | Ladder counts, due badge, weakest marker |
| ActivityCalendar | `activity-empty` line | No streak data → empty | Grid with labelled cells |
| MetricTile | `unavailableLabel` when null | Same | `valuePct%` with evidence/hint |
| SegmentBar | Zero total → full empty track | Same | Segments + tooltip + legend + optional table |
| Charts | Empty data → labelled empty/zero state | Same | SVG marks with labels/tooltips |
| Report viewer | Archived empty state | Error + retry (where implemented) | Facts sections + narrative |

## Interaction and keyboard

- Segment bars and chart marks are focusable only where implemented (`tabIndex=0`); tooltips appear on hover and focus.
- Mastery coverage toggle is a native button with expanded state.
- Report table toggle events pass `blockId` to `onTableToggle`; `Show as table` uses `<details>/<summary>` (native keyboard support).
- Start-practice button in report facts only when today and allowed.

## Responsive

- Charts scale with container width; tiles and legends wrap; report sections use `break-inside-avoid` for print.
- Long French/Spanish text must not truncate (I18N-03).

## Light / dark

Charts and tiles pair `dark:` classes; tooltips use `bg-deep-navy text-star-white`; report markdown uses prose classes. Colour is never the only carrier of meaning.

## Direction

All analytics/report roots use `useDirection()` and `dir`; SegmentBar reverses segment order in RTL; logical start/end classes in charts where present. Report narrative direction is per surface.

## Accessibility

- Every chart has an accessible name and a text/table alternative (legend, summary, `Show as table`, print).
- Data marks are not mouse-only: labels, focus where interactive, descriptions via `aria-describedby`.
- Touch targets: mastery toggle 44 px; chart marks are not touch controls.
- No color-only status encoding; counts and labels always printed.

## Copy keys

`conversation` namespace: `workspace.progress.*`, `workspace.report.*`, `workspace.charts.showAsTable`, `workspace.left.*`, mastery and calendar labels passed in from callers.

## Scenarios and snapshots

LFT-01…LFT-05, RGT-01, RGT-04, RGT-08, THM-01, I18N-03.

## Prohibited patterns

- Client-computed numbers, readiness or pass-likelihood claims; inventing zero instead of an empty state.
- A chart without an accessible name and text/data alternative.
- Colour as the only meaning carrier.
- A second report renderer that diverges from `reportFactsSections`.
- New chart types or palette entries without a C3 decision.
