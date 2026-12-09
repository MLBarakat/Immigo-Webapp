# ImmiGO — Workspace & Reporting: Final Build Plan (builder-ready)

Baseline: **iteration 39**, branch **`dev` only**. Date: 2026-12-09.
Supersedes for remaining work: `ImmiGO_Workspace_Layout_Learning_Controls_Build_Plan_FINAL.md` (PR-2/PR-3 parts), `ImmiGO_Iteration_38_Remediation_Plan.md` (remaining items) and `ImmiGO_Learner_Reporting_Assessment_and_Plan.md` (Phases A–C). Where those files disagree with this one, **this file wins**.
Markers: ✔ verified in iteration 39 · **[VERIFY]** builder confirms in the repo before coding and records the result in the PR · **[STOP]** do not guess; stop and ask.

---

## 0. Rules of engagement (read first)

1. **Branch policy:** branch from the latest `dev`; open PRs **into `dev`**. Never touch `main`, never merge, never deploy, never force-push. Record the starting `dev` SHA in every PR.
2. **Three PRs, in this order:** PR-1 (workspace UI), PR-2 (reporting data, report lifecycle, migration), PR-3 (reporting UI). PR-2 can start after PR-1 is opened, but PR-3 depends on PR-1 and PR-2 being merged. The owner merges; wait for the merge before building on top of it.
3. Follow `AGENTS.md`, `docs/CONSTITUTION.md`, `docs/CHANGE_POLICY.md`, `docs/TESTING.md`. Protected features touched: **F-08** (daily report), **F-17** (recommendation engine/surfaces), **F-19** (cards), Learning Modes, F-07 message persistence (only if touched). Each needs a red-then-green test, a change receipt and a `docs/features.json` delta **in the same PR**.
4. **No new npm dependencies** (no chart library: charts are hand-built SVG React components). **One migration only** (PR-2, §7.3). No RPCs. No new recommendation surfaces or event types.
5. The server computes every number. Bedrock writes narrative only. The client formats and draws; it never invents a metric. Missing evidence renders **"Not measured yet"**, never 0 % or an empty chart. **No readiness** (probability, band, label, projection) anywhere: D-02.
6. Locales are **en-US, es-ES, fr-FR, ar-SA** (no `ar-AR`). Every new string in all four. Official USCIS focus-area titles stay in English in every locale (existing behaviour ✔ `src/constants/focusCategories.ts`). Use `useDirection()`; never `window.innerWidth` for layout; breakpoint is `useMediaQuery('(min-width: 768px)')`. Digits stay Latin in ar-SA (`numberingSystem: 'latn'`).
7. Change **displayed text only**: do not rename i18n keys, DB columns, API fields, layout keys that already exist, or TypeScript identifiers unless this plan says so.
8. A previously passing test may not turn red unless this plan changes that behaviour; explain every changed test in the PR.
9. ADR, receipt and `features.json` text may only describe behaviour verified by a named test or a recorded manual check.

---

## 1. Baseline: what iteration 39 already has (verified)

| Area | State in iteration 39 |
|---|---|
| Gates | `npm ci --dry-run` passes ✔. Full `vitest`: 1268 pass, 6 fail. 4 integration files fail (no local Supabase, `ECONNREFUSED 127.0.0.1:55322`). `VoiceHub` ×5 and `App.cardCharacterization` ×1 failed in my run with `Missing environment variable: VITE_SUPABASE_URL` (likely my environment). `tsc` reports only the `onnxruntime-web` typings error, likely my install. **[VERIFY]** all of these on a clean `dev` with the project's `.env.test` / CI env before starting; any failure that persists is fixed in PR-1 task W-0 |
| Layout persistence | Done: `left.open`/`right.open`, per-device-class maps, `parseWorkspaceLayout`, CAS with row count ✔ |
| Panel primitives | `PanelSection`, `PanelSubsection`, `PanelDisclosure` (help beside toggle, `layoutKey`), `PanelLayoutProvider` ✔ |
| Help popovers | Structured, portalled; Performance, Knowledge Bank, Recommended next step have help ✔ |
| Layering | No raw `z-50`/`z-[60|70|100|51]` left ✔; banner slot `relative z-card` ✔; `CardFrame` dismiss uses `end-3` ✔ |
| **Panel spacing** | **Inconsistent.** Left scroll container has no gap or padding; left subsections are separated by `border-t` wrappers (`LeftPanel.tsx` ~L309, ~L322). Right container uses `gap-3`, with ad-hoc dividers only around Learning Goals (`RightPanel.tsx` ~L550, ~L607). Both section and subsection bodies draw a `border-t` under the header |
| **Daily Brief** | **Not redesigned.** Old layout; `window.innerWidth < 640` (`DailyBriefCard.tsx` ~L116); text-only sections |
| **Question Bank Mastery** | Not a `PanelSubsection`; wrapped in a `border-t` div. All rows always shown, titles `truncate`. The bar's `<span>` segments sit in a non-flex container, so widths are ignored and **the bar does not render** **[VERIFY]**. Uses `emerald/amber/blue` colours, not the app palette |
| **Report lifecycle** | Standard Interview still reports every 10 exam answers (`useConversation.ts` ~L1687–1724); none at `examCompleted` |
| **Recommended next step** | Shows only the CTA label; Start does not persist settings |
| **Learning profile** | Still `LearningGoalStep variant="panel"` with all questions open |
| **Weekly goal** | "Weekly graded-answer target", "Suggested weekly target: N" and "Saved automatically" still shown; `initializeWeeklyGoalIfUnset` and `patchSettingsColumns` exist but are **never called** |
| Reporting | Daily report is English-only; no structured facts; no charts; no Progress subsection |
| Weekly stats | `fetchWeeklyProgressStats` filters **sessions** by `test_version` (Monday-start account-local week ✔). Answers given after a mid-day bank switch are counted under the session's version: fix in PR-2 (filter `graded_answers.test_version`) |

---

## 2. Owner decisions (locked)

| ID | Decision |
|---|---|
| D-1 | Panel titles: **"Library"** (left) and **"Controls"** (right) on desktop **and** mobile. The mobile middle tab label stays **"Chat"** (unchanged) |
| D-2 | "USCIS Study Bank" → **"Study Materials"** |
| D-3 | **"Learning Modes"** section with two subsections: **"How do you want to learn?"** (mode choice) and **"Question Bank"** (bank + English toggle) |
| D-4 | "Performance & Exports" → **"Performance & Reports"** |
| D-5 | "Session Analytics" → **"Today's Analysis"** |
| D-6 | Remove the bank bar (and its "ungraded" segment) from Today's Analysis. Replace it with a **today-only answers bar**: correct / partial / incorrect, scaled to today's answers, with no bank total |
| D-7 | "Question Bank Mastery" → **"Question Bank Coverage"**. Collapsed: header plus **one bar with calculated totals**. Expanded: **every focus area with its details** |
| D-8 | **"Learning Goals"** section with two subsections: **"Focus Areas"** (description underneath: "Pick up to three focus areas.") and **"Weekly Learning Goal"**. "Saved automatically" is never shown |
| D-9 | Keep **"Learning profile"** |
| D-10 | "Standard Interview" → **"Interview Simulation"** in all user-facing text (client and server copy) |
| D-11 | "Clear Session" → **"Clear Conversation"**, always behind the existing confirmation card |
| D-12 | **Progress** subsection design approved as in `Progress_Section_Mockup.html` |
| D-13 | Sections in both panels: **equal spacing with a divider between sections**. Subsections within a section: **equal spacing, no dividers**. Identical spacing in both panels |
| D-14 | Daily report becomes the most comprehensive surface, **with visual charts**, localized, and stored with structured facts |
| D-15 | First-try thresholds: hidden below 10 eligible answers, "Early estimate" 10–29, normal at 30 or more. Simulation trend uses the **last 5** in the same test version. Readiness is removed from the history endpoint response |
| D-16 | Question status ladder everywhere (from the approved design): **Not started · Learning · Strong · Review again** (+ "Due today" for scheduled reviews). "Mastered" is no longer shown to learners |
| D-17 | "Focus area" is the only user-facing word for an official question group (no "category", "topic" or "pool") |

