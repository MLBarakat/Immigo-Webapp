# ADR 0008 — Left Panel Evidence and Reports

## Status

Accepted. Implemented across F-06 (Waves B1–B3) and F-19 (Wave C).

## Date

2026-12-05

## Deciders

ImmiGO product owner, implementation agent

## Context

The left panel ("Performance and Exports" section) needed to show committed-evidence session analytics (accuracy, completeness, bank mastery, English reading/writing) and a cursor-paginated Daily Progress Reports archive with a modal viewer and browser print-to-PDF. These surfaces span F-06 (progress reports and daily learning) and F-19 (workspace card system) and share the metric definitions, z-index layering, and print decision documented here.

## Decision

### Metric definitions (§3.2 of the build plan)

All numbers are computed from committed grading facts only. Missing evidence is shown as "Not measured," never 0%.

- **Answer Accuracy** = correct / (correct + incorrect + partial). Partial is shown separately, never silently counted as correct. Requires ≥ 1 graded answer; otherwise "Not measured."
- **Answer Completeness** (civics) = correct / (correct + partial). Incorrect answers are excluded (they are accuracy, not completeness). Requires ≥ 1 correct-or-partial answer; otherwise "Not measured." Completeness is not mastery.
- **English practice** (reading aloud / writing) = correct / (correct + incorrect) over that day's committed `mock_exam_english_answers` attempts. `uncertain` is counted and shown separately ("n unclear"), never as wrong. No English attempts = "Not measured." No English Clarity, rubric score, or LLM language score is shipped.
- Confidence labels: 1 attempt = "Provisional," 2–3 = "Early," 4+ = no label. Counts ("n = N") are always visible.
- **Bank progress bar** (single bar): unit = unique question (latest verdict per `item_id` for the active `test_version`). Segments: correct (green), partial (amber), incorrect (red), ungraded remainder (neutral). Widths proportional to counts over `bankTotal`; tiny segments get a 2 px floor but never change legend numbers. Text legend (not color alone) plus icons; `role="img"` with `aria-label` matching the legend counts. Bank total from the active `test_version` constant (128 for 2020, 100 for 2008), validated against the bank JSON `items.length`. Repeats count as "attempts," not unique coverage.

The `partial` verdict means "right direction, incomplete" (e.g., "name two" with one given), as confirmed in `turn/matching.ts` and `turn/paraphrase-grader.ts`. `partial` never means "uncertain paraphrase," so the completeness tile is always shown.

### Report lifecycle (documented, not redesigned)

- Generation triggers: every 10 committed answers (session milestones) and at session end (`generatePeriodicProgressReport`, `completeSession`).
- One report in flight at a time; a second request while one is running is queued, not parallel.
- Upsert is idempotent per `(user_id, account-local date)`; `sessions` is unique per local day, so per-session == per-day.
- Failure keeps the last stored report; `generatePeriodicProgressReport` already logs.
- Reports are LLM-narrative (Bedrock qualitative only) + deterministic facts (server-rendered "Recorded Civics Results" + "What to Practice Next"). Bedrock never writes scores; unverified numeric content is rejected. A structured-metrics column is out of scope.
- `daily_progress_reports` is unique on `(user_id, date)` with owner-scoped RLS (`auth.uid() = user_id`).

### z-index tokens

Defined in `tailwind.config.js` `theme.extend.zIndex`:

- `panelHeader` 10 — sticky section headers in the left panel
- `island` 30 — floating status island
- `card` 40 — card sheets (report sheet above the island)
- `modal` 50 — modal dialogs (mic consent, settings), above cards
- `popover` 60 — contextual help popovers (desktop)
- `toast` 70 — toasts

The report sheet uses `z-card` (40), above the status island (`z-island`, 30). Modal dialogs remain above cards by design (documented exception). Modal dialogs such as microphone consent and application settings remain at z-index 50 or above the card layer by design.

### Print-to-PDF decision

Browser print-to-PDF from a structured, RTL-aware print view (`src/components/reports/printReport.ts`). No server PDF renderer and no client PDF library (would require a new dependency, which is out of scope). The print document:
- Uses `lang` = current locale and `dir` from `useDirection()`
- Uses `@page` margins and `break-inside: avoid` for sections
- Uses no `<pre>`; report Markdown is rendered as real HTML structure via `buildPrintDocument`
- Escapes all user text so nothing from the report becomes markup
- The viewer (`ProgressReportViewer`) and print use the same rendered revision (the same `report_markdown`)

### Markdown constructs emitted by reportFormat.ts

`reportFormat.ts` emits only:
- `## ` level-2 headings ("## Recorded Civics Results", "## What to Practice Next")
- `- ` unordered list items
- `---` thematic breaks
- `*...*` emphasis (the educational disclaimer)
- plain paragraphs

The small safe renderer (`ReportMarkdown.tsx`) handles only those constructs; anything unrecognized renders as escaped plain text. No `dangerouslySetInnerHTML`, no HTML parser, no external library.

## Consequences

- Adding a metric requires evidence in committed grading facts; the client never invents a score.
- Adding a recommendation surface or event name is out of scope unless marked [NEEDS APPROVAL] and approved.
- Adding a PDF library or server renderer requires explicit dependency approval.

## Alternatives considered

- **Server-side PDF.** Rejected: requires a new dependency and server renderer, both out of scope.
- **Per-session report schema.** Rejected: one report per account-local day already exists; `daily_progress_reports` is unique on `(user_id, date)`.
- **Model-authored "What to Practice Next."** Rejected: `stripModelNextSteps` drops any model-authored section; the server appends deterministic next steps from the plan.

## Enforcement

- Unit/component tests cover metric definitions, report lifecycle lock, RLS ownership, print `lang`/`dir`, and Markdown safety (XSS).
- `verify:governance` checks feature registry and test mappings.
- `npm run verify` runs the full gate (requires local Supabase for DB checks).

## Enforcement note

`verify` requires a migrated local Supabase database (`npx supabase start` + `npx supabase db reset`). E2E and evals are separate jobs and may not run in all environments; failures due to missing local Supabase or physical devices must be reported, not treated as passing.
