# ImmiGO Workspace Layout, Cards & Learning Controls — Build Plan (FINAL, builder-ready)

Baseline: **iteration 37**, branch **`dev` only**. Desktop and mobile are acceptance criteria everywhere.
Supersedes: `ImmiGO_Workspace_Cards_Panels_Learning_Controls_Implementation_Plan.md` (kept as background; where they disagree, this file wins).
Verified against code: ✔. Not confirmed, builder must check first: **[VERIFY]**. Needs the owner's yes: **[NEEDS APPROVAL]**.

---

## 0. Rules of engagement

1. Work on **`dev` only**. Create feature branches from `dev` and open PRs **into `dev`**. Never touch `main`, never merge, never deploy, never force-push. Record the starting `dev` SHA in each PR.
2. Follow `AGENTS.md`, `docs/CONSTITUTION.md`, `docs/CHANGE_POLICY.md`, `docs/TESTING.md`. Protected features (F-19 cards, F-17 recommendation, the Learning Modes feature, F-07 message persistence) need red-then-green tests, a change receipt, and a `features.json` update in the same PR.
3. **No new npm dependencies.** Migrations only where this plan says so (PR-1 migration, expand-only, with rollback note, `npm run db:verify`, `npm run docs:db`). No new recommendation surfaces/events, no RPCs.
4. The server recommendation plan stays the only recommendation authority. The client never invents a recommendation, a metric, or a score. Missing evidence is "Not measured", never 0%.
5. Locales are `en-US`, `es-ES`, `fr-FR`, `ar-SA`. **There is no `ar-AR` anywhere in the code** (the original plan's claim is wrong). Do not rename locales. Use `useDirection()` (exists) in every file you touch instead of `i18n.language === 'ar-SA'`. Every new string goes in all four locales; flag uncertain Arabic for owner review.
6. Never use `window.innerWidth` for layout. The app breakpoint is `useMediaQuery('(min-width: 768px)')` (desktop) in `App.tsx`; use it (or CSS) everywhere. `HelpPopover` and `DailyBriefCard` currently use `window.innerWidth < 640`, which is not reactive and disagrees with the app breakpoint: fix both.
7. One PR per section below, in order. Each PR is green on its own: `npm run lint`, `npm run typecheck:test`, `npx vitest run`, `npm run verify:governance`, `npm run build`; also `npm run db:verify` and `npm run docs:db:check` where a migration exists; Playwright for PRs marked **[E2E]**. Report exact commands and exit codes. Never claim a check passed if it did not run (for example no local Supabase, no physical device).
8. Do not refactor beyond what a PR lists. Do not change `WelcomeModal` behavior.

---

## 1. Verdict on the original plan (checked against iteration 37)

| Original claim / requirement | Verdict | Evidence and consequence |
|---|---|---|
| Locale is `ar-AR` | **False** | Locale folders are `ar-SA, en-US, es-ES, fr-FR`; `ar-AR` appears in no source file. |
| `HelpPopover` exists; extend it | **True, with defects** | It renders **inline** with `absolute` (`end-0 top-full`) inside the panel, so panel `overflow` clips it. Its mobile branch is `fixed` inside the same subtree (breaks under any transformed ancestor) and uses `window.innerWidth < 640`. It already exists on **Learning Modes, Learning Profile, Learning Goals**; the three new triggers are Performance & Exports, USCIS Knowledge Bank, Recommended Next Step. Its body is a single `<p>`, too thin for "explanation cards". |
| z-index: popover above cards; modals above popovers | **Contradicted by current tokens** | `tailwind.config.js`: `card 40, modal 50, popover 60, toast 70`, so popover is **above** modal. 11 raw `z-50` usages exist (modals/overlays). |
| Cards must be in front of App Status and Focus | **Half true** | Report **sheet** slot is `relative z-card` (OK). The **banner** slot (Daily Brief, Resume) has **no z-index and is not positioned**, so the status island (`absolute z-30`) and the desktop Focus button (`absolute … z-30`) paint over it. `CardFrame` papers over this with `max-sm:pt-16` on mobile. |
| Cards scroll when content overflows | **Partly done** | Sheet slot has `overflow-y-auto`. Banner slot is `shrink-0 min-h-0` or `flex-1 min-h-0` with **no scroll owner**, so a tall Daily Brief clips. |
| Daily Brief: redesign per Alternative A | **Current card is the previous design** | `DailyBriefCard` uses `<details>` on mobile and `window.innerWidth`. Payload already has `categories, strong, seen, poolSize, dueCount, focusToday, yesterdayReport, weeklyProgress, weeklyTarget`. The "Alternative A" mock itself is not in the repo: this plan specifies it fully (§4, PR-2). |
| "Answered today / Accuracy today" tiles | **Flawed** | The Brief shows on the **first open of the account-local day**, so "today" is 0/empty almost every time. Use the 7-day scope (`fetchWeeklyProgressStats`, already in the payload). See O-B. |
| Panel/section state "memorized across devices" via an existing JSON field | **No such field** | `user_settings` has no layout/preferences JSON column. `leftCollapsed/rightCollapsed` are `useState(false)` in `App.tsx`; section toggles are local `useState`; the right panel has **no collapsible sections at all**. A migration is required. |
| "Patch-based writes so devices don't overwrite each other" | **Important and under-specified** | `AuthContext.updateUserSettings` upserts the **entire** settings object from the local cache (`settingsToRow`) on every save. A stale device saving any setting would overwrite a newer layout or weekly goal. The new column must be **excluded from `settingsToRow`** and written by a targeted column update (see §3.4). A `user_settings` realtime channel already merges remote rows into local state, which gives live cross-device sync for free. |
| Right panel sections to persist | **Wrong list** | Real sections: Recommended Next Step, Learning Modes (with the Question Bank / test version + English toggle inside it), Learning Profile, Learning Goals (focus areas + weekly target; hidden in Standard), Utilities. No separate "Weekly Learning Goal" section exists. |
| Unique icon per section, never repeat any icon app-wide | **Feasible for identities, not literally for actions** | 65 distinct lucide icons in 37 files. `Target` is used **7 times** (Recommended Next Step, Learning Profile, Learning Goals, mastery "weakest", report strengths, focus card), `BookOpen` 3, `SlidersHorizontal` 4. But `X`, `Download`, `Send`, `Trash2`, `Check`, `Loader2`, chevrons repeat because they are the **same action**; forcing different glyphs would hurt usability. See contract §3.3 / O-I. |
| Question Bank Mastery redesign | **Confirmed gap** | `CategoryMastery` shows **all category rows by default**; each row is a single `flex justify-between` that holds the title, the bar, the badge and the count, so the bar competes with the text and titles `truncate`. No "View category details" disclosure. |
| Standard Interview report only at interview end | **Confirmed, with a surprise** | Today Standard reports fire **every 10 answers of the exam** (`standardReportDue`, `useConversation` ~L1687-1724) and at session end/clear (`completeSession` at ~L2494 and ~L2936, also mid-exam). The exam ends when the server returns `examCompleted` (`civicsPassed \|\| incorrect >= failAt \|\| nextIndex >= maxQuestions`, then English if enabled). **No code ever writes `mock_exams.status = 'abandoned'`.** Starting a new interview (`action 'new'`) closes every unfinished exam as **`completed`** by design ("so no learner progress is left in limbo"). So "abandon" has no persisted terminal state; see O-A. |
| "Report create/update only at terminal event" via a new typed event / schema | **Overbuilt** | `daily_progress_reports` is one row per `(user_id, date)`, upserted idempotently by `aggregateSession`. Reuse `generatePeriodicProgressReport` / `completeSession`; add triggers and a catch-up. No schema change. |
| Recommended Next Step "Start" persists settings cross-device | **Not true today** | `applyRecommendedAction` → `startModeWithFocus` starts the session and posts the focus to the Lambda for that session; it does **not** persist `preferred_mode`, `learning_goal`, or the weekly goal to `user_settings`. The Right Panel button shows only the label; no action details. |
| Weekly target default from profile + engine | **Engine already computes it** | `pacing.proposedWeeklyTarget` (server): `timeframe == null ? 20 : dailyTarget*5`. The "Suggested weekly target: N" line renders this. The engine also emits a `set_weekly_target` action (param `suggestedWeeklyTarget`) when `weeklyTarget === null`, whose UI intent only opens the Learning Goals panel. DB/API column stays `weekly_graded_answer_target`. |
| Rename "Weekly graded-answer target" everywhere | **Scope is bigger than the panel** | en/es/fr/ar `conversation.json` (`weeklyTargetLabel`, `suggestedWeeklyTarget`, `learningGoalsAutoSave`, `PACE_SUGGESTION` copy), `ApplicationSettingsModal`, `types/settings.ts` comment, transcript Lambda prompt text (`handler.ts` ~L657, `turn-interpreter.ts` ~L355), `docs/features.json`, `docs/FEATURES.md`, tests. |
| Learning profile collapsed questions with Edit | **Not done** | Right panel renders `LearningGoalStep variant="panel"` with all questions expanded. |
| First-visit defaults by measuring height at runtime | **Fragile** | A measure-then-collapse loop depends on async data and flickers. Use a deterministic table (§3.5). |

---

## 2. Owner decisions (assumed defaults; confirm or override)

| ID | Decision | Assumed default | If you decide otherwise |
|---|---|---|---|
| **O-L** | Layout preference scope across devices | Stored **per device class** (`desktop` ≥ 768px, `mobile` < 768px). A layout you tuned on a big desktop never forces mobile into a scrolling wall, while desktop↔desktop and phone↔phone still sync. | A single shared layout is simpler but will overflow on small screens. |
| **O-M** | Migration for layout | **Approved by requirement 6** (cross-device is impossible without storage): add `workspace_layout jsonb` + `workspace_layout_rev integer` to `user_settings`. No RPC. | Without it, layout is device-local only. |
| **O-B** | Daily Brief metric scope | **Last 7 account-local days**, labeled "This week". | "Today" scope would show empty values at first open. Lifetime needs a new aggregate. |
| **O-A** | What "abandon" means | **Learner explicitly chooses Start new while an unfinished interview exists** (the only path that ends an unfinished exam). Report is updated at that moment. Closing the tab, crashing, going offline, or ending the session mid-exam is **not** abandonment and does **not** create a report. We do **not** write `abandoned` (that would change returning-score/intro/history semantics). | Writing `abandoned` needs a separate approved change and test rewrite. |
| **O-W** | Weekly Learning Goal default | Auto-initialize **once**, only when no goal exists **and** the learner's interview timeframe is answered, using the server's `proposedWeeklyTarget`. Never overwrite. Clearing the field restores the recommended value (a goal always exists afterward; "tracking disabled" is no longer a user state). | A marker column (`weekly_goal_source`) would allow re-defaulting after profile changes; needs another migration. |
| **O-I** | Icon uniqueness | **Identity icons** (sections, subsections, cards, features, nav) are globally unique and test-enforced. **Action/utility glyphs** (close, chevrons, download, send, delete, copy, check, loader, external link, search, show/hide, back/forward, help trigger, warning) intentionally repeat, because the same action must look the same everywhere. | Literal "no repeat at all" is possible but makes identical actions look different. Not recommended. |
| **O-Z** | Popover vs modal order | `card 40 < popover 55 < modal 60 < toast 70`. A popover is always above cards and panels; true modals sit above popovers. Open popovers close when a modal opens. | Matches requirement 4 for everything a popover can be opened from. |

---

## 3. Design contracts

### 3.1 Layered panel surfaces (Common Region + Surface Elevation + restrained Color Blocking)
Keep layout, order and interaction model. Only change visual grouping, with semantic tokens (no scattered hex), light and dark.
- **Level 1 main section** (Performance & Exports, USCIS Knowledge Bank, Recommended Next Step, Learning Modes, Learning Profile, Learning Goals, Controls): pale-blue region (`art-blue-50` light; a low-alpha `art-blue-900` surface dark), `rounded-2xl`, `p-3`, `gap-3` between sections, no heavy borders, title weight + registry icon + chevron.
- **Level 2 subsection** (Session Analytics, Question Bank Mastery, Daily Progress Reports, Study Bank, Official USCIS Media, Question Bank): white surface (`star-white`/`gray-800`), `rounded-xl`, subtle `shadow-sm` **or** a 1px tonal border (not both), `p-2.5`, same header/chevron alignment, expanded content stays inside the card.
- **Level 3 controls/content:** existing blue selected states unchanged; separators or zebra rows only for long repeated lists (reports, resources). Do not tint nested rows blue.
- Tokens in `tailwind.config.js` (`theme.extend.colors`/CSS vars): `panel-section-surface`, `panel-subsection-surface`, `panel-selected-surface`, `panel-section-text`, `panel-subsection-text`, `panel-section-accent`, `panel-divider`, `panel-section-shadow`. Map to the existing palette and dark-mode variables.
- Two primitives: `PanelSection` and `PanelSubsection` (`src/components/panels/`): header button (`aria-expanded`, `aria-controls`, 44px hit area, focus ring), registry icon, optional help slot (`HelpPopover`), body region. Panels pass keys; primitives read/write expansion through the layout hook (§3.4).
- Verify contrast (≥ 4.5:1 text, 3:1 UI), focus-visible, RTL (logical utilities only, no `left/right`), large font, 320px.

### 3.2 Layering (z-index) and portals
Single documented scale in `tailwind.config.js` (`theme.extend.zIndex`): `panelHeader 10`, `island 30`, `card 40`, `popover 55`, `modal 60`, `toast 70`. Migrate the 11 raw `z-50` overlays to `z-modal`, panel sticky headers to `z-panelHeader`. Add a test that fails on new raw `z-[0-9]` utilities in `src/**/*.tsx` (allowlist for the existing in-component `z-0/10/20` stacking inside a single component).
- **Cards above status and Focus:** make `card-banner-slot` and the sheet slot **positioned with `z-card`**, in the same stacking context as the island and the Focus button (both are children of `<main class="relative">`; check no ancestor between creates a context). Remove `max-sm:pt-16` from `CardFrame` once the island no longer overlaps (the island auto-hides for the card or sits behind it). While a card is shown, the island and Focus must not be clickable through it (`pointer-events` follows paint order; add a test).
- **Portal rule:** `HelpPopover` content renders via `createPortal(…, document.body)` (portal already used in `MicConsentModal`). Position from the trigger's `getBoundingClientRect()`; **flip and shift** within the visual viewport; recompute on scroll (capture), resize, `visualViewport` resize, and content size change (`ResizeObserver`); `max-height` with internal scroll; RTL-aware (`dir` from `useDirection`). No new dependency (no floating-ui is installed). Below `md`: bottom sheet (portal, scrim, focus trap, safe-area padding).
- Keyboard: trigger `aria-expanded`/`aria-controls`/`aria-haspopup="dialog"`; Enter/Space toggle; Escape closes and returns focus to the trigger; outside click closes but clicking inside never does; Tab stays inside only for the mobile sheet. Popovers close on route/modal open, panel collapse, and section collapse.
- **Explanation card content** (extend `HelpPopover` with structured slots; keep the existing children API working): title, one-line purpose, optional list of options each with a one-line meaning, optional "When to use it" and "Good to know" lines. Distinct from Daily Brief styling. All text in the four locales.

### 3.3 Icon contract (O-I)
- `src/constants/iconRegistry.ts` exports `IDENTITY_ICONS` (key → lucide component) and `UTILITY_ICONS` (allowlist of repeatable action glyphs).
- **Identity keys (all must map to distinct icons):** `left.panel`, `left.performance`, `left.sessionAnalytics`, `left.questionMastery`, `left.dailyReports`, `left.knowledgeBank`, `left.studyBank`, `left.officialMedia`, `right.panel`, `right.recommendedNextStep`, `right.learningModes`, `right.questionBank`, `right.learningProfile`, `right.learningGoals`, `right.controls`, `card.dailyBrief`, `card.resume`, `card.interviewReport`, `mastery.weakest`, `report.strengths`, `report.focusAreas`, `focus.onboarding`, and the existing nav/identity icons found by the audit (header, notifications, account, subscription, help, invite…).
- Suggested semantics (audit before assigning; names are lucide candidates, not mandatory): performance `ChartNoAxesColumn`/`BarChart2` (kept for Performance only), session analytics `Activity`, question mastery `Layers`, daily reports `FileText`→`CalendarDays` (keep one), knowledge bank `Landmark`, study bank `GraduationCap`, official media `Clapperboard`, recommended next step `Compass`, learning modes `SlidersHorizontal` (only here), question bank `Library`, learning profile `UserRoundCog`/`IdCard`, learning goals `Target` (only here), controls `Wrench`, daily brief `Sunrise`/`Sparkles` (one), resume `RotateCcw`, interview report `ClipboardCheck`, weakest-category `Flag`, strengths `Medal`, focus onboarding `Crosshair`.
- **Enforcement (tests):** (1) registry identity values are unique; (2) a source scan over `src/**/*.tsx` (excluding `__tests__`): every `lucide-react` import that is not in `UTILITY_ICONS` must be imported only by `iconRegistry.ts`, and components use `IDENTITY_ICONS.x`; (3) every key in the section map used by `PanelSection/PanelSubsection` exists in the registry. The 4 current duplicates among non-utility icons (`Target`, `BookOpen`, `SlidersHorizontal`, `Sparkles`, `MessageSquare`, `Mic`, `Mail`, `Share2`, `Settings`, `LogOut`, `Bell`, `LifeBuoy`, `CreditCard`, `Play`, `User`, `CircleHelp`) are resolved in PR-1 where they are identities, or classified as utility if they are actions. Anything that cannot be resolved safely goes in a **ratchet baseline file** that may only shrink; the PR lists it.
- Visible text labels always remain; icons never carry meaning alone; icons are `aria-hidden`.

### 3.4 Layout preference storage and sync
**Schema (PR-1 migration, expand-only):** `alter table public.user_settings add column workspace_layout jsonb, add column workspace_layout_rev integer not null default 0;` with `check (workspace_layout is null or (jsonb_typeof(workspace_layout) = 'object' and octet_length(workspace_layout::text) <= 4096))`. RLS: existing owner policies on `user_settings` already cover new columns (same note as the learner-profile migration). Rollback note in the file header. Update `types/settings.ts`, `UserSettingsRow`, `userSettingsRowToSettings`, regenerate db docs.
**Shape (flat keys, version 1):**
```json
{ "v": 1,
  "desktop": { "left.collapsed": false, "right.collapsed": false,
    "left.performance": true, "left.knowledgeBank": true, "left.sessionAnalytics": true,
    "left.questionMastery": true, "left.masteryDetails": false, "left.dailyReports": false,
    "left.studyBank": false, "left.officialMedia": false,
    "right.recommendedNextStep": true, "right.learningModes": true, "right.questionBank": true,
    "right.learningProfile": false, "right.learningGoals": false, "right.controls": false },
  "mobile": { "...same keys..." } }
```
Only keys the learner actually changed are stored; missing keys fall back to the §3.5 default for that device class and height bucket. Unknown keys and non-boolean values are dropped on read (forward compatible).
**Write path (important):** the new columns are **excluded from `settingsToRow`** so the existing whole-row upsert can never overwrite them from a stale cache. A new `UserSettingsService.patchWorkspaceLayout(supabase, userId, patch, seenRev)` does `update … set workspace_layout = merged, workspace_layout_rev = seenRev + 1 where user_id = :id and workspace_layout_rev = :seenRev` (compare-and-swap). 0 rows updated means another device wrote first: refetch the row, re-apply this device's pending keys on top (last-writer-wins per key), retry up to 3 times, then keep the local value and show the retry affordance. Merge is per key, so two devices changing different sections never lose each other's change.
**Client (`useWorkspaceLayout` hook):** (1) read local cache `immigo.layout.v1:{userId}` synchronously for first paint, (2) reconcile with the server value when settings load (server wins per key unless a local write is pending), (3) apply realtime updates from the existing `user_settings` channel (no new subscription), (4) writes are optimistic, coalesced in a 400 ms window, queued so patches apply in order, cancelled on sign-out/account switch (the cache key includes `userId`), (5) a failed write keeps the UI state, retries on the next sync, and shows a small retry affordance (not a silent revert), (6) malformed JSON, missing storage, or quota errors fall back to defaults without throwing. Do not persist popover/modal/loading/focus/scroll state.
**Focus mode:** `leftCollapsed && rightCollapsed` stays the definition; the Focus button writes both `left.collapsed` and `right.collapsed` in one patch.

### 3.5 First-visit defaults (deterministic, per device class and height bucket)
Applied **only per key that has no saved value**, never after the learner has customized that key, never on resize after first render of a session (the bucket is read once per mount; saved keys always win). Height bucket uses the viewport content height of the panel region (`window.visualViewport?.height ?? innerHeight` minus the app header), read once.

| Bucket (panel content height) | Left defaults (open) | Right defaults (open) |
|---|---|---|
| Desktop tall ≥ 780px | Performance, Knowledge Bank, Session Analytics, Question Mastery summary; Mastery details, Daily Reports, Study Bank, Media **closed** | Recommended Next Step, Learning Modes (+ Question Bank open); Learning Profile, Learning Goals, Controls **closed** |
| Desktop short 560–779px | Performance, Knowledge Bank; **all subsections closed** | Recommended Next Step, Learning Modes (Question Bank closed); rest closed |
| Mobile (any) | Performance only; Knowledge Bank closed; all subsections closed | Recommended Next Step only; rest closed |
| Very short < 560px | Performance closed too if headers would not fit | Recommended Next Step closed too |

Rationale: priority = "what to do next" and "how am I doing" first. All section **headers always remain visible** in the first viewport; only bodies collapse. Add a pure `computeDefaultLayout(deviceClass, heightBucket)` function (no DOM) with a unit test per row, plus an E2E check that at 1280×800, 1280×700, 1024×600 and 390×844 every top-level header is inside the viewport with no panel scroll on first visit with no saved layout. (Panel header heights are fixed by the primitives, so the table is verifiable; if the E2E shows a bucket does not fit, collapse the next-lowest-priority section for that bucket and update the table.)

### 3.6 Weekly Learning Goal (O-W)
- **UI term:** "Weekly Learning Goal" everywhere user-facing (see §1 list incl. the Lambda prompts and docs). Storage/API field stays `weekly_graded_answer_target`. Remove "Suggested weekly target: N" and "Saved automatically". Keep error text ("Couldn't save. Retry") only on failure.
- **Default:** the engine's `pacing.proposedWeeklyTarget` (derived server-side from the learner's interview timeframe, workload and study days). Initialize **once** when `weekly_graded_answer_target` is null **and** `interview_timeframe` is answered (otherwise the engine falls back to 20, which would freeze a profile-blind number): use a conditional column update `update user_settings set weekly_graded_answer_target = :n where user_id = :id and weekly_graded_answer_target is null` (new `UserSettingsService.initializeWeeklyGoalIfUnset`), so two devices can never overwrite a value the learner already chose. After the write, refresh the plan (existing `refreshRecommendationPlan`). Until initialized, the field shows the recommended value as a **placeholder**, not saved. Never overwrite an existing value on later plan refreshes or profile changes. Clearing the input restores the recommended value (min 1, integer, same max as today).
- Bounds/rounding come from the engine; the client validates `1 ≤ n ≤ 2_147_483_647` as today.
- `set_weekly_target` recommendation action: its CTA now **applies** `suggestedWeeklyTarget` through the same conditional/explicit write (explicit accept may overwrite, because it is the learner's click) and confirms inline, instead of only opening the panel. With the default init this action rarely appears.

---

## 4. Pull requests

### PR-1 — Panel foundation: surfaces, icons, layering, popovers, persisted layout
Branch `feat/workspace-panel-foundation` → `dev`. Files: `tailwind.config.js`, `src/index.css`, `src/components/panels/{PanelSection,PanelSubsection}.tsx`, `src/constants/iconRegistry.ts`, `src/components/help/HelpPopover.tsx`, `LeftPanel.tsx`, `RightPanel.tsx`, `CenterPanel.tsx`, `cards/CardFrame.tsx`, `cards/CardHost.tsx`, `src/hooks/useWorkspaceLayout.ts`, `src/services/userSettingsService.ts`, `src/types/settings.ts`, `src/context/AuthContext.tsx` (merge new column on read only), `src/App.tsx` (replace collapse `useState` with the hook), new migration, locales (4), tests, `docs/features.json`, a new `docs/adr/0009-workspace-panel-foundation.md`.
1. **Layered surfaces** (§3.1) via `PanelSection/PanelSubsection`; preserve order and content. Right panel gains collapsible sections: Recommended Next Step, Learning Modes (with Question Bank as its own collapsible subsection containing test version + English toggle), Learning Profile, Learning Goals, Controls. Left panel sections/subsections adopt the primitives (current toggles keep working).
2. **Icon registry** (§3.3), migrate identity icons across the app, add the enforcement tests and the ratchet baseline.
3. **Layering** (§3.2): tokens, migrate raw `z-50`, banner slot positioned `z-card`, island/Focus behind cards, remove the `max-sm:pt-16` hack, add card scroll ownership: the card slot is `flex min-h-0 flex-1 flex-col` and the card body is `min-h-0 overflow-y-auto overscroll-contain` with the primary action row sticky at the bottom with bottom padding so it never covers content; composer never covered; `dvh/svh` and safe-area insets, no fixed pixel heights.
4. **HelpPopover** rewrite (§3.2): portal, collision handling, structured content, reactive breakpoint. Add triggers on **Performance & Exports, USCIS Knowledge Bank, Recommended Next Step** with new localized content; migrate the three existing popovers to the structured format.
5. **Layout persistence** (§3.4, §3.5): migration, service, hook, defaults function, App wiring (replace `leftCollapsed/rightCollapsed`), realtime merge, first-visit defaults.
6. Settings write hygiene: `settingsToRow` excludes `workspace_layout*`; add a test that proves a stale full-row upsert does not change them.
Acceptance: T-1.* and E-1.*. Screenshots (desktop/mobile, light/dark, LTR/RTL) in the PR.

### PR-2 — Daily Learning Brief and Question Bank Mastery
Branch `feat/daily-brief-mastery-redesign` → `dev` (after PR-1). Files: `cards/DailyBriefCard.tsx` + new small parts under `cards/brief/`, `hooks/useDailyBrief.ts`, `utils/cards/cardTypes.ts`, `analytics/CategoryMastery.tsx`, `LeftPanel.tsx`, locales, tests, `docs/features.json` (F-19 notes).

**A. Daily Brief ("Alternative A") — desktop**
```
┌────────────────────────────────────────────────────────────────────┐
│ ☀ Daily Learning Brief                     Tue, Dec 8 · Practice  ✕ │  header: icon, title, account-local date,
│                                                                      │  recommended-mode chip (server action), Not now (✕)
│ ┌─ navy progress panel ──────────────────────────────────────────┐ │
│ │  42            78%              61 / 128                       │ │  answered this week · accuracy this week · seen in bank
│ │  Answered      Accuracy         Questions seen                 │ │  ("Not measured" instead of 0%/—)
│ │  this week     this week                                       │ │
│ └────────────────────────────────────────────────────────────────┘ │
│ Today's priorities                                                  │
│  ▸ 9 reviews due                                                    │  only when dueCount > 0
│  ▸ Rights & Responsibilities — 3 strong · 6 seen of 14              │  up to 2 weakest evidenced categories
│  ▸ Geography — 1 strong · 4 seen of 11                              │
│ ┌─ pale-blue recommendation panel ───────────────────────────────┐ │
│ │ ▶ Practice: Rights & Responsibilities                           │ │  server action title + description
│ │ Short description from the server action / reason mapping       │ │
│ │ [ Start practice ]   Review due items (secondary, text style)   │ │  one prominent CTA; secondary clearly subordinate
│ └────────────────────────────────────────────────────────────────┘ │
│ ⌄ Why this recommendation?                                          │  collapsed by default
│ Not now                                  Yesterday's report →       │  report link only when one exists
└────────────────────────────────────────────────────────────────────┘
```
**Mobile (<768px), single column, not a scaled desktop:** compact header (icon, title, date, mode chip on a second line if it does not fit, ✕ 44×44); the three metrics in one row of equal cells only when each cell is ≥ 88px at the current width, otherwise a 2+1 grid; priorities stacked (each row a 44px touch target); recommendation panel full width with a **full-width primary CTA**; "Why this recommendation?" collapsed; secondary action, Yesterday's report and Not now stacked below, subordinate. The banner takes the whole chat area when the conversation is empty (common first open); when history exists it is the same card with priorities collapsed behind a disclosure. Card body scrolls internally; CTA row sticky; composer visible; no horizontal overflow at 320px.
**Data contract (all from existing sources, nothing invented):**
- Date: `getSessionDate(accountTimezone)` formatted with `Intl.DateTimeFormat(language, { dateStyle: 'medium', numberingSystem: 'latn' })` for ar-SA (already done; keep).
- Metrics: `fetchWeeklyProgressStats` (committed `graded_answers`, last 7 account-local days). **[VERIFY]** it filters to the active `test_version`; if not, add the filter in the service (no schema change). Answered = graded count; Accuracy = `correct/graded` (partial counted as partial, not correct); zero graded → "Not measured". Seen = `plan.progress` seen, shown as `seen / poolSize`; never labeled mastery.
- Priorities: `dueCount`; `focusToday` (existing: two weakest evidenced categories by lowest strong/seen). **[VERIFY]** category pools are disjoint before summing `poolSize`.
- Action: `buildRecommendedActions()` primary + `secondary[0]`; keep ids/type/params; engine off → neutral Standard start only; degraded plan → "Based on limited data" and no implied personalization.
- **Why this recommendation:** disclosure listing up to 3 reasons mapped from the **full `ReasonCode` union** (35 codes in `types.ts`). Each code → one localized sentence that names its evidence (for example `ITEMS_DUE` → "{{count}} items are due for review", `CATEGORY_WEAK` → "{{category}} has the fewest strong answers", `TIMEFRAME_URGENT` → "Your interview is within a month", `GOAL_ENGLISH` → "You chose to practice English"). A reason whose params are missing is omitted. Add a test that every `ReasonCode` has a mapping (so a new server code cannot silently render a raw code) and an ar-SA content test. Never show internal scores or algorithm names. No duplicate of the coach note; the note (narrative) is rendered once, never parsed for numbers.
**Events (existing contract only):** `shown` after a **successful** server write (already fixed; keep), `accepted` only after the action succeeds (already fixed; keep), `overridden` when the learner chooses the secondary, `dismissed` on Not now. No `completed` (the engine does not read it; adding it is out of scope). Keep surface `welcome_banner` (O-4 earlier decision stands). Product analytics (`analytics.track`) added for: brief viewed, rationale open/close, primary/secondary click, action failure, priority category open, yesterday report open; payload = snapshot id, action id/type, design version, account date, category id only; never transcript, answers or profile values.
Acceptance: T-2.*, E-2.*.

**B. Question Bank Mastery (left panel, Level-2 subsection)**
- **Collapsed (default):** header `Question Bank Mastery · 2020 (128)` with the `layers` identity icon; one summary row of three figures `34 Strong · 61 Seen · 9 Due`; a thin overall coverage bar with the text `61 / 128 seen` (percentage only if `poolSize > 0`); one button **"View category details"** (`aria-expanded`, `aria-controls`). **No category rows while collapsed.** The disclosure state persists as `left.masteryDetails` (§3.4).
- **Expanded:** one row per category in **normal flow** (no fixed height, `min-w-0`, titles **wrap**, never `truncate`): line 1 title; line 2 `n strong · n seen` and `seen/pool`; line 3 a separate 8px segmented bar below the text (never overlaid, never in the same flex row as the text); due badge only when `dueCount > 0`; weakest category marked with the `Flag` identity icon **and** the word, not color alone. The per-row inner expand is removed (details are always visible once the section is expanded). The panel owns scrolling; no nested list scroll.
- Definitions unchanged (Strong = `mastered + solid`; Learning = `learning + shaky`; Needs review = `lapsed`; New = `unseen`; coverage = seen/pool, never "mastery"). Empty/engine-off/degraded states stay honest. 2008 and 2020 never combined.
Acceptance: T-2.M*, E-2.M*.

### PR-3 — Reports lifecycle, Recommended Next Step, Learning Profile, Weekly Learning Goal
Branch `feat/report-lifecycle-learning-controls` → `dev` (after PR-1; independent of PR-2 except wording). Files: `hooks/useConversation.ts`, `App.tsx`, `RightPanel.tsx`, `onboarding/LearningGoalStep.tsx` + new `onboarding/ProfileQuestion.tsx`, `utils/recommendationActions.ts`, `services/userSettingsService.ts`, `src/services/liveProgressService.ts` (catch-up read), locales (4), tests, `docs/features.json`, `docs/FEATURES.md`, transcript Lambda prompt strings, `turn-interpreter.ts` string.

**A. Standard Interview report lifecycle (O-A)**
Terminal events: (1) `examCompleted` returned by the server (pass threshold reached, fail threshold reached, or all questions asked, then English stage if enabled); (2) explicit "Start new" while an unfinished exam exists. Rules:
- In `standard` mode with an exam in progress, **remove** the 10-answer `standardReportDue` trigger and the `return` shortcut that followed it. Practice/Study cadence is untouched (every 10 answers).
- **Session end / clear mid-exam:** skip `completeSession` while an unfinished Standard exam exists for the session (the exam may resume). Outside that case it runs as today.
- On `res.examCompleted && res.examReviewId`: call `generatePeriodicProgressReport(activeSessionId)` once (the existing guard already serializes and queues one pending run).
- On explicit "Start new" with an unfinished exam: after the new start succeeds, update the day's report for the superseded exam's session (the same `sessionId`; the call is idempotent per `(user_id, date)`). Closing the tab, crash, offline or app restart do not trigger it.
- **Catch-up (edge case):** on session init/hydration, if today's **latest completed exam** (`mock_exams.completed_at`) is newer than today's `daily_progress_reports.updated_at` (or no report exists), generate once. This covers "completed, then tab closed before the report finished". Read-only checks use owner RLS tables already used by the client **[VERIFY owner select policies on `mock_exams` and `daily_progress_reports`]**.
- Failure: keep the last stored report, log, retry on the next terminal event/catch-up (idempotent, same report row).
- Pass/fail is decided only by the existing server logic; the client never recomputes thresholds.
- Archive labels stay "In progress" (today) / "Final" (earlier): the backend has no passed/failed/abandoned states, so do not invent them. Refresh the archive right after generation completes (existing refresh hook).

**B. Recommended Next Step (right panel)**
Render the real server action: title (`titleKey`), one-line description (existing action copy), mode chip, focus areas (names via `getFocusCategories`) or "All focus areas", `Weekly Learning Goal: N` only when the action supplies it, and the shared "Why this recommendation?" disclosure (same reason mapping as the Brief). Engine off / no plan / degraded → clearly identified neutral states, no invented fallback.
**Start applies, then starts:** `applyRecommendedAction` becomes: (1) validate the action belongs to the current snapshot (stale → refresh the plan, do nothing); (2) set pending, block duplicate clicks (single in-flight guard); (3) persist **only what the action carries** to `user_settings` via a targeted column update: `preferred_mode` (mode), `learning_goal` (serialized focus), `question_bank_test_version` / `include_english_simulation` only if present in params, and `weekly_graded_answer_target` only through the O-W conditional rule or for an explicit `set_weekly_target` action; (4) only after the write succeeds, start the session; (5) save succeeded but start failed → keep the saved settings and offer Retry start; (6) save failed → no start, show the error, nothing claimed; (7) other devices pick the change up through the existing `user_settings` realtime channel and next-load fetch. `preferredMode`, `activeMode`, `recommendedMode` stay distinct; a temporary session mode never silently overwrites the account preference except through this explicit Start. Record `accepted` only after step (4) succeeds (already the rule).

**C. Learning Profile (collapsed questions with Edit; Welcome Modal behavior)**
Extract a shared `ProfileQuestion` from `LearningGoalStep`/`optionConfig.ts` so both surfaces use the exact same labels, options and selection boxes (no drift). Right panel:
- Every question **collapsed** by default: label, current answer text, **Edit** at the end; missing answer → "Not set" + Edit. No intro text, no "n of 4" counter, no global Save.
- Edit expands **only that question** (one open at a time) showing the same option boxes as the Welcome Modal. Selecting an option persists **that one field** through `onUpdateLearnerProfile` (targeted, with `learning_profile_updated_at/version` as today), then **collapses immediately** and shows the new answer. Per-question pending state; on failure the question stays expanded with the chosen value, an inline error and Retry.
- Remote updates refresh collapsed answers but never overwrite an open, unsaved edit. Stale-response guard (latest request wins) stays. Fields: `learning_motivation`, `interview_timeframe`, `self_rated_civics`, `spoken_english_level`, `n400_filing_window`, `age_residency_exception`. A profile change triggers the existing plan refresh.

**D. Weekly Learning Goal** — implement §3.6 and the global rename list in §1 (UI strings in 4 locales, `ApplicationSettingsModal`, tests, `docs/features.json`, `docs/FEATURES.md`, the transcript Lambda prompt lines, `turn-interpreter.ts`, `types/settings.ts` comment). Do not rename the column, API field or code identifiers; add a test that no user-facing string (locale JSON, rendered components) contains "graded-answer target" in any locale.
Acceptance: T-3.*, E-3.*.

---

## 5. Test plan (write red first)

### PR-1
- T-1.1 `computeDefaultLayout` returns the §3.5 table for every device class × height bucket; unknown/missing inputs fall back safely.
- T-1.2 Layout hook: saved keys win; missing keys use defaults; defaults never re-applied after a key is saved; bucket read once (no resize re-apply).
- T-1.3 Cache: reads synchronously for first paint; malformed JSON, unavailable storage, quota error → defaults, no throw; keyed by user id.
- T-1.4 Reconciliation: server value wins per key; pending local write survives a server refresh; realtime row update merges.
- T-1.5 Write path: coalesces within 400 ms; patches apply in order; sign-out/account switch cancels pending writes; no cross-user leakage.
- T-1.6 CAS: conflict (0 rows) → refetch, re-merge, retry ≤ 3; two devices changing different keys both survive; third failure keeps local value and shows retry.
- T-1.7 `settingsToRow` excludes `workspace_layout*`; a stale whole-row upsert (service-level test with a mock client) never includes them.
- T-1.8 Migration (DB test via `db:verify`): columns exist, check constraint rejects non-object and > 4096 bytes, owner-only RLS, other user cannot read/write.
- T-1.9 Layout keys: unknown keys and non-booleans dropped on read; version bump tolerated.
- T-1.10 Right panel sections each toggle via mouse, Enter/Space; `aria-expanded` matches; focus stays on header; persisted per device class.
- T-1.11 Left panel: Performance and Knowledge Bank open, subsections closed on a brand-new layout; Focus button writes both `*.collapsed` keys in one patch.
- T-1.12 Surfaces: Level-1 and Level-2 classes present; selected mode/question-bank keep their blue selected classes; dark classes present.
- T-1.13 Icon registry: identity icons unique; scan test fails when a non-utility lucide icon is imported outside the registry; ratchet baseline cannot grow; every section key resolves to a registry icon.
- T-1.14 z-index: tokens equal the §3.2 scale; a scan test fails on new raw `z-[0-9]` utilities outside the allowlist; no raw `z-50` remains.
- T-1.15 Banner and sheet slots have `z-card`; island and Focus are below; a click on the card region never reaches the island or Focus button.
- T-1.16 Card shell: body is `overflow-y-auto min-h-0`; primary action row stays reachable with long coach note, long rationale, large font; composer not covered (class and geometry assertions).
- T-1.17 HelpPopover: renders in `document.body` (portal); not clipped when the trigger sits in an `overflow:hidden` + transformed ancestor; flips/shifts at all four viewport edges; recomputes on scroll/resize; max-height with internal scroll; Escape/focus return; outside click closes, inside click does not; `aria-expanded/controls/haspopup`; mobile bottom sheet traps focus; uses the app breakpoint (reactive on `matchMedia` change).
- T-1.18 Popover closes when a modal opens, a section collapses or the panel collapses; modal renders above an open popover (token order).
- T-1.19 New help content exists for Performance & Exports, USCIS Knowledge Bank, Recommended Next Step in all four locales (parity + ar-SA contains Arabic script).
- T-1.20 RTL: header/chevron/help alignment mirrored; no `left/right` utilities in new code.

### PR-2
- T-2.1 Brief shows metric values or "Not measured" (no 0%); accuracy math with partial; weekly scope (7 account-local days incl. DST boundary, mocked timezone); test-version scoping.
- T-2.2 Priorities: due count only when > 0; at most two weakest evidenced categories; none when no evidence; pool sums not double counted.
- T-2.3 Recommendation: primary/secondary identity (`actionId`, `snapshotId`, params) preserved; engine off → neutral; degraded → notice; secondary visually subordinate (class assertions).
- T-2.4 Reason mapping: every `ReasonCode` has a mapping and a locale string in all four languages; missing params omit the reason; no raw code ever rendered.
- T-2.5 "Why this recommendation?" collapsed by default; toggles with keyboard; coach note not duplicated or parsed.
- T-2.6 Events: `shown` after successful write and retried after failure; `accepted` only after success; failed action not accepted; `overridden` on secondary; `dismissed` on Not now; double click launches once. Analytics payloads contain only the allowed fields.
- T-2.7 Responsive: layout classes at 320, 360, 390, 430, 768, 1024; metric row switches to 2+1 grid when cells < 88px; no horizontal overflow; uses the app breakpoint hook, not `innerWidth`.
- T-2.8 Resume Interview and Interview Report still outrank the Brief (existing card policy tests untouched).
- T-2.M1 Mastery collapsed by default: summary + coverage bar + "View category details", no category rows in the DOM.
- T-2.M2 Expand shows all categories; wrap long titles (no `truncate`); bar is a separate block below the text; no absolute/overlay text on bars; due badge only when > 0; weakest marker has icon + text.
- T-2.M3 Disclosure persisted via `left.masteryDetails`; restored on reload and on a second device of the same class.
- T-2.M4 Engine off / degraded / zero evidence states honest; coverage never labeled mastery; 2008 vs 2020 not merged.
- T-2.M5 RTL and dark mode snapshots; 320px width.

### PR-3
- T-3.1 Standard exam answers 1–25 trigger **zero** report generations; Practice/Study still trigger at every 10th.
- T-3.2 `examCompleted` (pass threshold, fail threshold, all questions asked, English completed) triggers exactly one report generation; a duplicate completion event does not create a second row (idempotent upsert).
- T-3.3 Explicit "Start new" with an unfinished exam triggers one report update; start fails → no update.
- T-3.4 Session end / clear / tab-close / offline during an unfinished Standard exam does **not** generate a report; resume does not finalize.
- T-3.5 Catch-up: completed exam newer than the report → one generation on init; none when the report is newer; idempotent on repeated init.
- T-3.6 Generation failure keeps the last report; next terminal event/catch-up retries the same row; archive refreshes after success.
- T-3.7 Archive labels stay In progress/Final (no invented outcome labels); RLS: another user cannot read the report (DB test).
- T-3.8 Recommended Next Step renders the actual action (title, mode, focus names or "All focus areas", Weekly Learning Goal only when supplied), degraded/engine-off/no-plan states.
- T-3.9 Start sequence: stale snapshot → refresh, no start; duplicate click → one start; save success + start failure → settings kept, Retry offered, `accepted` not recorded; save failure → no start, error shown; success → `accepted` once.
- T-3.10 Start persists only what the action carries (mode → `preferred_mode`, focus → `learning_goal`, bank/English only if present); another device receives it through the realtime merge (mocked channel) and on fetch.
- T-3.11 Profile: all questions collapsed on first render; missing answer shows "Not set"; Edit opens only that question; same labels/options as the Welcome Modal (shared component, snapshot of option ids); selecting persists one field and collapses; failure keeps expanded + Retry; remote update refreshes collapsed answers without overwriting an open edit; keyboard and RTL; `WelcomeModal` unchanged (regression).
- T-3.12 Weekly Learning Goal: no user-facing "graded-answer target" in any locale JSON or rendered component; "Suggested weekly target" and "Saved automatically" gone; Lambda prompt text updated; column/API name unchanged.
- T-3.13 Default: initialized once only when null and `interview_timeframe` answered; value equals `proposedWeeklyTarget`; conditional update never overwrites an existing value (two-device race test); later profile changes do not overwrite; clearing the field restores the recommended value; explicit `set_weekly_target` action applies its value; bounds/validation.
- T-3.14 Placeholder shows the recommended value without saving when the timeframe is unanswered.

### End-to-end (Playwright; add projects/viewports 1280×800, 1280×700, 1024×600, 390×844; one ar-SA run; today only a desktop-Chrome project exists, so add `test.use({ viewport })` matrices) **[E2E]**
- E-1.1 First visit, no saved layout: every top-level header visible without panel scroll at each viewport above; desktop-tall shows Question Bank open, mobile shows only the priority section open.
- E-1.2 Collapse/expand sections and panels, reload: restored; open a second browser context (same user, same device class): layout appears (realtime/next fetch); other device class unaffected.
- E-1.3 Popovers at the bottom/edge of a scrolled panel are fully visible and above the card; open popover + open modal → popover closes, modal on top.
- E-1.4 Daily Brief shown: status island and Focus are behind it and not clickable through it; long content scrolls inside the card; composer visible.
- E-2.1 Daily Brief at 390×844 and 1280×800: layout per §4A, rationale collapsed, CTA reachable, no horizontal scroll; accept starts the session once.
- E-2.2 Mastery collapsed by default; "View category details" expands; no overlapping text/bars at 320 and 390.
- E-3.1 Complete a Standard Interview (pass and a fail case): one report appears in Daily Progress Reports; answering 10+ questions mid-interview creates none; Start new on an unfinished interview creates/updates one; tab close mid-exam creates none, and the catch-up covers a completed-then-closed case.
- E-3.2 Recommended Next Step Start: mode/focus persisted; reload on a second context shows them; failure path shows error and does not start.
- E-3.3 Profile edit flow identical to Welcome Modal behavior; Weekly Learning Goal default appears after the timeframe is answered and survives reload and a second device.

### Gates per PR
`lint`, `typecheck:test`, `vitest run`, `verify:governance`, `build`; `db:verify` + `docs:db:check` for PR-1; Playwright for PRs marked [E2E]; manual iOS Safari + Android Chrome check recorded (state plainly if no device was available).

---

## 6. Stop-and-ask conditions
Stop and report if: a PR needs a dependency, RPC, extra migration, new surface/event, or contract change not listed here; `weekly_graded_answer_target` or `preferred_mode` writes would conflict with an existing invariant; a protected invariant would be weakened; the first-visit table cannot fit headers at a listed viewport after one adjustment; Arabic copy is uncertain; `weekly` stats are not scoped to the active test version and the fix would need a schema change; owner select policies for the catch-up reads are missing.

## 7. Out of scope (and why)
Writing `mock_exams.status = 'abandoned'` or inventing passed/failed/abandoned archive labels (changes returning-score/history semantics; separate approval); a `completed` recommendation event; renaming `ar-SA` or the DB/API field names; a literal "no icon repeats at all" (actions would look different from each other); a runtime measure-and-collapse algorithm; server-side PDF; cross-device Daily Brief dismissal state; a marker column for re-defaulting the weekly goal.