---

## 3. Copy table (en-US source strings; translate into es-ES, fr-FR, ar-SA)

Update the **values** of existing keys and add the new keys listed. Arabic, French and Spanish need native review: put uncertain strings in the PR's "needs review" list.

| Where | Key (existing unless marked NEW) | New en-US value |
|---|---|---|
| Left panel title | `workspace.left.title` | Library |
| Left expand aria | `workspace.left.expand` | Expand Library panel |
| Right panel title | `workspace.right.title` | Controls |
| Right expand aria | `workspace.right.expand` | Expand Controls panel |
| Mobile tabs | `workspace.mobile.resources` / `workspace.mobile.controls` | Library / Controls (already) |
| Section | `workspace.left.performance` | Performance & Reports |
| Subsection | `workspace.left.analytics` | Today's Analysis |
| Open aria | `workspace.left.openAnalytics` | Open Today's Analysis |
| Subsection | `workspace.left.masteryTitle` | Question Bank Coverage |
| Subsection | `workspace.left.studyBank` | Study Materials |
| NEW | `workspace.left.progressTitle` | Progress |
| NEW | `workspace.left.todayAnswers` | Today's answers |
| Status ladder | `workspace.left.masteryStrong` / `masteryLearning` / `masteryNeedsReview` / `masteryNew` | Strong / Learning / Review again / Not started |
| Status ladder | `recommendation.itemStatus.mastered` / `solid` / `shaky` / `learning` / `lapsed` / `unseen` **[VERIFY exact keys]** | Strong / Strong / Learning / Learning / Review again / Not started |
| Weakest | `workspace.left.masteryWeakest` | Needs the most work |
| NEW | `workspace.left.coverageDetailsShow` / `coverageDetailsHide` | View focus area details / Hide focus area details |
| Section | `workspace.right.simulationModes` | Learning Modes |
| NEW subsection | `workspace.right.learnHowTitle` | How do you want to learn? |
| Subsection | `workspace.right.testVersion` | Question Bank |
| Section | `workspace.right.learningGoals` | Learning Goals |
| NEW subsection | `workspace.right.focusAreasTitle` | Focus Areas |
| Description | `workspace.right.learningGoalsDescription` | Pick up to three focus areas. |
| NEW subsection | `workspace.right.weeklyGoalTitle` | Weekly Learning Goal |
| Field label | `workspace.right.weeklyTargetLabel` | Questions per week |
| NEW | `workspace.right.weeklyGoalRecommended` | Recommended for you: {{count}} |
| Removed from UI | `workspace.right.suggestedWeeklyTarget`, `workspace.right.learningGoalsAutoSave` | not rendered (keys may stay) |
| Profile title | `workspace.right.learningProfileTitle` | Learning profile |
| NEW | `workspace.right.profileEdit` / `profileNotSet` | Edit / Not set |
| Utilities | `workspace.right.clear`, `clearTitle`, `clearConfirmTitle` | Clear Conversation / Clear Conversation / Clear this conversation? |
| Confirm body | `workspace.right.clearConfirmMessage` | This removes today's conversation from this screen. Your graded answers and reports are kept. **[VERIFY what `clearSession` deletes; the copy must state exactly that]** |
| Mode name | every value equal to "Standard Interview" in all namespaces (`modeStandardLabel`, `standard`, `startStandard`, `resumeTitle`, `unfinishedInterviewTitle`, `pauseInterviewTitle`, `checkingInterview`, recommendation titles…) | Interview Simulation (keep sentence grammar: "Start an Interview Simulation", "Unfinished Interview Simulation") |
| Weekly progress | `workspace.cards.weeklyProgress` | {{answered}} of {{target}} questions answered this week |
| Brief | `workspace.cards.graded` / `target` / `pool` | answered / goal / questions in this focus area |

Server copy to update in PR-2: the transcript Lambda `server-copy.ts`, the weekly target prompt line in `transcript/handler.ts` (~L657) and `turn/turn-interpreter.ts` (~L355), and recommendation action titles/reasons that say "Standard Interview" or "graded answers" **[VERIFY with `grep -rn "Standard Interview\|graded-answer\|graded answer" amplify src/i18n`]**.

Add `docs/GLOSSARY.md` (product terms, one line each: Interview Simulation, Practice, Study, Focus area, Not started, Learning, Strong, Review again, Due today, First try on your own, Weekly Learning Goal, Coverage). Add a **retired-terms test** that fails if any locale JSON value or rendered component text contains: "graded-answer", "Mastered", "Standard Interview", "Performance & Exports", "Session Analytics", "Question Bank Mastery", "USCIS Study Bank", "Saved automatically", "Suggested weekly target", "Configuration & Control", "Learning & Resources" (case-insensitive, en-US; keep an allowlist for code comments and test fixtures).

---

## 4. Design contracts

### 4.1 Panel spacing (D-13): identical in both panels
Create `src/components/panels/PanelStack.tsx` and use it as the only child of each panel's scroll container.

```
Scroll container (both panels):  flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-3
PanelStack:                      renders its truthy children in order; between every two adjacent
                                 rendered sections inserts
                                 <div role="separator" aria-hidden="true"
                                      className="my-3 shrink-0 border-t border-immigo-gray-200 dark:border-gray-700" />
                                 (no separator before the first or after the last; hidden sections
                                 never produce a double or orphan separator)
PanelSection surface:            rounded-2xl bg-art-blue-50 p-3 dark:bg-art-blue-900/10   (no border)
PanelSection body:               mt-2 flex flex-col gap-2                                    (no border-t)
PanelSubsection surface:         rounded-xl border border-immigo-gray-200 bg-star-white p-2.5
                                 dark:border-gray-700 dark:bg-gray-800
PanelSubsection body:            mt-1 flex flex-col gap-2                                    (no border-t)
Header row (both):               min-h-[44px]; icon 16px (section) / 14px (subsection); same paddings
Plain rows inside a section      (e.g. "This question" status, "Saved focus"): rounded-lg bg-star-white/70
                                 px-2.5 py-2 text-[11px]; they sit in the same gap-2 stack, never with a border-t
```
- Remove every ad-hoc `border-t` divider between sections or subsections (`LeftPanel.tsx` ~L309, ~L322; `RightPanel.tsx` ~L550, ~L607) and remove `gap-3` from the right scroll container (PanelStack owns spacing).
- Section order is unchanged except where §5 says so.
- The collapsed icon rail is unchanged.
- `ReportArchive` and `CategoryMastery` become children of `PanelSubsection` (they currently render their own frame/toggle).
- Sticky headers keep `z-panelHeader`. Sticky section headers must have an opaque background matching the section surface so content does not show through.

### 4.2 Status palette (validated for colour-vision deficiency, light and dark)
Add Tailwind tokens (`theme.extend.colors.status`) and CSS variables. Use them in **every** status bar, chart and legend (Coverage, Progress, Daily Brief, report charts). Remove `emerald-*`/`amber-*` status colours.

