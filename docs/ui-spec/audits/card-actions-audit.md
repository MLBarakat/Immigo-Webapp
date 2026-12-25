# Card action-row audit (Phase 0A, step 1)

Date: 2026-12-24. Branch: `dev`. Feature: F-19 Workspace Card System (protected). Read-only audit: no source, test, config or plan file was changed. This file is the only repo write.

## 1. Method and what was / was not done

**Part A (static): done.** Every `<button>`, `role="button"` and `<a>` in `src/components/cards/**` (including `report/`), `src/components/activity/**`, and the mount points (`CardStage`, `CardHost`, `CenterPanel`, `App.tsx`) was read. The `CardActionGrid` behaviour with 1, 2, 3 and 4+ actions was derived from the component, from `src/index.css` and from the per-card action arrays.

**Part B (rendered): partly done.** The environment was already running (dev server on `localhost:3000` started with `vite --mode e2e`, so it points at local Supabase; local Supabase containers up, API on `127.0.0.1:55321`). Nothing was started or stopped by me. I drove the existing ui-agent fixtures (`uiTest`, `seedPersona`, engine mocks) with a throwaway spec and config kept outside the repo (`C:\Users\Mohamed Barakat\AppData\Local\Temp\claude\s\955256482068\scratchpad\audit.spec.ts`, `pw.config.ts`). The run seeded and signed in persona users in the **local** database only (the seed helper refuses non-local URLs). Each state was measured at 1280x800, 1024x600, 390x844 and 360x640 (`getBoundingClientRect`, computed font-size, min-height, radius), with a screenshot per viewport.

| Rendered and measured (light, dark, ar-SA each) | Persona |
|---|---|
| Daily Brief (default) | P03 / P11 (ar) |
| Daily Brief on P08 (shows 3 actions incl. "Start mock interview") | P08 |
| Welcome Back, gap variant, default and "Choose another" open | P05 |
| Resume Interview, default and "Start new" confirm | P07 |
| Interview Report, outcome-choice tiles, and the pending-choice form (Use this focus / Save / Back) | P08 |

Not rendered (my throwaway script failed before reaching them: `startPracticeMode` / `startStandardInterview` did not complete within the test timeout in this environment, for P02, P03 and P09; cause not diagnosed, and it is a defect in my script or environment, not a verdict on the product): Session Summary (all states), Interview Not Started, ActivityExitDialog (both modes), Activity In Progress banner, Welcome Back same-day, InterviewPausedNotice, Daily Brief "details" view. **All statements about those surfaces below are from code only and are marked "(code only)".** Consequence: the 4-action overflow behaviour (section 3, finding 1) is derived from CSS and the action arrays, not observed. The existing rendered cases all had 3 or fewer grid actions.

Other observation limit: a viewport change re-mounts the card and resets local state ("Choose another", "Start new" confirm). I re-entered the state after each resize, so those rows are valid, but this is itself a behaviour (finding 9).