| Token | Light | Dark | Meaning |
|---|---|---|---|
| `status-not-started` | `#CBD5E1` | `#4B5563` | Not started |
| `status-learning` | `#0891B2` | `#0AA6B8` | Learning |
| `status-strong` | `#2563EB` | `#3B82F6` | Strong / passed |
| `status-review` | `#E11D48` | `#F43F5E` | Review again / not passed |

The three hues pass the palette validator (lightness band, chroma, CVD ΔE ≥ 8, normal-vision ≥ 15, contrast ≥ 3:1) on `#FFFFFF` and `#1F2937`. If you change a hue, re-run `validate_palette.js` and paste the output in the PR. Colour never carries meaning alone: pass/fail uses ✓/✗ plus a word, and every multi-series chart has a legend.

Engine-status mapping (single helper `toLadder(status)` in `src/utils/statusLadder.ts`, unit-tested): `unseen→notStarted`, `learning|shaky→learning`, `solid|mastered→strong`, `lapsed→reviewAgain`. "Due today" is `dueCount`/`dueAt` (= `overdueRatio > 0`, `aggregate.ts` L86 ✔), shown as a count, not a segment.

### 4.3 Chart components (no dependency), `src/components/charts/`
Pure SVG React components, each with `ariaLabel`, a visually hidden summary sentence, and an optional `tableRows` prop rendered behind a "Show as table" `<details>`. Hover **and keyboard focus** show a tooltip (`role="tooltip"`, positioned with the existing portal pattern; hit target larger than the mark). Marks: 4 px rounded data-ends, 2 px gaps between stacked segments, 2 px lines, ≥ 8 px markers. One axis only (never two y-scales). Recessive grid. RTL: time axes run right-to-left (`direction` prop). Each component must also render through `react-dom/server` `renderToStaticMarkup` (used for print): no effects needed for first paint, no `window` access at render.

| Component | Use |
|---|---|
| `ScoreBars` | Last ≤ 5 simulation scores with a dashed pass-mark line and a "pass N" pill; ✓/✗ above bars; empty slots dashed |
| `DayColumns` | Per-day counts (reviews next 7 days; answers last 14 days stacked correct/partial/incorrect); today emphasised |
| `GoalRing` | Single value vs goal (no arc drawn at 0) |
| `WeekGoalBars` | Last 4 weeks vs goal line, ✓ on met weeks |
| `StackedWeeks` | Status ladder per week; order from baseline: Strong, Learning, Review again, Not started (grey on top) |
| `TrendLine` | Weekly rate on a fixed 0–100 % scale, gridlines at 0/50/100, last value labelled |
| `ActivityDots` | 14 dots, filled = active day, today outlined |
| `SegmentBar` | One horizontal stacked bar (Coverage totals, per focus area, today's answers) |

### 4.4 Icons
Add identity keys to `src/constants/iconRegistry.ts` (all must stay unique; registry test enforces it): `left.progress` → `TrendingUp`, `right.learnHow` → `Route`, `right.focusAreas` → `Tags`, `right.weeklyGoal` → `CalendarCheck`. **[VERIFY]** none is already used as an identity or listed in `UTILITY_ICONS`. The ratchet baseline may not grow.

### 4.5 Layout keys and first-visit defaults
Add to the known keys in `src/utils/layout.ts`: `left.progress`, `right.learnHow`, `right.focusAreas`, `right.weeklyGoal`. Remove `left.masteryDetails` from the known keys (Coverage uses a collapsed preview instead, §5 W-6); the reader already drops unknown keys.

| Bucket | New key defaults |
|---|---|
| Desktop tall | `left.progress` **open**; `left.questionMastery` collapsed (its preview bar is visible); `right.learnHow` open, `right.questionBank` open; `right.focusAreas` open, `right.weeklyGoal` open (inside the still-collapsed Learning Goals) |
| Desktop short | `left.progress` collapsed; `right.learnHow` open; others collapsed |
| Mobile / very short | all new keys collapsed except `right.learnHow` (open inside a collapsed section) |

Update the E2E "all top-level headers visible without scrolling on first visit" check to the new structure (§9 E-1).

---

## 5. PR-1 — Workspace UI: panels, labels, controls, Daily Brief, Coverage

Branch `feat/workspace-ui-final` → `dev`. Protected: F-17, F-19, Learning Modes.

**W-0 Baseline.** Run all gates on a clean `dev` with the CI/test env. Fix any genuine failure (not env) before feature work, as its own commit.

**W-1 Panel spacing (§4.1).** Add `PanelStack`; restyle the primitives; remove the ad-hoc dividers; both scroll containers use the same classes. Final left structure:
```
Library
  Performance & Reports  [?]
     Today's Analysis            (left.sessionAnalytics)
     Progress                    (left.progress)        ← placeholder slot in PR-1: not rendered until PR-3
     Question Bank Coverage      (left.questionMastery)
     Daily Progress Reports      (left.dailyReports)
     [Saved focus row]           (plain row, only when it applies today)
  ───────── divider ─────────
  USCIS Knowledge Bank  [?]
     Study Materials             (left.studyBank)
     Official USCIS Media        (left.officialMedia)
```
Final right structure:
```
Controls
  Recommended next step  [?]     (engine on only)
  ───────── divider ─────────
  Learning Modes  [?]
     [This question: <ladder status>]  (plain row, only with a current item)
     How do you want to learn?   (right.learnHow)   — Study / Practice / Interview Simulation radios
     Question Bank               (right.questionBank) — 2008 / 2020 + English reading & writing toggle
  ───────── divider ─────────
  Learning profile  [?]          (engine on only)
  ───────── divider ─────────
  Learning Goals  [?]            (hidden in Interview Simulation mode)
     Focus Areas                 (right.focusAreas)  — description + combobox
     Weekly Learning Goal        (right.weeklyGoal)  — W-9
  ───────── divider ─────────
  Session Utilities
     Clear Conversation (confirmation card) · Download Transcript
```
Learning Goals uses `headingLevel` 2 like the other sections (it is 3 today). The mode-unavailable/pause/resume dialogs keep their behaviour.

**W-2 Copy (§3).** All four locales; `docs/GLOSSARY.md`; retired-terms test; update text-matching tests deliberately.

**W-3 Today's Analysis (D-5, D-6).** Remove `BankProgressBar` from `SessionAnalytics`, with its `ungraded`/`bankSizeUnavailable`/`evidenceCapped` usage. Add a `SegmentBar` titled "Today's answers": correct / partial / incorrect from `evaluation.segments` **counted per answer this session** (not per bank item), scaled to the session's answer count, with counts as text below ("10 correct · 2 partial · 2 incorrect"). At 0 answers, show "Not measured yet". Keep the accuracy/completeness tiles and English block unchanged. **[VERIFY]** `segments` today are per unique item. If so, compute the bar from `attempts`-level counts (`correct`, `partial`, `incorrect` over `rows`) and expose them on `SessionEvaluation` (rename nothing; add `answerCounts`).

**W-4 Learning Modes subsections (D-3).** Move the mode `fieldset` into `PanelSubsection right.learnHow`. Keep the radio semantics, keyboard behaviour, disabled states and the unfinished-interview decision flow exactly. The Question Bank subsection keeps its content.

**W-5 Recommended next step (details + Start persists).** Render the real primary action:
- title (`titleKey`), one-line description;
- a mode chip;
- focus areas, by name via `getFocusCategories`, or "All focus areas";
- "Weekly Learning Goal: N" only when the action carries it;
- "Why this recommendation?", collapsed by default, reusing `ReasonChips` (≤ 3 reasons; a reason with missing params is omitted).

Start sequence (one in-flight guard, double click = one start):
1. Validate the action belongs to the current snapshot. If stale, refresh the plan and do nothing.
2. Persist only what the action carries via `UserSettingsService.patchSettingsColumns`: `preferred_mode`, `learning_goal` (serialized focus), and `question_bank_test_version` / `include_english_simulation` only if present. `weekly_graded_answer_target` is written only for an explicit `set_weekly_target` action.
3. Only after the save succeeds, start the session through the existing `applyRecommendedAction` path.
4. If the save succeeded but the start failed, keep the settings and show "Retry start". If the save failed, don't start, show the error and claim nothing.
5. Record `accepted` only after the start succeeds.

Other devices update through the existing `user_settings` realtime merge. Engine off: section hidden (unchanged). Degraded: "Based on limited data".

**W-6 Question Bank Coverage (D-7).** Rebuild `CategoryMastery.tsx` (keep the file name and export; rename the user-facing title only) inside `PanelSubsection left.questionMastery`.
- **New `PanelDisclosure` prop `collapsedPreview?: ReactNode`.** Rendered below the header **only while collapsed**, not inside the toggle button. Clicking the preview's "View focus area details" link expands the subsection. Keyboard reachable, `aria-controls` the body.
- **Collapsed (preview):**
  - Line 1 totals: `34 Strong · 25 Learning · 2 Review again · 67 Not started` (sum over focus areas, using `toLadder`).
  - One `SegmentBar` for the whole bank, in the status palette, with a legend.
  - Line 2: `61 of 128 seen · 9 due today`.
  - A "View focus area details" link.
  - Header label: `Question Bank Coverage · 2020 (128)`.
- **Expanded:** the same totals and bar, then one row per focus area in normal flow:
  - line 1: title (wraps, never `truncate`), plus a "Needs the most work" marker (Flag icon + text) on the weakest focus area with evidence;
  - line 2: `n Strong · n Learning · n Review again · n Not started` and `seen/pool`;
  - line 3: `SegmentBar` on its own line (never inside the text row);
  - a "n due today" badge only when > 0.
  - A "Hide focus area details" link collapses it.
  - No nested scroll; the panel scrolls.
- **Totals rule:** sum focus-area `statusCounts`. **[VERIFY]** focus-area pools are disjoint in both banks (sum of `poolSize` == `coverage.poolSize`). If they are not, totals come from `plan.coverage.byStatus` (add it to the client progress view and validator, an additive narrowing change, no server change) and the PR states this.
- **Empty states:** engine off → existing engine-off text; no evidence → "Answer a few questions to see your coverage"; degraded → "Based on limited data".
- **Rules:** 2008 and 2020 are never combined; coverage is never called mastery.

**W-7 Daily Brief redesign ("Alternative A", F-19).** Replace the body of `DailyBriefCard.tsx` (keep its props contract, events and apply guard).
- **Desktop:**
```
┌ ☀ Daily Learning Brief                       Tue, Dec 8 · [Practice chip]   ✕ ┐
│ ┌ navy panel ───────────────────────────────────────────────────────────┐ │
│ │  42              78 %              61 / 128                            │ │
│ │  answered        correct           questions seen                      │ │
│ │  this week       this week         in the bank                         │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
│ Today's priorities                                                          │
│  ▸ 9 reviews due today                         (only when dueCount > 0)    │
│  ▸ Rights and Responsibilities — 3 Strong · 6 seen of 14                    │
│  ▸ Geography — 1 Strong · 4 seen of 11         (≤ 2 weakest with evidence)  │
│ ┌ pale-blue recommendation panel ───────────────────────────────────────┐ │
│ │ ▶ <server action title>                                                 │ │
│ │ <one-line description>                                                  │ │
│ │ [ Primary CTA ]   secondary action (text button, visually subordinate)  │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
│ ⌄ Why this recommendation?        (collapsed; ReasonChips, ≤ 3)             │
│ Not now                                          Yesterday's report →       │
└─────────────────────────────────────────────────────────────────────────────┘
```
- **Mobile (< 768 px, via `useMediaQuery`):**
  - single column; compact header, with the mode chip on line 2 if it does not fit;
  - the three metrics stay in one row only when each cell is ≥ 88 px wide, otherwise a 2 + 1 grid;
  - priority rows are 44 px tall;
  - the primary CTA is full width;
  - "Why…" is collapsed;
  - the secondary action, Yesterday's report and Not now stack below;
  - when conversation history exists, priorities collapse behind a "Details" disclosure;
  - the card body scrolls (`min-h-0 overflow-y-auto`) and the CTA row is sticky;
  - no horizontal overflow at 320 px.
- **Data:** nothing invented.
  - Answered / correct this week: `payload.weeklyProgress` (Monday-start account-local week). Correct % = `correct / answered`. When answered = 0, show "Not measured yet".
  - Seen / pool: `payload.seen` / `payload.poolSize`.
  - Priorities: `dueCount`, `focusToday`.
  - Actions: `payload.actions[0..1]`. Engine off → neutral "Start an Interview Simulation" only.
- **Events:** unchanged (`shown` after a successful write; `accepted` after success; `overridden` on the secondary; `dismissed` on Not now; surface `welcome_banner`).
- Remove `window.innerWidth`. Colours from the app palette; the navy panel uses `deep-navy` with `star-white` text (contrast ≥ 4.5:1).

**W-8 Learning profile (collapsed with Edit; Welcome Modal behaviour).**
- **Characterization test first:** snapshot the WelcomeModal step-2 questions, option ids, labels and keyboard behaviour; it must stay green.
- Extract `src/components/onboarding/ProfileQuestion.tsx` **from the working `LearningGoalStep`**, a real extraction with no placeholder.
- In the right panel, every question shows collapsed: label · current answer (or "Not set") · **Edit**. Edit opens only that question (one open at a time) with the same option boxes.
- Selecting an option saves that one field through `onUpdateLearnerProfile`, then collapses immediately and shows the new answer. While pending, the option is disabled. On failure the question stays open with the choice, an inline error and Retry.
- A remote update refreshes collapsed answers but never overwrites an open edit. Latest request wins.
- No "n of 4" counter, no intro, no global save. Fields: `learning_motivation`, `interview_timeframe`, `self_rated_civics`, `spoken_english_level`, `n400_filing_window`, `age_residency_exception` **[VERIFY list against `LearningGoalStep`]**.
- `WelcomeModal` behaviour is unchanged.

**W-9 Weekly Learning Goal (D-8).**
- Subsection body: a number input labelled "Questions per week" and, under it, "Recommended for you: N" (`plan.pacing.proposedWeeklyTarget`), shown only while the engine is on.
- Remove "Suggested weekly target" and "Saved automatically". Show the save error only on failure ("Couldn't save. Retry").
- **Default:** when `weekly_graded_answer_target` is null **and** `interview_timeframe` is answered, call `UserSettingsService.initializeWeeklyGoalIfUnset(proposedWeeklyTarget)` once per user per session (conditional update `is null`; never overwrites). Then refresh the plan.
- Until a value exists, the input shows the recommended value as a placeholder; nothing is saved.
- Clearing the input and leaving the field restores the recommended value (never saves empty). Bounds: integer 1 to 2 147 483 647 (unchanged).
- The `set_weekly_target` action's CTA applies its value explicitly (allowed to overwrite: it is the learner's click).