Raw data: `scratchpad\measurements_light.json`, `measurements_dark.json`, `measurements_ar.json`; screenshots in `scratchpad\shots\` (about 100 PNG files named `<state>_<theme|ar>_<WxH>.png`).

## 2. Inventory

Legend: **G** = rendered through `CardActionGrid` (13px bold, `min-h-11` = 44px, `rounded-xl` 12px, `px-2.5 py-2`, equal grid columns, `whitespace-normal`). Rendered = measured in the browser; code only = not observed.

### 2.1 CardActionGrid users

| # | File:line | Card / dialog | State / branch | Role | G | Variants | Size-determining classes | Note |
|---|---|---|---|---|---|---|---|---|
| 1 | `DailyBriefCard.tsx:287` (actions built 242-278) | Daily Brief | engine on + primary (+ optional secondary) + Not now, or standard Start + Not now | action row | y | primary, secondary?, tertiary | grid, 3 cols max | 2 or 3 actions. Rendered 3 actions: equal (205.7x44 at 1280, 95.3x50.5 at 360 because labels wrap, still equal). |
| 2 | `WelcomeBackCard.tsx:158` (actions 94-132) | Welcome Back | primary [+ secondary if saved next step] + Choose another [+ Open report if not gap] [+ Not now if not saved] | action row | y | primary, secondary, tertiary | grid | 3 or 4 actions. Gap variant rendered with 3 (equal). **Same-day variant has 4 (code only): wraps 3+1.** |
| 3 | `WelcomeBackCard.tsx:149` | Welcome Back | "Choose another" open | choice list | y | secondary x3 | `singleColumn` | Rendered: 3 full-width 44px rows above the main row. |
| 4 | `ResumeInterviewCard.tsx:156` (actions 106-135) | Resume Interview | not confirming, not lookup-error | action row | y | primary, secondary (warm-up, only if due), tertiary x2 | grid | 3 actions rendered (Resume, Start new, Not now), equal. **With warm-up: 4 (code only), wraps 3+1.** Grid sits in the footer. |
| 5 | `ResumeInterviewCard.tsx:170` | Resume Interview | confirming "Start new" | confirm row | y | destructive, tertiary | grid, 2 cols | Rendered, equal (312.6x44 at 1280). Grid is in the card **body**, not the footer. |
| 6 | `ResumeInterviewCard.tsx:163` | Resume Interview | lookup error | retry | y | primary | grid, 1 col | Code only. In body. |
| 7 | `InterviewNotStartedCard.tsx:173` (actions 90-115) | Interview Not Started | primary? + Start interview + Choose another + Finish for now | action row | y | primary, secondary, tertiary x2 | grid | 3 (no primary rec) or **4 (code only): wraps 3+1**. In the card **body** (`CardFrame` children), not `footer`. |
| 8 | `InterviewNotStartedCard.tsx:163` | Interview Not Started | choosing | choice list | y | secondary x3 | singleColumn | Code only. In body. |
| 9 | `SessionSummaryCard.tsx:270` | Session Summary | server options (`hasOptions`) | action row | y | primary/secondary/tertiary | grid, `options.slice(0,3)` | Code only. Max 3 by slice. |
| 10 | `SessionSummaryCard.tsx:223` | Session Summary | legacy, has answers + primary rec | action row | y | primary, secondary, tertiary | grid | Code only. 3. |
| 11 | `SessionSummaryCard.tsx:243` | Session Summary | legacy, no answers | action row | y | primary, secondary x2 | grid | Code only. 3 (Practice / Study / Interview). |
| 12 | `SessionSummaryCard.tsx:275` | Session Summary | choosing | choice list | y | secondary x3 | singleColumn | Code only. |
| 13 | `ActivityInProgressBanner.tsx:54` | Activity In Progress | same-day return to open Practice/Study | action row | y | primary, tertiary | grid 2 cols | Code only. No dismiss X by design. |
| 14 | `ActivityExitDialog.tsx:70` | Exit dialog (modal, `fixed inset-0`, max-w 420) | Practice / Study / Interview exit | action row | y | confirm (`destructive` or `primary`), tertiary | grid 2 cols | Code only. Dialog is not on the card stage but uses the grid. |

### 2.2 Controls not rendered through the grid

| # | File:line | Card / dialog | State / branch | Role | Classes that set size/shape | Measured |
|---|---|---|---|---|---|---|
| 15 | `CardFrame.tsx:132` | every `CardFrame` card with `dismiss` | always (Daily Brief, Welcome Back, Resume, Not Started, Session Summary) | header control (dismiss X) | `h-10 w-10 rounded-full` | **40x40** on every card, every viewport (below the 44px target used everywhere else). |
| 16 | `CardFrame.tsx:155` | cards with `details` (Daily Brief) | `showDetails` | toggle ("Details" / "Back") | `min-h-8 rounded-lg px-1 text-[12.5px]` | 32px min-height. Not seen in the Daily Brief runs I measured (button not found in the accessible-name search), so size is code only. |
| 17 | `DailyBriefCard.tsx:289` | Daily Brief | `yesterdayReport && onOpenReport` | inline link (text) | `min-h-9 self-start text-xs font-semibold`, no radius, no padding | **108.6x36** (en), 59x36 (ar). Left-aligned below the grid, content width. |
| 18 | `SessionSummaryCard.tsx:287` | Session Summary | `hasOptions && !choosing` ("Choose another") | tertiary text row | `min-h-9 text-xs font-semibold` in `flex flex-wrap items-center gap-x-4 gap-y-1` | Code only. 36px, content width. |
| 19 | `SessionSummaryCard.tsx:297` | Session Summary | `hasOptions && !finishInGrid` ("Finish") | tertiary text row | same | Code only. |
| 20 | `SessionSummaryCard.tsx:307` | Session Summary | `!hasOptions` ("Finish for now") | tertiary text row | same | Code only. |
| 21 | `SessionSummaryCard.tsx:317` | Session Summary | each `overflowOptions` entry (options beyond 3, not Finish) | tertiary text row, 0..n | same | Code only. Unbounded count; wraps by flex-wrap. |
| 22 | `ReasonChips.tsx:15` | Daily Brief, Welcome Back, Resume, Not Started, Session Summary, RightPanel | `reasons.length > 0` | chip, but emitted as `<button role="button" disabled>` | `rounded-md px-3 py-1.5 text-xs` | **30px high, 6px radius, disabled.** They appear in the accessibility tree as disabled buttons (the audit's measure picked up 1 to 2 per card). Not actions. |
| 23 | `ActivityExitButton.tsx:48` | composer (not the card stage) | activity running | header/composer control | `h-11 w-11 rounded-full` | 44x44, circular progress ring. Not a card action; listed for completeness. |
| 24 | `InterviewPausedNotice.tsx:25` | notice above the stage (`CenterPanel.tsx:457`; mounted at `App.tsx:2018`, `App.tsx:2267`) | after "Pause and switch" | notice: Resume | `min-h-11 rounded-lg bg-amber-700 px-3 text-sm font-semibold` | Code only. Content width, 14px, 8px radius, hard-coded amber. |
| 25 | `InterviewPausedNotice.tsx:32` | same notice | always | notice: dismiss `×` | `min-h-11 min-w-11 rounded-lg px-2` | Code only. |
| 26 | `CardActions.tsx:29,46,57` | **none in production** | n/a | legacy action row | `inline-flex min-h-11 px-4 rounded-lg`, `sm:justify-between`, `sticky bottom-0`, dismiss pushed to far edge | Imported only by `__tests__/CardActions.test.tsx` and `__tests__/CardLayering.test.tsx`. |

### 2.3 Interview Report (`InterviewReportCard` > `report/*`)

The report is rendered in the card stage in `fill` mode, as `data-testid="interview-report-card"`, with its own header, scroll body and no footer.

| # | File:line | State | Role | Classes | Measured (light, en) |
|---|---|---|---|---|---|
| 27 | `InterviewReportContent.tsx:239` | always | header close X | `h-11 w-11 rounded-full` | 44x44 (the card dismiss X in `CardFrame` is 40x40; the report's is 44x44). |
| 28 | `InterviewReportContent.tsx:261` | review failed to load | retry | `min-h-11 rounded-xl px-4 py-2`, content width | Code only. |
| 29 | `ReportScorecard.tsx:129` | history of 5 exists | toggle (chart/table) | `min-h-11 rounded-xl px-3 py-1 text-xs` | Not in the measured persona. Code only. |
| 30 | `ReportDecision.tsx:237` | no decision yet, no pending choice | 4 outcome tiles | `min-h-16 rounded-2xl p-4 text-start`, `grid gap-2 sm:grid-cols-2` | **Unequal heights**: 1280 w301.6: 105.5, 105.5 / 101, 101; 1024 w232.5: 125 / 101; 390: 81.5 x4; 360: 105.5, 81.5, 81.5, 101. Tiles are 16px, 16px radius, not 44px/13px/12px. |
| 31 | `ReportDecision.tsx:177` | practice/study pending + `suggestedFocus` | "Use this focus" | `min-h-11 rounded-xl bg-amber-700 px-3 py-2 text-sm`, in `flex flex-wrap` | 121.2x44, content width (hard-coded amber). |
| 32 | `ReportDecision.tsx:215` | pending choice | Save (primary) | `min-h-11 rounded-xl bg-art-blue-700 px-4 text-sm`, `flex flex-wrap gap-2` | **65.5x44**, content width, left aligned. |
| 33 | `ReportDecision.tsx:224` | pending choice | Back | `min-h-11 rounded-xl px-4 text-sm`, borderless | **65.8x44**, content width. Rendered below the fold at 1280x800. |
| 34 | `ReportDecision.tsx:137` | decision saved, continue failed | retry | `min-h-11 rounded-xl border px-4 py-2 text-sm` | Code only. |
| 35 | `FocusAreaCombobox` (imported by `ReportDecision.tsx:7`, lives in `src/components/FocusAreaCombobox.tsx`, outside scope dirs) | pending practice/study | picker | not inventoried | n/a |
| 36 | `ConversationHistory.tsx:213` (not on the stage; chat bubble) | after exam completes | "Review this exam" link-button | `min-h-11 px-2 text-xs underline-offset-2` | 117.6x44 (98.8x44 ar). It is in the chat history, not on the card stage, but appears in the stage-root scan. |

### 2.4 Card types and state set (what shows a different set of actions)

| Card | State | Actions (count) | Source |
|---|---|---|---|
| Daily Brief | engine on, primary only | primary, Not now (2) + optional report link | `DailyBriefCard.tsx:242-271` |
| | engine on, primary + secondary | primary, secondary, Not now (3) | same |
| | engine off | Start (standard), Not now (2) | same |
| | with / without `yesterdayReport` | + link row below grid | `:288-299` |
| | details view (`view==='details'`) | same footer; body swaps | `CardFrame.tsx:155` |
| Welcome Back | gap (`gapDays>=2`), no saved step | primary, Choose another, Not now (3) | `WelcomeBackCard.tsx:94-131` |
| | same-day, no saved step | primary, Choose another, Open report, Not now (**4**) | same |
| | saved next step, gap | primary, secondary, Choose another (3) | same |
| | saved next step, same-day | primary, secondary, Choose another, Open report (**4**) | same |
| | no recommendation | Choose another [Open report] [Not now] (1-3) | same |
| | choosing open | + 3-row single-column list | `:149` |
| Resume Interview | normal | Resume, Start new, Not now (3) | `ResumeInterviewCard.tsx:105-135` |
| | with due warm-up | Resume, Warm up, Start new, Not now (**4**) | same |
| | confirming new | Start new (destructive), Cancel (2) in body | `:170` |
| | lookup error | Retry (1) in body | `:163` |
| Interview Not Started | with recommendation | primary, Start interview, Choose another, Finish for now (**4**) | `InterviewNotStartedCard.tsx:90-115` |
| | without recommendation | Start interview, Choose another, Finish for now (3) | same |
| | choosing | + single-column list | `:163` |
| Session Summary | server options 1-3 | up to 3 in grid + 0..3 text actions | `SessionSummaryCard.tsx:208-322` |
| | server options > 3 | 3 in grid + overflow text actions (unbounded) | same |
| | legacy with answers | 3 grid (primary, Keep, Choose another) + Finish text | `:223` |
| | legacy no answers | 3 grid (Practice, Study, Interview) + Finish text | `:243` |
| | choosing | + single-column list | `:275` |
| | applying | selected button busy, all disabled | `applyingId` |
| | apply failed | alert text above | `:263` |
| Activity In Progress | single | Continue, End (2) | `ActivityInProgressBanner.tsx:54` |
| Interview Report | loading / error / loaded | close X, retry / tiles | `InterviewReportContent.tsx` |
| | tiles / pending choice / saved / continue-error | see 2.3 | `ReportDecision.tsx` |
| Dialogs and notices | ActivityExitDialog | 2 (grid) | `ActivityExitDialog.tsx:70` |
| | InterviewPausedNotice | 2 (own buttons) | `InterviewPausedNotice.tsx` |

## 3. Root-cause findings, ranked by severity

**1. A fourth action wraps 3+1 (High, code derived; not observed).** `CardActionGrid.tsx:48` sets `columns = Math.min(actions.length, 3)` and `index.css:137-141` sets `grid-template-columns: repeat(var(--card-action-count), minmax(0,1fr))`. With 4 actions the grid has 3 columns, so the fourth lands alone in row 2, one third wide, left aligned. That is exactly "different sizes, not horizontally aligned" and the 2+1 style wrap the plan says cannot happen. Reachable states with 4 actions: Welcome Back same-day (with or without saved step), Resume with due warm-up, Interview Not Started with a recommendation. 5 or more is not reachable today, but nothing prevents it (no dev-time guard, no overflow handling). The `CardActionGrid.tsx` doc comment ("up to three equal columns at every width, so a 2+1 wrap can never happen") is true only for 1 to 3 actions. The CSS comment at `index.css:127-130` says "max four" and "one full-width column below 560 px of card width": **neither is implemented**. `.card-action-region { container-type: inline-size }` is set but there is no `@container` rule anywhere (`grep` of `src/**/*.css` finds only `index.css:134,137`). It is dead code and the comment describes a design that is not the one in force.

**2. Tertiary text-link rows under the grid (High, partly rendered).** `SessionSummaryCard.tsx:285-322` (code only) and `DailyBriefCard.tsx:289` (rendered, 108.6x36) use `min-h-9 text-xs`, no padding, no radius, content width, `flex-wrap`. They are 36px against 44px, 12px against 13px, left-aligned against stretched, and they do not share a baseline or edge with the grid above. Session Summary can show 1 to 4+ of them (`overflowOptions` is unbounded). Both look like second-class buttons and break the "one action layout" claim.

**3. Interview Report decision area is its own layout (High, rendered).** Tiles are `min-h-16 rounded-2xl p-4 text-start`, content-driven height (observed 81.5 to 125px in one 2x2 grid), 16px type. The pending-choice form (`ReportDecision.tsx:215-232`) uses content-width Save (65.5px) and Back (65.8px) in a `flex flex-wrap`, so these two are different widths and left-aligned. "Use this focus" is hard-coded `amber-700`. None use `CardActionGrid`. The plan's exemption is about the report design (plan v4 section 1) but its scope is unstated.

**4. Action grids placed in the scrolling/clipped body instead of the footer (Medium).** `InterviewNotStartedCard.tsx:163,173` and `ResumeInterviewCard.tsx:163,170` pass the grid as `CardFrame` children. The body is `overflow-hidden` unless `scrollAllowed` (`CardFrame.tsx:146`; default `false`, `cardStageContext.ts:21`), and `data-p` tiers hide blocks in the body. The footer (`flex-none`) is the only region guaranteed not to scroll or clip. For Resume, the confirm row (rendered, correct size) sits in the body and moves with content. For Not Started (4 actions) the whole action row is in a clip-able region (code only).

**5. Dismiss X is 40x40 (Medium, rendered on every `CardFrame` card).** `CardFrame.tsx:132` `h-10 w-10`. The report's own close is 44x44 and `ActivityExitButton` is 44x44. Inconsistent target size inside the same card family.

**6. 44px vs 36px vs 32px minimum heights (Medium).** Grid 44px (`min-h-11`), text links 36px (`min-h-9`), Details toggle 32px (`min-h-8`), ReasonChip 30px (`py-1.5 text-xs`, disabled), paused notice 44px. Font sizes: grid 13px, links 12px, report buttons 14px, tiles 16px, chips 12px. Radii: 12px (grid), 8px (notice, chat link), 16px (report tiles), 9999px (X), 6px (chips), 0 (links).

**7. ReasonChips are disabled buttons (Medium, rendered).** `ReasonChips.tsx:15-18` renders `<button role="button" disabled>`. They are not actions, show in the accessibility tree as disabled buttons, and my geometry scan had to special-case them (30px high). A geometry test that counts "buttons" will count them unless it scopes to `card-action-grid`.

**8. InterviewPausedNotice and amber styling (Medium, code only).** Own buttons, `bg-amber-700` and `px-3` content width, `×` literal glyph, outside `CardActionGrid`, not on the stage. Contract for notices is unspecified.

**9. Card state resets when the viewport crosses a breakpoint (Low to Medium, rendered).** In my runs, "Choose another" and "Start new" confirm were open at 1280 and 1024, and closed at 390. Cause not investigated (likely a remount from the stage's layout/tier key). It makes responsive state testing harder; a geometry test must re-enter the state after each resize.

**10. Narrow cards and long labels (Low, rendered).** At 360x640 each of 3 columns is 95.3px wide, so labels such as "Choose state" or "Start mock interview" wrap to two lines (row height 50.5px instead of 44). Equal across the row (grid default `align-items: stretch`), so not a misalignment, but a three-word label in a third language could need three lines. `break-words` stops overflow. Not observed to clip.

**11. RTL (Low, rendered, correct).** The grid follows the card's `dir`. In `ar-SA` the primary action is the rightmost (`left` 750.9 at 1280, 255.7 at 390) and order mirrors; the dismiss X moves to the left. Widths and heights are identical to LTR. Note the document stays `dir="ltr"` for Arabic on purpose (README); only the card wrapper carries `dir="rtl"`. Buttons in the report (Save/Back) mirror too.

**12. `CardActions.tsx` is a dead, conflicting pattern (Low, static).** `inline-flex min-h-11 px-4 rounded-lg`, `sm:justify-between`, `sticky bottom-0`, dismiss pushed to the far edge. No production import. It is only tested by `CardActions.test.tsx` and `CardLayering.test.tsx`, so removing it changes test files (needs approval per AGENTS.md).

**What was not a cause:** container-versus-viewport is not in play (no `@container` rules exist, finding 1). Sticky footers are only in `CardActions.tsx` (unused). `CardFrame` header buttons do not affect action-row alignment, but the 40px X is inconsistent.

**Where the defect the owner sees most likely comes from.** For the three-action cards (Daily Brief, Welcome Back gap, Resume default, Resume confirm), the rendered grid is correct (equal width, height, top, at all four sizes, light/dark/ar). The visible unequal sizes and misalignment therefore come from the surfaces I could not render in this run: the 4-action wrap (finding 1) and the Session Summary / Daily Brief text rows (finding 2), plus the report tiles and Save/Back (finding 3, rendered). Please confirm with the owner which screen they saw before settling on a priority order.

## 4. Decision table proposal (owner decides; recommendation in the last column)

| # | Element | Non-conformance | Options | Recommendation |
|---|---|---|---|---|
| D1 | `CardActionGrid`, 4+ actions | 3+1 wrap (finding 1) | (a) cap at 3, move extras to overflow; (b) allow 2x2 for exactly 4; (c) never allow 4+ (design rule) | (a) or (c): fix the cards, not the grid. Rule: at most 3 actions per row. Welcome Back same-day and Resume-with-warm-up and Not Started must drop to 3 (move "Open report"/"Warm up"/"Finish for now" into an inline link or into the choose-another list). Needs a spec delta. |
| D2 | `DailyBriefCard.tsx:289` "Yesterday's report" | 36px text link | migrate to grid / keep as defined tertiary text row / exempt | Keep **only if** a tertiary text-action row is approved (Q13) with a 44px target and a max of 2 items; otherwise move into the grid as the 3rd action. |
| D3 | `SessionSummaryCard.tsx:285-322` tertiary row (Choose another, Finish, overflow options) | 36px, 12px, unbounded count | migrate / keep as tertiary row / exempt | Migrate the first two (Choose another, Finish) into the grid or the choosing list, cap the rest to one "More" action. If a tertiary row is approved, cap at 2 and 44px. |
| D4 | `CardFrame.tsx:132` dismiss X | 40x40 | migrate to 44x44 / exempt as header control | Keep as an approved header control, size to 44x44 (the report already is). |
| D5 | `CardFrame.tsx:155` Details toggle | 32px | same | Keep as header control, raise to 44px hit area (visual size can stay small). |
| D6 | `ReasonChips.tsx` | disabled button | exempt (chip) / convert to non-interactive element | Exempt from the action ratchet, but change to `<span>`/`<li>` in a later change so it stops being a button (a11y). |
| D7 | `InterviewPausedNotice.tsx` Resume / dismiss | own buttons, hard-coded amber | migrate to grid / separate notice contract | Separate notice contract (Q13): inline row, 44px, token colours. Do not use the card grid. |
| D8 | `ReportDecision.tsx` tiles (30) | variable height, 16px | exempt / migrate | Exempt the tiles (they are option cards, not an action row) but require equal heights in a row (`grid-auto-rows: 1fr`). Needs the exemption scope in Q13. |
| D9 | `ReportDecision.tsx` Save / Back / Use this focus (31-33) | content width, uneven | migrate to `CardActionGrid` (2 columns) | Migrate. It is a real action row. Requires deciding whether the report body is in or out of the exemption. |
| D10 | `InterviewReportContent.tsx` retry, close; `ReportScorecard.tsx` toggle | 44px, own styles | exempt (report body) | Exempt close and toggle; migrate retry to a 1-column grid if the report is brought in scope. |
| D11 | `InterviewNotStartedCard`, `ResumeInterviewCard` confirm / retry rows in body | in clippable region | migrate to footer | Migrate to `footer` slot so the row cannot clip; one card per PR. |
| D12 | `ActivityExitDialog` | uses grid, fine | keep | Keep. Add to geometry cases. |
| D13 | `CardActions.tsx` and its two tests | dead duplicate | retire / deprecate with removal date | Deprecate now (add to the ratchet allowlist with a date), retire in its own approved change. |
| D14 | `ConversationHistory.tsx:213` "Review this exam" | outside the stage | exempt | Exempt: chat message action, not a card. Out of Phase 0A scope. |

## 5. Card types x states for the geometry test

Per case: `card-action-grid` buttons equal width and height (+/-1px), equal top, min height 44px, inside the card, no wrap. Repeat at 1280x800, 1024x600, 390x844, 360x640, light and dark (colour is irrelevant to geometry; one theme is enough, dark only for contrast smoke), and `ar-SA` for primary-first mirroring. "R" = rendered in this audit, "C" = code only.

| ID | Card | State | Persona / how to reach | Expected grid | Observed |
|---|---|---|---|---|---|
| G1 | Daily Brief | primary + Not now (+ secondary) | P03, P08 | 2-3 | R (3) |
| G2 | Daily Brief | engine off (Start, Not now) | needs engine-off setting | 2 | C |
| G3 | Daily Brief | with Yesterday's report link | P03 | grid + link | R |
| G4 | Welcome Back | gap, no saved step | P05 | 3 | R |
| G5 | Welcome Back | gap, choosing | P05 | single-column 3 + grid 3 | R |
| G6 | Welcome Back | same-day (after an ended activity + reload) | P03/P09 after exit | 3 (4 today) | C |
| G7 | Welcome Back | saved next step (gap and same-day) | needs saved next step | 3 (4 today for same-day) | C |
| G8 | Resume Interview | default | P07 | 3 | R |
| G9 | Resume Interview | with warm-up due | P07 + due mastery | 3 (4 today) | C |
| G10 | Resume Interview | confirming new | P07 | 2 | R |
| G11 | Resume Interview | lookup error | mock failing lookup | 1 | C |
| G12 | Interview Not Started | with recommendation | P02, start interview, Exit | 3 (4 today) | C |
| G13 | Interview Not Started | without recommendation, choosing | same | 3, single-column | C |
| G14 | Session Summary | server options 1, 2, 3, >3 | P03/P09/P10 end of set | grid <=3 + tertiary | C |
| G15 | Session Summary | legacy with / without answers | End practice early | 3 | C |
| G16 | Session Summary | choosing, applying, apply error | same | single-column, busy | C |
| G17 | Activity In Progress | second tab on open activity | CRD-09-style two-page flow | 2 | C |
| G18 | ActivityExitDialog | practice, study, interview (not started, with answers) | exit button | 2 | C |
| G19 | InterviewPausedNotice | after Pause and switch | P07 + switch mode | notice contract | C |
| G20 | Interview Report | tiles / pending choice / saved / continue error | P08 | tiles equal height; Save/Back per D9 | R (tiles, pending) |
| G21 | Interview Report | loading / error | mock | retry | C |

## 6. Open questions

1. Which screen showed the unequal buttons to the owner? (This changes priority between findings 1, 2 and 3.)
2. Welcome Back same-day, Resume with warm-up and Not Started currently produce 4 actions. Should the rule be "max 3, extras move" (D1), or allow a 2x2 layout for exactly 4?
3. Is a tertiary text row approved (plan Q13)? Recommendation in D2/D3 depends on it.
4. Interview Report exemption: whole card or body only? Is the close X in scope? (D8 to D10.)
5. Do notices (`InterviewPausedNotice`) get a separate contract, and does `ActivityInProgressBanner` stay a card (it is a card using the grid today)?
6. Retire `CardActions.tsx` and its two test files, or deprecate with a date? (Needs explicit approval.)
7. Is the state reset on viewport change (finding 9) intended? It is probably a remount; I did not trace it.
8. The `index.css:127-130` comment (max four, one column below 560px) and the `container-type` rule do not match the implementation. Correct the comment or implement it; both are spec changes.

## 7. Commands for the owner to re-run or extend Part B

Environment already up (dev server `npm run dev -- --mode e2e`, `npx supabase start`). To reproduce with the repo's own harness (do not run `supabase link` or any hosted command):

```
E2E_BASE_URL=http://localhost:3000 npx playwright test --project=ui-desktop -g "CRD-13"
E2E_BASE_URL=http://localhost:3000 npx playwright test --project=ui-mobile
```

For the states I could not reach (Session Summary, Not Started, exit dialogs, same-day Welcome Back, in-progress banner), the existing specs already reach them: `CRD-22`, `CRD-24` (`tests/ui-agent/specs/features/summary/practice-summary-exit.spec.ts`), the Not Started test around `crd.spec.ts:55`, and the in-progress banner around `crd.spec.ts:190`. A geometry spec can reuse those flows and add the measurement helper used here (`getBoundingClientRect` on `[data-testid="card-action-grid"] button`).