**W-10 Clear Conversation (D-11).** Rename only; keep the confirmation card; confirm copy states exactly what is removed **[VERIFY]**; focus moves into the card when opened and back to the button on cancel; Escape cancels.

**W-11 Docs.** `features.json` deltas (F-17 right panel, F-19 Daily Brief, Learning Modes), receipt, ADR 0009 addendum for PanelStack, statuses and the collapsed preview.

**PR-1 tests (write red first):**
- **Panel layout**
  - T1.1: `PanelStack` puts exactly n−1 separators between n rendered sections, none when hidden sections are removed, none at the ends.
  - T1.2: both panels use identical scroll-container and primitive classes (class assertion or a snapshot of the class strings).
  - T1.3: no `border-t` between subsections (DOM query inside each section body).
- **Copy:** T1.4 the retired-terms test passes in all four locales; T1.5 locale parity for every new key, and ar-SA contains Arabic script.
- **Today's Analysis:** T1.6 no bank bar or "ungraded" text in the DOM; today's bar counts equal session answer counts; 0 answers shows "Not measured yet".
- **Learning Modes:** T1.7 the two subsections exist with the correct `layoutKey`s; mode radios keep keyboard behaviour; the unfinished-interview dialog still opens.
- **Recommended next step:** T1.8 renders title, mode, focus names / All, reasons collapsed.
  - T1.9 Start sequence: stale snapshot → refresh, no start; double click → one start; save OK + start fail → settings kept, Retry, no `accepted`; save fail → no start; success → `accepted` once; only carried columns written.
- **Coverage**
  - T1.10 collapsed shows the totals, one bar and the link, with no focus-area rows in the DOM.
  - T1.11 expanded shows every focus area; titles wrap (no `truncate`); the bar is a separate block below the text; the due badge shows only when > 0; weakest has icon + text.
  - T1.12 totals equal the sum of focus-area ladder counts (or `byStatus` per the verify branch).
  - T1.13 bar segment widths are non-zero and proportional (a regression test for the broken inline spans).
- **Daily Brief**
  - T1.14 metrics show values or "Not measured yet"; correct % math; seen/pool; priorities ≤ 2 plus due.
  - T1.15 mobile/desktop layouts via the mocked `matchMedia` (no `innerWidth`); metric grid switch below 88 px cells; sticky CTA; no horizontal overflow classes.
  - T1.16 events and apply guard unchanged (existing tests stay green); engine off → neutral start only.
- **Learning profile:** T1.17 collapsed by default; Edit opens one; selecting saves one field and collapses; failure keeps it open with Retry; a remote update does not clobber an open edit; WelcomeModal characterization stays green.
- **Weekly Learning Goal:** T1.18 init only when null and the timeframe is answered; a two-device race never overwrites; placeholder until set; clearing restores; explicit action applies; no "Saved automatically" text.
- **Status ladder:** T1.19 `toLadder` maps all six statuses; every status bar uses the palette tokens (no `emerald|amber` classes in `src/components`).
- **Layout keys:** T1.20 new keys in the defaults table per bucket; the icon registry stays unique; the ratchet does not grow.
- **RTL, dark, 320 px:** T1.21 snapshots for the right panel, the left panel, Coverage and the Brief.

---

## 6. PR-2 — Reporting data, report lifecycle, localized report facts (server + client trigger)

Branch `feat/reporting-data` → `dev`. Protected: F-08, F-17. Contains the **only migration**.

**R-1 Interview Simulation report lifecycle (client, `useConversation.ts`).**
1. Delete the Standard 10-answer milestone (`standardReportDue` and its refs, ~L1687–1724). Practice and Study keep the daily 10-answer cadence unchanged.
2. On `res.examCompleted && res.examReviewId` (~L1631), call `generatePeriodicProgressReport(activeSessionId)` once. The existing serialization guard queues at most one pending run.
3. On an explicit **Start new** while an unfinished simulation exists, after the new start succeeds, regenerate the day's report for the superseded exam's session (idempotent per `(user_id, date)`).
4. Session end or clear during an unfinished simulation does **not** generate a report. Tab close, crash, offline and reload never generate one either.
5. **Catch-up on hydration:** run once after `sessionId` is known. If today's (account-local) latest completed exam `completed_at` is newer than today's report `updated_at` (`.eq('date', today)`), **or** no report exists today but a completed exam does, then generate once via `generatePeriodicProgressReport`. Skip while an unfinished exam is active.
6. A failure keeps the last report; the next terminal event or catch-up retries the same row.

**R-2 Fix weekly stats scoping.** In `fetchWeeklyProgressStats`, filter `graded_answers.test_version` (keep the session-date window), so a bank switch mid-day is counted correctly. Update its tests.

**R-3 Migration** `supabase/migrations/2026121X000000_report_facts.sql` (expand-only):
```sql
alter table public.daily_progress_reports
  add column if not exists report_facts jsonb,
  add constraint daily_progress_reports_report_facts_check
    check (report_facts is null
       or (jsonb_typeof(report_facts) = 'object' and octet_length(report_facts::text) <= 24576));
```
- Existing RLS owner policies cover the new column **[VERIFY select/insert/update policies on `daily_progress_reports`]**.
- Rollback note in the file header.
- `npm run db:verify`, `npm run docs:db`, then regenerate the types.
- No backfill: old reports have `null` facts and render markdown only.

**R-4 `ReportFactsV1` (server-built in `aggregateSession`).** Types in `amplify/functions/shared/reporting/types.ts`, mirrored in the client's `src/types/reportFacts.ts`; one validator on each side; an invalid block → `null` (never synthesized).
```ts
interface ReportFactsV1 {
  v: 1;
  generatedAt: string; accountDate: string; timezone: string;
  language: 'en-US' | 'es-ES' | 'fr-FR' | 'ar-SA';
  testVersion: '2008' | '2020'; engineMode: 'on' | 'off';
  today: { answered: number; correct: number; partial: number; incorrect: number;
           byMode: { mode: 'standard' | 'practice' | 'study'; answered: number; correct: number }[];
           firstTry: { eligible: number; clean: number } | null };            // null when no eligible rows today
  last14Days: { date: string; correct: number; partial: number; incorrect: number }[]; // exactly 14, oldest first, zeros allowed
  weeklyGoal: { weeks: { weekStart: string; answered: number }[];                       // last 4 Monday-start weeks, oldest first
                target: number | null; targetSource: 'learner' | 'recommended' | null;
                daysLeftInWeek: number };
  bankJourney: { weekStart: string; notStarted: number; learning: number; strong: number; reviewAgain: number; poolSize: number }[]; // ≤ 8, same test version
  focusAreas: { categoryId: string; title: string; poolSize: number; seen: number;
                notStarted: number; learning: number; strong: number; reviewAgain: number;
                due: number; strongDelta7d: number | null }[];
  reviews: { dueNow: number; reviewAgain: number; next7: { date: string; count: number }[] } | null; // null when engine off
  simulations: { passMark: number; questionsAsked: number;
                 recent: { completedAt: string; correct: number; incorrect: number; passed: boolean }[]; // ≤ 5, oldest first
                 mostMissed: { categoryId: string; title: string; misses: number; asked: number }[]  // ≤ 2, only when recent.length ≥ 2
               } | null;                                                                             // null when none completed
  firstTry30d: { eligible: number; clean: number;
                 weekly: { weekStart: string; eligible: number; clean: number }[] } | null;          // weekly entries only with eligible ≥ 10
  english: { required: boolean; reading: boolean[]; writing: boolean[] } | null;                     // last ≤ 5 results, oldest first
}
```
Rules for each field (all account-local, active test version only):
- **today:** `graded_answers` for the session (existing aggregation).
- **firstTry:** counts only rows with `attempt_number is not null`. A clean row has `attempt_number = 1 && used_hint = false && reasked is not true` (same rule as `shared/recommendation/evidence.ts` ✔; import it, don't duplicate).
- **last14Days:** grouped by local date from `sessions.local_date` joined to `graded_answers`; the client draws stacked columns.
- **weeklyGoal:** Monday-start weeks (same as `getAccountWeekRange` ✔). `target` = `user_settings.weekly_graded_answer_target`, else `plan.pacing.proposedWeeklyTarget` (source `recommended`), else null.
- **bankJourney:** the **last snapshot of each week** from `learner_progress_snapshots` (same `test_version`), read from its `plan.coverage.byStatus` mapped through the ladder. The current week comes from the current plan. Weeks with no snapshot are omitted (not interpolated).
- **focusAreas:** `strongDelta7d` = the current Strong count minus the Strong count in the latest snapshot at least 7 days old; null if there isn't one.
- **reviews:** `dueNow` = Σ `dueCount`; `reviewAgain` = `byStatus.lapsed`; `next7` = items whose `dueAt` falls on each of the next 7 local dates (today = index 0). Requires `ItemState.dueAt` (on plan items ✔).
- **simulations:** completed `mock_exams` in this test version, **excluding exams that ended early** (superseded by "Start new"). Define naturally finished as `correct_count >= passMark || incorrect_count >= failAtIncorrect || correct_count + incorrect_count >= questionsAsked`, using `plan.examFormat` **[VERIFY this equals the transcript handler's completion rule ~L1740–1850; reuse that function if exported]**. `passed` = `correct_count >= passMark` (same source). `mostMissed` counts `mock_exam_answers.verdict in ('incorrect','partial')` mapped to focus areas through the bank adapter over the `recent` exams.
- **english:** `mock_exams.reading_passed` / `writing_passed` (non-null only) of the recent exams; `required` = `plan.english.required`.
- **No readiness fields of any kind.** Add a test that serializes the facts and asserts none of `readiness|probability|band|projected` appear.
- **Size:** the payload must stay under 24 KB (assert in a test using a maximal fixture: 9 focus areas, 8 weeks, 5 exams).

**R-5 Localized report (F-08).**
- The aggregator reads `user_settings.language` server-side, never from the client (fallback `en-US`).
- A new `aggregateSession/reportCopy.ts` holds every deterministic heading and line in the 4 locales.
- `renderRecommendedAction(plan.primary, language)`.
- Add a language instruction to the Bedrock user prompt and bump `DAILY_REPORT_PROMPT_VERSION` to `daily-report-qualitative-v3`.
- The numeric-content guard on model text stays (Latin digits; test with an ar-SA fixture).
- **Markdown section order** (this is also the text fallback):
  1. Summary
  2. What went well
  3. Today's results
  4. Review health
  5. Weekly Learning Goal
  6. Interview Simulations
  7. First try on your own
  8. What to practice next
  9. Missed or partial questions
  10. Disclaimer
- A section with no data is omitted.
- Facts and markdown are written in **one upsert** of the same row (so they never disagree).
- The embedding is unchanged (from markdown).

**R-6 Plan `reporting` block (for the left-panel Progress).**
- Add an optional `reporting?: { v: 1; review; firstTry30d; activity; simulations }` to `RecommendationPlan`. It is computed in a new `shared/recommendation/reporting.ts` from the same rules as R-4, so **reuse one module for both** (`shared/reporting/compute.ts`, used by the aggregator and the plan).
- `activity` = `{ activeDaysLast14, daysSinceLastMock }` copied from the existing `ActivitySignals` ✔.
- Client: extend `RecommendationProgressView` and its validator with an optional `reporting`; an invalid value → `undefined`.
- Engine off: absent.
- Snapshot persistence stores it inside the plan JSON (size check).

**R-7 History endpoint (D-15).** Remove `readiness`, `readinessLow`, `readinessHigh` from `loadRecommendationHistory` output and from the client `RecommendationHistoryPoint` type. Add an optional `testVersion` filter. Columns and stored data are unchanged. There is still no UI caller.

**R-8 Server copy renames (§3).** Interview Simulation / Weekly Learning Goal in `server-copy.ts`, the prompt lines and the recommendation titles, in four languages.

**R-9 Docs.** F-08/F-17 deltas, `docs/DATABASE.md` (`npm run docs:db`), ADR 0010 "Report facts and reporting block", receipt.

**PR-2 tests:**
- **Report lifecycle**
  - T2.1 a simulation of 1–25 answers triggers zero reports; Practice/Study trigger at 10, 20…
  - T2.2 `examCompleted` (pass, fail threshold, all asked, English complete) triggers exactly one; a duplicate event creates no second row.
  - T2.3 explicit Start new → one update; start failure → none.
  - T2.4 session end / clear / reload during an unfinished simulation → none.
  - T2.5 catch-up: newer exam → one; no report but an exam today → one; report newer → none; unfinished active → none; repeated init → still one.
- **Weekly stats:** T2.6 a mid-day bank switch is counted per answer's test version.
- **Migration:** T2.7 the column exists; the check rejects non-object and > 24 KB; owner-only RLS (another user cannot read or write).
- **Facts**
  - T2.8 each field matches fixtures, including DST week boundaries, empty days, pre-capture rows excluded from first-try, simulations ended early excluded, other test version excluded, `mostMissed` only with ≥ 2 exams, `strongDelta7d` null without a baseline.
  - T2.9 no readiness keys; size < 24 KB.
- **Localization:** T2.10 the localized report in all four languages (snapshot); missing data omits sections; model numbers are still rejected; language read from `user_settings`.
- **Plan:** T2.11 the `reporting` block equals the aggregator facts for the same snapshot (shared module); the validator rejects malformed blocks; engine off → absent.
- **History:** T2.12 responses contain no readiness; the `testVersion` filter works.
- **Server copy:** T2.13 no "Standard Interview" / "graded-answer" in any server copy string (all languages).

---

## 7. PR-3 — Reporting UI: Progress subsection, charted Daily Report, print

Branch `feat/reporting-ui` → `dev`. Protected: F-08 (viewer), F-17 (consumes the plan). Depends on PR-1 + PR-2 merged.

**U-1 Progress subsection** (`src/components/analytics/ProgressPanel.tsx`, inside `PanelSubsection left.progress`, between Today's Analysis and Question Bank Coverage). It must match `Progress_Section_Mockup.html` (owner-approved):
1. **Summary tiles** (3 across, 2 + 1 below 300 px panel width):
   - simulations passed `4/5` (or "—");
   - questions Strong with a `+n` week delta (`strongDelta7d` summed; hidden when null);
   - due today.
   Each tile is a button that scrolls to and focuses its block.
2. **Interview Simulations:**
   - headline: "You passed X of your last N" (N ≥ 2), "You passed your first simulation", or "First simulation done";
   - sub-line: "Last: c of a correct · pass mark p · date";
   - `ScoreBars` (≤ 5);
   - "Most missed in simulations" chips (≥ 2 exams), otherwise the footnote "“Most missed” appears after 2 simulations";
   - a header "Start ▶" link (existing start path);
   - empty state: an explanation plus a **Start Interview Simulation** button.
3. **Reviews:**
   - a big due-today number and a **Review now** button (existing `review_due` action path; hidden at 0);
   - a "need review again — you knew them, then missed them" line when > 0;
   - `DayColumns` for the next 7 days, with the footnote "Scheduled check-ins for the next 7 days";
   - empty: "No reviews scheduled yet".
4. **Weekly Learning Goal:**
   - `GoalRing` with "N to go this week · d days left" or "Goal reached this week ✓";
   - `WeekGoalBars` when there is more than one week of data.
5. **Bank journey:**
   - headline "+n Strong since last week" or "n Strong so far";
   - sub-line "x of y questions started · z to review again" (z omitted at 0);
   - `StackedWeeks` with a legend;
   - a "By area →" link that expands Question Bank Coverage and scrolls to it;
   - empty: "Your journey starts with the first answer".
6. **First try, on your own:**
   - fewer than 10 eligible: "Not measured yet", an unlock bar and "k of 10 answers";
   - 10–29: the number "c of e", the % secondary, an "Early estimate" badge and `TrendLine` when there is more than one week;
   - 30 or more: no badge.
   - Footnote: "no hint, no second try · n = e".
7. **Activity:** "Active on n of the last 14 days", or "Starting today" when n ≤ 1; `ActivityDots`; the footnote "Breaks are normal — short, regular sessions help most." No streak counter anywhere.
8. Footer button: **"Open today's full report →"** opens today's report in the viewer (or "Your first report appears after your first session" when none exists).
- **Data:** only `plan.reporting` plus the plan's coverage. The Weekly Learning Goal uses weekly stats plus the target.
- **States:** engine off → the subsection is hidden; degraded → a "Based on limited data" line at the top.
- The help popover (structured, four locales) explains each block.

**U-2 Daily report viewer with charts** (`ProgressReportViewer.tsx`): it becomes a full report view (desktop modal sized `max-w-3xl`, mobile full-screen sheet).
- If `report_facts` is valid, render the chart sections in this order, with the narrative inserted:
  1. Header (date, modes, narrative one-liner).
  2. **Today at a glance** tiles: answered, correct, first try, `GoalRing`.
  3. **Today's answers** `SegmentBar`.
  4. **Last 14 days** `DayColumns` (stacked).
  5. **Weekly Learning Goal** `WeekGoalBars`.
  6. **Your question bank over time** `StackedWeeks`, with the "+n Strong since last week" line.
  7. **Focus areas** (one `SegmentBar` row per area with ▲/▼ `strongDelta7d`).
  8. **Interview Simulations** `ScoreBars` and most missed.
  9. **Reviews** (`DayColumns` for the next 7 days).
  10. **First try on your own** `TrendLine`.
  11. **English** (✓/✗ markers when `required`).
  12. **What went well** (markdown).
  13. **What to practice next** (with a Start button through the existing action path, shown only for today's report).
  14. **Missed or partial questions** (collapsed list).
  15. Disclaimer.
- Every chart has a takeaway sentence, `n` labels and "Show as table".
- If `report_facts` is null or invalid, render the markdown as today.
- Old reports open unchanged.
- The archive list rows add one line under the date: "14 answered · 10 correct" from the facts, when present.

**U-3 Print / PDF.** `buildPrintDocument` renders the same chart components with `renderToStaticMarkup` into the print HTML. `@page` margins and `break-inside: avoid` apply per chart section; tables are printed instead of tooltips; `lang`/`dir` stay as today. Without facts, print is unchanged.

**U-4 Fetching.** Report queries select `report_facts`; the client validator is applied; no extra request per report.

**U-5 Analytics events** (product analytics only, no learner content):
- `progress_viewed`, `progress_block_opened` (block id), `report_opened` (`has_facts`), `report_table_toggled`, `report_printed`.
- Payload: block id, design version, account date only.
- These events decide later whether the "since last week" line in Coverage is worth adding (out of scope here).

**U-6 Docs.** F-08/F-17 deltas, receipt, screenshots.

**PR-3 tests:**
- **Progress**
  - T3.1 every block in every state (engine off hidden, new learner, week 1, active), driven by fixtures equal to the mockup's three states.
  - T3.2 tiles scroll and focus their block.
  - T3.3 first-try thresholds at 9 / 10 / 29 / 30.
  - T3.4 simulations: ended-early exams are never shown; "most missed" only with ≥ 2 exams; pass/fail always has ✓/✗ text.
  - T3.5 no "streak" text anywhere; the Activity copy is exact.
- **Charts**
  - T3.6 each chart renders via `renderToStaticMarkup` without `window`; aria label and summary exist; the table toggle shows the same numbers.
  - T3.7 the tooltip works on hover and keyboard focus.
  - T3.8 RTL time axis mirrored; dark tokens applied.
- **Report viewer**
  - T3.9 facts present → all sections in order; missing parts omitted; null facts → markdown only; malformed facts → markdown only, no crash.
  - T3.10 print HTML contains SVG charts and tables, escapes all text, and keeps `lang`/`dir`.
- **Analytics:** T3.11 events carry only the allowed fields.

---

## 8. Cross-cutting edge cases (each needs a test where marked)

| Case | Expected |
|---|---|
| Engine off | Recommended next step, Learning profile, Progress and Coverage details hidden or neutral; report facts `reviews: null`, simulations still shown; no invented recommendation (T1.16, T3.1) |
| Degraded plan | "Based on limited data" on Brief, Coverage and Progress (T1.14, T3.1) |
| Bank switched (2008 ↔ 2020) | Every surface shows only the active version; journey and simulations never mix versions (T2.8) |
| First day / no history | Empty states as specified; no zero-percent values (T1.6, T3.1) |
| Answers before evidence capture (pre-2026-11-29) | Excluded from first-try; counted elsewhere (T2.8) |
| Simulation ended by "Start new" | Excluded from the trend, pass/fail and most missed (T2.8, T3.4) |
| Timezone / DST | Week and day boundaries use the account timezone (T2.8) |
| Two devices | Layout CAS (existing); weekly goal init never overwrites (T1.18); recommended Start settings sync via realtime (T1.9) |
| Large font / 200 % zoom / 320 px | No horizontal overflow; titles wrap; tiles reflow 2 + 1 (T1.21, E-3) |
| RTL ar-SA | Mirrored layout and time axes; Latin digits (T1.21, T3.8) |
| Offline / slow network | Saves show retry, never "saved"; report viewer falls back to cached markdown (T1.9, T1.17) |
| Report regeneration the same day | Facts and markdown replaced together in one upsert (T2.2) |

---

## 9. End-to-end (Playwright) — PR-1 and PR-3

Viewports: 1280×800, 1280×700, 1024×600, 390×844; one ar-SA run; dark-mode screenshot set. (The project has a desktop Chrome project; add viewport matrices with `test.use`.)
- **E-1** First visit, no saved layout: every top-level section header is visible without panel scroll in all four viewports; separators only between sections; no divider between subsections (computed style check).
- **E-2** Right panel: the Learning Modes subsections work; the Learning Goals subsections work and are hidden in Interview Simulation mode; profile Edit → select → collapses; weekly goal default appears after the timeframe is answered and survives reload.
- **E-3** Daily Brief at 390×844 and 1280×800: layout per W-7, CTA reachable, no horizontal scroll, accept starts once.
- **E-4** Coverage collapsed shows one bar plus totals; expanding shows every focus area; nothing overlaps at 320 px wide.
- **E-5** Recommended next step Start persists mode/focus (reload and a second browser context show them).
- **E-6** (PR-3) Progress renders all blocks; tiles jump; "Open today's full report" opens a report with charts; Print produces SVG charts.
- **E-7** (PR-2/3) Completing a simulation (a pass case and a fail case) produces exactly one report update; answering 10 or more in a simulation produces none mid-way.

---

## 10. Gates (every PR, from a clean clone)
`npm ci` · `npm run lint` · `npm run typecheck:test` · `npx vitest run` (**full** suite) · `npm run verify:governance` · `npm run build`; in PR-2 also `npm run db:verify` and `npm run docs:db:check`; Playwright for PR-1 and PR-3. Paste the exact commands and exit codes. State plainly what could not run (no local Supabase, no physical device) and why. Never claim a check passed that did not run.

---

## 11. Builder self-check checklists (tick every box in the PR description)

### PR-1 checklist
- [ ] W-0: clean-`dev` gate results recorded; genuine failures fixed or explained
- [ ] Both panels use `PanelStack`; separators only between sections; none between subsections; identical classes in both panels
- [ ] Ad-hoc `border-t` dividers removed (`LeftPanel` ~L309/L322, `RightPanel` ~L550/L607); right container no longer uses `gap-3`
- [ ] Panel titles "Library" / "Controls" on desktop and mobile; mobile middle tab still "Chat"
- [ ] Every §3 string updated in four locales; new keys added; glossary added; retired-terms test green
- [ ] Today's Analysis: bank bar removed; today's answers bar added; 0 → "Not measured yet"
- [ ] Learning Modes: "How do you want to learn?" and "Question Bank" subsections; mode behaviour unchanged
- [ ] Learning Goals: "Focus Areas" (+ description) and "Weekly Learning Goal" subsections; no "Saved automatically"; no "Suggested weekly target"
- [ ] Weekly goal init via `initializeWeeklyGoalIfUnset` only when null and the timeframe is answered; placeholder; clear restores
- [ ] Recommended next step shows real details; the Start sequence persists only the carried columns, then starts; failure paths covered
- [ ] Learning profile: collapsed rows with Edit; one open at a time; save then collapse; WelcomeModal characterization test green
- [ ] Coverage: collapsed preview (totals plus one bar); expanded lists every focus area with details; bar renders with real widths; palette tokens
- [ ] Daily Brief redesigned per W-7 desktop and mobile; `window.innerWidth` gone; events unchanged
- [ ] "Clear Conversation" with the confirmation card and exact copy
- [ ] Status palette tokens added; no `emerald`/`amber` status classes remain
- [ ] New layout keys and icons; defaults table updated; registry unique; ratchet not grown
- [ ] RTL, dark, 320 px, 200 % zoom checked; screenshots attached (desktop/mobile × light/dark × LTR/RTL)
- [ ] Every [VERIFY] in §3 and §5 answered in the PR description
- [ ] features.json, receipt and ADR addendum match tested behaviour only
- [ ] All gates green (or the reason it couldn't run stated)

### PR-2 checklist
- [ ] Interview Simulation no longer reports every 10 answers; reports at completion, explicit Start new and catch-up only
- [ ] Session end / clear / reload during an unfinished simulation creates no report
- [ ] Weekly stats filter answers by `graded_answers.test_version`
- [ ] Migration expand-only, size check, rollback note; `db:verify` and `docs:db` run; types regenerated; RLS verified
- [ ] `ReportFactsV1` built by one shared module used by both the aggregator and the plan `reporting` block
- [ ] Simulations ended early excluded; pass rule reused from the transcript handler
- [ ] First-try uses the `evidence.ts` rule and excludes rows without `attempt_number`
- [ ] No readiness in facts, plan reporting or history responses (tests)
- [ ] Report fully localized from `user_settings.language`; prompt v3; numeric guard still enforced
- [ ] Facts and markdown written in one upsert
- [ ] Server copy renamed (Interview Simulation, Weekly Learning Goal) in four languages
- [ ] Payload < 24 KB with a maximal fixture
- [ ] ADR 0010, F-08/F-17 deltas, DATABASE docs, receipt
- [ ] All gates green (or the reason stated)

### PR-3 checklist
- [ ] Progress matches the approved mockup block by block, including all three learner states
- [ ] Tiles jump to blocks; every chart has a takeaway, `n`, a tooltip (hover + keyboard) and a table view
- [ ] First-try thresholds 10 / 30; "Early estimate" badge; no streak text anywhere
- [ ] Report viewer renders charts from `report_facts`; markdown fallback for null/invalid/old reports
- [ ] Print/PDF includes the same charts (static SVG) and tables
- [ ] Charts work in RTL (mirrored time axis), dark mode and at 320 px
- [ ] Analytics events carry only the allowed fields
- [ ] Docs, receipt and screenshots attached
- [ ] All gates and Playwright green (or the reason stated)

---

## 12. Acceptance criteria (the owner will check these)

1. On desktop and mobile, the left panel reads **Library** and the right panel **Controls**. Sections in both are separated by the same divider and the same spacing, and subsections inside a section are evenly spaced with no dividers.
2. All labels in §3 appear in all four languages, and no retired term appears anywhere in the UI.
3. **Today's Analysis** shows today's answers with no bank bar; **Question Bank Coverage** collapsed shows one bar with totals, and expanded shows every focus area with its details and a working bar.
4. **Learning Modes** has "How do you want to learn?" and "Question Bank"; **Learning Goals** has "Focus Areas" (with its description) and "Weekly Learning Goal"; there is no "Saved automatically" and no "Suggested weekly target".
5. The **Weekly Learning Goal** is pre-filled from the learner profile and the recommendation engine once the interview timeframe is answered, and it is never overwritten afterwards.
6. **Learning profile** questions are collapsed with Edit; choosing an answer saves and collapses, exactly like the Welcome Modal choices.
7. **Recommended next step** shows the actual next step; Start saves the recommended settings, which appear on another device.
8. The **Daily Brief** matches the W-7 layout on desktop and mobile.
9. An **Interview Simulation** creates or updates the daily report only when it ends (pass/fail threshold or all questions asked) or when the learner explicitly starts a new one, never every 10 questions.
10. The **daily report** is in the learner's language and shows the charts in §7 U-2, with a working table view and the same charts in the printed PDF. Older reports still open.
11. The **Progress** subsection matches the approved mockup in all states, light and dark, LTR and RTL.
12. No readiness score, composite grade or streak appears anywhere. Every rate shows its `n`; thin evidence says "Not measured yet".
13. Gates are green with the evidence pasted; every [VERIFY] is answered in the PR.

---

## 13. Stop-and-ask conditions [STOP]
- A dependency, RPC, extra migration, new recommendation surface/event or API contract change beyond PR-2's listed additions is needed.
- The completion/pass rule in the transcript handler cannot be reused or disagrees with §6 R-4.
- Focus-area pools overlap **and** `byStatus` is not available on the plan.
- `clearSession` deletes more than the conversation (the copy would be misleading).
- The first-visit E2E cannot fit all section headers at a listed viewport after one default adjustment.
- Native-language review is unavailable for a string that carries a rule (weekly goal, pass mark, disclaimer).
- Any protected invariant would be weakened, or a previously passing test must change for a reason not listed here.

## 14. Out of scope
- Writing `mock_exams.status = 'abandoned'`.
- A readiness score, composite score, grade, streak or peer comparison.
- A "since last week" line in Question Bank Coverage (decided later from the U-5 analytics).
- Backfilling `report_facts` for old reports.
- A chart library.
- Renaming DB columns, API fields, i18n keys or locale codes.
- Capturing learner self-confidence.
