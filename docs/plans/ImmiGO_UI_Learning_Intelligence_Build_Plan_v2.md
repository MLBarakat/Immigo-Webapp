# ImmiGO UI & Learning Intelligence — Build Plan v2 (builder-ready)

Baseline: **iteration 36** (Phase 1 and Phase 2 of the Cards system are already in the code: `CardActions`, `CardSkeleton`, `ReasonChips`, `useDirection`, formatted Daily Brief date).
Supersedes: `ImmiGO_UI_Learning_Intelligence_Enhancements_Implementation_Plan.md` (kept as background only; where the two disagree, this file wins).
Audience: AI builder agent(s). Verified-against-code facts are marked ✔. Anything I could not confirm is marked **[VERIFY]**: the builder must check it in the repo before relying on it.

---

## 0. Rules of engagement

1. Follow `AGENTS.md`, `docs/CONSTITUTION.md`, `docs/CHANGE_POLICY.md`, `docs/TESTING.md`. Protected features (F-19 cards, F-17 recommendation, the Learning Modes feature with the English invariants, F-07 message persistence) need red-then-green tests, a change receipt, and a `features.json` update in the same PR.
2. **No new dependencies, no migrations, no API/contract changes, no new recommendation surfaces/events** unless a PR is explicitly marked **[NEEDS APPROVAL]**. If you believe one is needed elsewhere, stop and report.
3. One PR per section. Each PR is green on its own: `npm run lint`, `npm run typecheck:test`, `npx vitest run`, `npm run verify:governance`, `npm run build`. Run `npm run verify` and Playwright for PRs marked **[E2E]**. If something cannot run (for example local Supabase), say so; never report it as passing.
4. The client never invents a score, a mastery state, or a recommendation. It renders committed `graded_answers`, `mock_exam_english_answers`, and the server plan. Missing evidence is shown as **Not measured**, never 0%.
5. Locales are `en-US`, `es-ES`, `fr-FR`, `ar-SA` (there is no `ar-AR`). Every new string goes in all four. Use `useDirection()` (exists) in every file you touch instead of `i18n.language === 'ar-SA'`; do not sweep other files.
6. Desktop (1280×800) and mobile (390×844), light/dark, LTR and ar-SA RTL are acceptance criteria in every UI PR.
7. Do not refactor beyond what a PR lists. Do not touch `WelcomeModal` behavior.

---

## 1. Verdict on the original plan (checked against iteration 36)

| Original claim | Verdict | Evidence / consequence |
|---|---|---|
| Left panel order is wrong; sections default open | **True** | `LeftPanel.tsx`: Knowledge Bank renders first; `studyBankOpen`, `mediaOpen`, `reportsOpen` start `true`; sections use `flex-[0.9]` / `flex-[1.1]` (causes empty gaps when collapsed). |
| Question bar is a repeating 10-question cycle | **True** | `progressWithinTen = ((answered-1)%10)+1`. |
| English Clarity / Completeness are unmeasured (`null`) | **True**, but see §3 | There is **no evidence stream** for "clarity" or "completeness" today. |
| "No English evidence exists" (implied) | **Partly false** | `mock_exam_english_answers` stores reading and writing results (`verdict` correct/incorrect/uncertain, `feedback`, idempotent on `(exam_id, request_id)`). Reading = read-aloud graded by deterministic word matching; writing = dictation (listen, type) graded by an LLM with an `uncertain` abstain. It exists only inside a Standard Interview after a civics pass. |
| Coverage is labeled as mastery in the right panel | **True** | `RightPanel` bars use `category.coverage`. |
| Server must be extended to expose mastery | **False** | The server plan already returns per-category `statusCounts`, `dueCount`, `meanKnow` (`CategoryAggregate`) and per-item `status` (`unseen/learning/shaky/solid/mastered/lapsed`) + `dueAt`. The **client narrowing** (`recommendationProgressFromPlan` / `RecommendationProgressView`) drops `statusCounts` and `dueCount`. Fix is client-side only. |
| Reports need per-session drafts with uniqueness `(user_id, session_id, report_type)` | **False / unnecessary** | `daily_progress_reports` is already unique on `(user_id, date)` and `aggregateSession` upserts on it using the **session's account-local date**. `sessions` is unique on `(user_id, local_date)`: one session per local day. Per-session = per-day. No schema change needed. |
| Report generation is a 30-second refresh | **False** | The 30 s timer only refreshes the **archive list**. Generation is already event-driven: every 10 graded answers (Standard exam milestones and daily milestones) and at session end (`generatePeriodicProgressReport`, `completeSession`), serialized by a ref guard. Keep and document; do not redesign. |
| `fetchProgressReports` capped at 20 | **True** | Needs cursor pagination (client-only, `date < cursor`). |
| Print output is `<pre>` Markdown with forced `dir="ltr"` | **True** | `LeftPanel.printReport`. |
| Message idempotency uniqueness unverified | **Resolved** | Migration `20261116000000` adds unique `(session_id, client_message_id)` where not null. **Real gap:** `persistMessage` returns `null` on any insert error, including the 23505 conflict, instead of returning the existing row. |
| Needs per-session `sequence_number` / realtime merge | **Over-engineered** | `messages.created_at` is a server `timestamptz` default; messages have no realtime channel (realtime is used only for auth/session sync). Fix = `(created_at, id)` tie-break in queries, cursor and UI sort. No migration. |
| "Product locale is `ar-AR`" | **False** | It is `ar-SA`. |
| App must become full-viewport, no document scroll | **Mostly already done** | `App.tsx` roots use `h-dvh … overflow-hidden`; panels have their own scroll. Remaining gaps: `#root` uses `min-height:100dvh`, viewport meta lacks `viewport-fit=cover`, and nothing audits inner scroll owners. |
| Mobile zoom on typing | **True, root cause identified** | `ChatInput` textarea uses `text-sm` (14px). iOS Safari zooms any focused field under 16px. Fix is font size, not scaling or viewport tricks. |
| Cards must be the top layer | **Partly true** | Sheet overlay is `z-20`; status island wrapper is `z-30`, so the island sits **above** the report sheet. Modals are `z-50`. |
| Interview report header must stick; reorder sections | **Header already done; order not** | `InterviewReportContent` header is `flex-shrink-0` outside the body. Order today: Outcomes → Scorecard → Strengths → Decision → Summary. |
| Daily Brief "today's snapshot" stats | **Flawed** | The Brief is shown on the **first open of the day**, when today's graded count is 0. It must be built from *where you stand* (mastery, due reviews, week, last report), not today's stats. |
| English default on for all users | **Needs a decision** | See O-2: existing users were already persisted as an explicit `false`, and a protected invariant says saved values (including off) are always respected. |
| Right panel "Your progress" can simply be removed | **Careful** | That block also contains the **primary recommended-action CTA**. Remove the bars/coverage only; keep the CTA. |

---

## 2. Owner decisions (assumed defaults; confirm before the gated PRs)

| ID | Decision | Assumed default | Effect if you decide otherwise |
|---|---|---|---|
| **O-1** | The three Session Analytics tiles | **Answer Accuracy**, **Answer Completeness** (civics, deterministic), **English practice** (Reading aloud + Writing, from real English attempts). "English Clarity" is **not shipped** until a rated evaluation set exists. | If you insist on a "Clarity" number now, it would be an unvalidated LLM score. Not recommended. |
| **O-2** | English practice default for existing users | **PR-D4b is NOT built** until you approve it. Baseline (PR-D4a) makes the default **on** for every case where no value has ever been saved, and keeps explicit saved values. | If approved: one-time reset of saved `false` → `true` with a visible notice. Needs a migration (marker column), a `features.json` invariant change, and a change receipt. |
| **O-3** | Reading/Writing "seamless in text and voice" | **Bridge inside the existing Standard Interview English stage** (PR-D4c). Do **not** invent typed "reading" or dictated "writing": that changes what the tasks measure. | A standalone English check-in outside Standard needs a schema change (`exam_id` is NOT NULL on English answers). Phase 3. |
| **O-4** | Daily Brief analytics surface | Keep `welcome_banner`. | Renaming to `workspace_daily_brief` needs a migration (DB CHECK) and handler change: **[NEEDS APPROVAL]** PR-C3. |
| **O-5** | PDF | **Browser print-to-PDF** from a structured, RTL-aware print view. | A real downloadable PDF file needs a library (dependency approval) or a server renderer. |
| **O-6** | Weekly learning goal block in the left panel | Removed from the left panel as requested. `fetchWeeklyProgressStats` stays (Daily Brief uses it). The weekly target stays in Learning Goals (right panel). | — |

---

## 3. Evaluation design (what the metrics mean, and what they never mean)

Principle: ship only what the evidence supports; label everything; abstain when evidence is thin.

### 3.1 Sources of truth
| Data | Source |
|---|---|
| Civics verdicts | committed `graded_answers` (`verdict`, `item_id`, `test_version`, `session_id`, `attempt_number`) |
| Bank size | active `testVersion`: **128** (2020) and **100** (2008) items. Read it from the plan's `coverage.poolSize` when the engine is on; otherwise from a single client constant. Add a test that the constant equals the bank JSON `items.length` for both versions (`civics-bank.2020-128.json`, `civics-bank.2008-100.json`). |
| Mastery state, due dates | server plan (`statusCounts`, `dueCount`, `items[*].status/dueAt`) |
| English reading/writing | `mock_exam_english_answers` for the account-local day's exams |
| Narrative report | `daily_progress_reports` (existing generator) |

### 3.2 Metric definitions (shown with evidence counts)
- **Answer Accuracy** = `correct / (correct + incorrect + partial)` over committed rows (existing `computeLiveStats`; keep). Zero graded = *Not measured*. Partial is shown separately, never silently counted as correct.
- **Answer Completeness** (civics) = `correct / (correct + partial)`: of the answers that showed relevant knowledge, the share that were complete. Incorrect answers are excluded (they are accuracy, not completeness). Needs ≥ 1 correct-or-partial answer, otherwise *Not measured*. **[VERIFY]** in `turn/matching.ts` and `paraphrase-grader.ts` that `partial` means "right direction, incomplete" (for example, "name two" with one given). If `partial` can also mean "uncertain paraphrase", hide this tile and report back.
- **English practice**: two sub-values, **Reading aloud** and **Writing**, each = `correct / (correct + incorrect)` over that day's attempts; `uncertain` is counted and shown ("1 unclear"), never as wrong. No English attempts today = *Not measured* (with hint "Practice appears after a Standard Interview when English is on"). This is unofficial practice feedback; never claim USCIS/CEFR/DET equivalence.
- Confidence labels: 1 attempt = "Provisional", 2–3 = "Early", 4+ = no label. Counts are always visible ("n = 3").
- **Not shipped now:** "English Clarity", rubric scores, 0–100 language scores. They require a human-rated evaluation set, agreement metrics, and a frozen-set regression (`eval:language`) first. This is a separate future project and must not block this plan.

### 3.3 Bank progress bar (single bar)
- Unit = **unique question** (latest verdict per `item_id` for the active `test_version` in the account-local day's session). Repeats do not inflate coverage; they appear as "attempts".
- Segments in this order: correct (green), partial (amber), incorrect (red), ungraded remainder (neutral), widths proportional to counts over `bankTotal`. Tiny segments get a 2 px floor but never change the legend numbers.
- Text legend (not color alone) plus icons: `✓ 7 · ◐ 2 · ✕ 1 · 10 / 128 graded` and `12 attempts` when attempts ≠ unique.
- `role="img"` with an `aria-label` that spells out the same numbers.
- Missing bank total → show counts only with "bank size unavailable".

---

## 4. Build sequence

```
Wave A  Shell & layout        A1 Left panel structure → A2 Viewport/z-index/mobile input → A3 Card layout
Wave B  Evidence & analytics  B1 Session evaluation → B2 Mastery (left panel) → B3 Reports archive/viewer/print
Wave C  Cards                 C1 Interview report order → C2 Daily Brief → (C3 surface rename, NEEDS APPROVAL)
Wave D  Right panel           D1 Remove progress bars → D2 Profile autosave → D3 Help popovers → D4a/b/c English
Wave E  Persistence           E1 Message idempotency & ordering
Wave F  Close-out             F1 E2E matrix, docs, features.json
```
Dependencies: B2 before D1 (mastery must exist on the left before removing it from the right). C2 after B2 and B3. Waves A, D2/D3, and E1 are independent of the rest.

---

## 5. Pull requests

### Wave A — Shell and layout

#### A1 — Left panel structure
Files: `src/components/LeftPanel.tsx`, locales, tests.
- Order: **Performance and Exports** first, **USCIS Knowledge Bank** second. Both open by default. `studyBankOpen`, `mediaOpen`, `reportsOpen` default **false**.
- Rename the reports title key to "Daily Progress Reports" in all four locales; update rail tooltip/aria keys.
- Layout: remove `flex-[0.9]`/`flex-[1.1]` and inner nested scroll regions. The panel body is **one** scroll container (`min-h-0 flex-1 overflow-y-auto overscroll-contain`); sections flow at natural height. Section headers are `sticky top-0` (opaque background, `z` token `panelHeader`) so collapsed headers stack at the top in the specified order and stay visible while scrolling. The collapsed rail icon order matches the new section order.
- Keep `aria-expanded`, header keeps focus after toggle, Enter/Space work (use `<button>`).
- Remove the weekly-progress block from the panel (O-6) and its now-unused state/effects in `LeftPanel` only.
Acceptance: T-A1-*, E-A1.

#### A2 — Viewport, z-index tokens, mobile input
Files: `index.html`, `src/index.css`, `tailwind.config.js`, `ChatInput.tsx`, touched overlays.
- `index.html`: viewport `width=device-width, initial-scale=1.0, viewport-fit=cover`. Do **not** add `maximum-scale` or `user-scalable=no`.
- `#root`: `height: 100dvh` (with `100vh` fallback) instead of `min-height`; keep `overflow: hidden` only at shell level. Add `padding-bottom: env(safe-area-inset-bottom)` to the composer container.
- `ChatInput` (and every other `input/textarea/select` reachable on mobile: audit with grep): `text-base sm:text-sm` so computed font-size ≥ 16px on mobile.
- z-index tokens in `tailwind.config.js` (`theme.extend.zIndex`): `panelHeader 10`, `island 30`, `card 40`, `modal 50`, `popover 60`, `toast 70`. Replace only the usages in `CenterPanel`, `cards/*`, and the new popover/viewer. The report sheet moves to `z-card` (above `island`). Modals/dialogs (mic consent, settings) stay above cards by design; document this exception in ADR.
- Optional `visualViewport` hook **only if** device testing shows the composer clipped after A2; otherwise do not add it.
Acceptance: T-A2-*, E-A2; manual iOS Safari + Android Chrome check recorded in the PR (state plainly if no device was available).

#### A3 — Card layout (desktop and mobile)
Files: `CenterPanel.tsx`, `CardFrame.tsx`, `CardHost.tsx`.
- Desktop: banner and sheet content centered `mx-auto w-full max-w-3xl` (≈ 768 px); distinct surface (`bg-star-white` + border + `shadow-md` on a slightly tinted chat backdrop) so cards separate from the panels.
- Mobile: the sheet fills the area between the header/status and the composer. The banner is compact when the conversation has messages and expands to fill the chat area (`flex-1 min-h-0 overflow-y-auto`) when the conversation is empty (the common first-open case).
- The sheet's scroll container is the only scroller; conversation does not scroll behind (`overscroll-contain`).
Acceptance: T-A3-*, E-A3.

### Wave B — Evidence and analytics

#### B1 — Session evaluation and analytics UI
Files: `src/services/liveProgressService.ts` (extend), new `src/services/sessionEvaluationService.ts`, `LeftPanel.tsx` + new `components/analytics/{MetricTile,BankProgressBar}.tsx`, locales.
- Service returns one typed view model (reuse `LiveSessionStats`; add `uniqueItems`, `attempts`, `byItem` latest verdict, `bankTotal`, `english: { reading:{correct,incorrect,uncertain}, writing:{…} }`). English counts come from `mock_exam_english_answers` joined to the day's `mock_exams` (RLS is owner-scoped; **[VERIFY]** the owner select policy on both tables).
- Refresh triggers: on `SET_LIVE_STATS` (already dispatched after every committed grade), on exam completion, on session/bank-version change. No polling.
- UI: three compact tiles (§3.2), one segmented bar (§3.3), "Updated hh:mm" text. Replace `CircularProgress` usage here; do not delete the component if used elsewhere.
- Account/day ownership: results are scoped to the signed-in user and active `testVersion`; a stale response from a previous user/version is ignored (request-generation guard).
Acceptance: T-B1-*, E-B1.

#### B2 — Overall Category Mastery (left panel)
Files: `src/services/apiClient.ts` (narrowing + type guard), `LeftPanel.tsx`, new `components/analytics/CategoryMastery.tsx`, `App.tsx` (pass `recommendationPanel` to `LeftPanel`), locales.
- Extend `RecommendationProgressView.categories[]` with validated `statusCounts` and `dueCount` (and `meanKnow` if used). Unknown/malformed server data → keep today's behavior (return `null`; never partially trust).
- Definitions: **Strong** = `mastered + solid`; **Learning** = `learning + shaky`; **Needs review** = `lapsed`; **New** = `unseen`. **Coverage** (`seen/poolSize`) is labeled "seen", never mastery.
- UI (compact, ~28 px/row): header "Question Bank Mastery · 2020 (128)"; summary line `34 strong · 61 seen · 9 due`; per-category row = title, 4-segment stacked bar (Strong/Learning/Needs review/New), `n/pool strong`, due badge if `dueCount>0`. Keep bank order (stable positions); mark the weakest category with an icon + text, not color alone. Each row is a `<button>` that expands inline to exact counts (no new page).
- Thin evidence: categories with `seen === 0` show "New" bar only and "Building evidence", never "0% mastery".
- Engine off or degraded: show a neutral "Personalized mastery appears when planning is on" / "Based on limited data". Never fabricate.
- Refresh: after committed grade, session completion, version change, or plan refresh (reuse `recommendationPanel`; do not fetch item lists).
- 2008 and 2020 never combined.
Acceptance: T-B2-*, E-B2.

#### B3 — Daily Progress Reports: archive, viewer, print
Files: `liveProgressService.ts` (`fetchProgressReports`), `LeftPanel.tsx`, new `components/reports/{ReportArchive,ProgressReportViewer,ReportMarkdown,printReport}.tsx`, locales, `aggregateSession` tests only if behavior is documented there.
- Archive: collapsed by default; grouped by account-local `date`; each row = date, "Today · in progress" (if `date` equals today's account date; updates as the session continues) or "Final" (earlier dates), updated time from `updated_at`. Cursor pagination `date < lastDate`, page size 20, "Load more" (no 20-row ceiling). Keep the visibility-based refresh; drop the 30 s timer or raise it to 60 s and pause when the section is collapsed.
- Viewer: modal dialog (`z-modal`, reuse `useFocusTrap`; Escape closes; focus returns to the opener) with a small in-house safe renderer for the report's Markdown (`##` headings, lists, bold, paragraphs) rendered as React elements (no `dangerouslySetInnerHTML`, no new library). **[VERIFY]** the generated Markdown uses only those constructs (`reportFormat.ts` emits `## Recorded Civics Results`, `## What to Practice Next`, etc.); anything unrecognized renders as plain text.
- Mobile: full-screen viewer with sticky header (title, date, Print/Save as PDF, Close). Desktop: centered, `max-w-2xl`.
- Print / Save as PDF (O-5): new print document with real structure, escaped text, `lang` = current locale, `dir` from `useDirection()`, `@page` margins, `break-inside: avoid` for sections, no `<pre>`. The viewer and print use the **same rendered revision** (the report object the viewer holds).
- Lifecycle (documented, not redesigned): generation triggers = every 10 committed answers and session end; one in flight at a time; the upsert is idempotent per `(user_id, date)`; failure keeps the last stored report (`generatePeriodicProgressReport` already logs). Add a unit test that locks these triggers and an ADR note.
- Reports stay LLM-narrative + deterministic facts as built; do not add a second scorer. A structured-metrics column is **out of scope** (would need a migration).
Acceptance: T-B3-*, E-B3.

### Wave C — Cards

#### C1 — Interview report order
Files: `InterviewReportContent.tsx`, tests.
- New order: **Overview** (`ReportSummary`) → **Score breakdown** (`ReportScorecard`, includes the English reading/writing result already in the scorecard) → **Question by question** (`ReportOutcomes`) → **Strengths and focus areas** (`ReportStrengths`) → **Next steps** (`ReportDecision`).
- Header stays outside the scrolling body (verify body is `min-h-0 flex-1 overflow-y-auto overscroll-contain`). Escape, focus return, `saveDecision`, `continueDecision` behavior unchanged.
Acceptance: T-C1-*, E-C1.

#### C2 — Daily Brief redesign
Files: `cardTypes.ts` (`DailyBriefPayload`), `useDailyBrief.ts`, `DailyBriefCard.tsx`, new small presentational parts, locales.
Content (every item comes from existing data; omit what is unavailable):
1. **Greeting + account-local date** (formatted; exists).
2. **Where you stand**: `strong / seen / pool` and **due reviews** (sum of category `dueCount`), from `plan.progress` after B2. Labeled coverage vs strong (never "mastery %" from coverage).
3. **This week**: graded vs target (existing `weeklyProgress`/`weeklyTarget`).
4. **Focus today**: up to 2 weakest categories with evidence (lowest strong-share where `seen > 0`), from `statusCounts`.
5. **Recommended next step**: primary action + `ReasonChips` + optional secondary (exists).
6. **Quick links**: "Yesterday's report" opens the B3 viewer for the most recent report before today (only if one exists).
- Do **not** show "today's" stats (empty at first open).
- Engine off or degraded: neutral state; coach note only if present. No readiness percentage unless the server provides it with its interval (it does not reach the client today; do not add).
- Actions captured (existing, server-backed): `shown` (after successful write), `accepted` (after the action succeeds), `dismissed`, `overridden` where the existing flow records it. **Do not add `completed`** (the engine never reads it).
- Layout: desktop centered `max-w-3xl` two-column grid for sections 2–4; mobile single column, sections 2–4 collapsed behind "Details" when the conversation has messages, expanded when empty. All strings localized.
Acceptance: T-C2-*, E-C2. F-19 invariants and the inventory updated.

#### C3 — Daily Brief analytics surface **[NEEDS APPROVAL]**
Only if O-4 is approved: migration to extend the `recommendation_events_surface_check`, handler whitelist, client constant, backfill note. Skip otherwise.

### Wave D — Right panel

#### D1 — Remove duplicate progress
Files: `RightPanel.tsx`, locales (leave keys until unused-key check passes).
- Remove the "Your progress" bars, coverage text, and mastered count. **Keep** the primary recommended-action card/CTA and the pacing-dependent weekly-target hint (`recommendationPanel.pacing`). If keeping them inside a different heading is needed, rename the heading to "Recommended next step".
- Ship after B2.
Acceptance: T-D1-*.

#### D2 — Learning profile (compact, autosave)
Files: `RightPanel.tsx`, `onboarding/LearningGoalStep.tsx` (add `variant?: 'onboarding' | 'panel'`, default unchanged), locales.
- Header text "Learning profile". `panel` variant hides the intro copy, the "four quick questions" line, and the "n of 4 answered" counter; questions render immediately in the same selection boxes; per-section Edit stays.
- Remove the global Save button (`handleProfileSave`). Autosave each change through `onUpdateLearnerProfile` with a short debounce for multi-select; per-section states: saving / saved / error with retry; optimistic update with rollback on failure; stale-response guard (latest request wins).
- `WelcomeModal` renders the default variant: add a regression test.
Acceptance: T-D2-*.

#### D3 — Contextual help popovers
Files: new `components/help/HelpPopover.tsx` + content in locales; `RightPanel.tsx`.
- `?` (lucide `CircleHelp`) on the opposite side of the title (use `ms-auto`/logical utilities) for **Learning Modes**, **Learning profile**, **Learning Goals**.
- Desktop: anchored popover (`z-popover`), `max-w-sm`; mobile (`< sm`): bottom sheet with scrim. Escape and outside click close; focus returns to the `?`; `aria-expanded`, `aria-controls`, `aria-label`. Non-modal on desktop (no focus trap); trapped on the mobile sheet.
- Content per card: what it controls, each option/mode in one line, when to choose it, whether it affects the current session / future sessions / the plan, and the limitation ("Standard Interview is a practice simulation, not an official USCIS interview"). No marketing claims. Strings only in locales, all four languages (ar-SA must be real Arabic; flag uncertain copy for owner review).
Acceptance: T-D3-*, E-D3.

#### D4a — English practice default (baseline)
Files: `App.tsx`, `types/settings.ts` consumers.
- When no value has ever been saved (DB `null` and no legacy local value), resolve to **on** (today only `onboarding_status === 'not_started'` gets on). Initial React state must not flash `false` first: derive from settings once loaded.
- Explicit saved values (including off) are respected. This keeps the protected invariant intact for saved values; update its text only to say "defaults on when never set".
Acceptance: T-D4a-*.

#### D4b — One-time reset for existing users **[NEEDS APPROVAL, O-2]**
Do not build unless approved. If approved: migration adding a marker (for example `english_default_applied_at`), one-time set to `true` only where the marker is null, an in-app notice ("Reading and writing practice is now on by default. You can turn it off in Learning Modes"), invariant rewrite in `features.json`, tests for each branch (new, null, saved true, saved false before/after the marker).

#### D4c — Reading/Writing stage bridging inside Standard Interview
Facts ✔: reading requires `inputMethod === 'voice'`; writing requires `inputMethod === 'text'`; a mismatch returns an instruction message ("please start voice practice…" / "please end voice practice and type…").
Files: `useConversation.ts`, `CenterPanel.tsx` (stage action), small `EnglishStageActions` component, locales. Server contract unchanged.
- When the assistant sends the English task and the current input method does not match, render a one-tap action **on the task message** instead of only text: "Start voice for reading" (uses the existing mic consent/start flow) or "Switch to typing" (ends voice and focuses the composer). The learner never has to discover the mode switch.
- Keep reading = read aloud and writing = dictation. A spoken answer is never graded as writing; a typed answer is never graded as reading.
- If the microphone is unavailable or consent is declined during reading: offer "Skip reading practice". **[VERIFY]** whether the server already supports skipping a section; if not, stop and report (a contract change is out of scope). Never record a skip as an incorrect answer.
- Do not insert English tasks into the civics sequence; keep the post-civics-pass gate.
Acceptance: T-D4c-*, E-D4c.

### Wave E — Chat persistence

#### E1 — Idempotent insert and deterministic order
Files: `src/services/chatPersistenceService.ts`, `ConversationHistory.tsx`, reducer/hydration merge in `useConversation`/context **[VERIFY]** where hydrated rows merge with in-memory messages.
- `persistMessage`: on a unique-violation (`23505`) for `(session_id, client_message_id)`, **select and return the existing row** instead of `null`. Other errors unchanged.
- Order everywhere by `(created_at, id)`: add `.order('id')` as a secondary key; cursor pagination for older pages uses a tuple (`created_at < c OR (created_at = c AND id < i)` via `.or(...)`), and the cursor carries both values.
- `ConversationHistory` sort: timestamp, then a stable secondary key (`id`).
- Hydration/reducer merge: dedupe by persisted `id`, then by `client_message_id`; replace optimistic rows with the canonical row; **never dedupe by content**. Preserve the existing scroll-anchor and near-bottom behavior.
- No migration, no realtime, no sequence numbers.
Acceptance: T-E1-*, E-E1.

### Wave F — Close-out

#### F1 — E2E matrix, docs, governance
- Extend `tests/e2e` (keep E1–E24 of the cards spec) with the cases in §6; run at 390×844 and 1280×800 plus one ar-SA run.
- Update `docs/features.json` (F-19, F-17 notes, Learning Modes English default wording, F-07 persistence notes), add `docs/adr/0008-left-panel-evidence-and-reports.md` (metric definitions, report lifecycle, z-index tokens, print-to-PDF decision), update the cards inventory, add change receipts.

---

## 6. Test plan

Unit/component = Vitest + Testing Library. Write red first.

### Wave A
- T-A1-1 Performance first and expanded; Knowledge Bank second and expanded.
- T-A1-2 Study Bank, Media, Reports collapsed on first render.
- T-A1-3 Collapse Performance → Knowledge Bank header directly under it (no spacer element, header `getBoundingClientRect().top` equals previous header bottom).
- T-A1-4 Collapse both → two headers stacked in order; reopen each → content under its header.
- T-A1-5 `aria-expanded` matches state; Enter/Space toggles; focus stays on the toggled header.
- T-A1-6 Weekly progress block absent; no console errors from removed state.
- T-A1-7 Collapsed-rail icons open the right sections (new order).
- T-A2-1 `index.html` viewport contains `viewport-fit=cover` and no `maximum-scale`/`user-scalable=no` (read file in test).
- T-A2-2 `ChatInput` textarea computed class set yields ≥ 16px at the mobile breakpoint (assert `text-base` present and `sm:text-sm` second).
- T-A2-3 z tokens: the sheet uses the card layer above the island layer (assert class tokens).
- T-A3-1 Banner/sheet wrappers apply centered max-width at `sm+`, full width below.
- T-A3-2 Mobile banner is compact with messages, expanded when history is empty.

### Wave B
- T-B1-1 Zero graded → every tile "Not measured", bar shows 0 / bankTotal, no 0%.
- T-B1-2 `accuracy`, `completeness` formulas (including partial-only and incorrect-only cases).
- T-B1-3 Repeated attempts of one item count once in the bar and show under "attempts".
- T-B1-4 Latest verdict wins per item (incorrect then correct → correct).
- T-B1-5 Segments sum ≤ bankTotal; more unique items than bank size is capped and flagged.
- T-B1-6 Bank total constant equals both bank JSON lengths (128, 100); version switch changes the denominator.
- T-B1-7 `uncertain` English attempts are shown separately and never counted wrong.
- T-B1-8 English "Not measured" when there are no English rows; typed/spoken separation preserved.
- T-B1-9 Stale response from a previous user/version is ignored.
- T-B1-10 Bar has `role="img"` and an `aria-label` containing the same counts as the legend.
- T-B1-11 Live stats equal committed rows (integration against the service with a mocked Supabase).
- T-B2-1 Narrowing keeps `statusCounts` and `dueCount`; malformed values return `null` (existing behavior).
- T-B2-2 Strong/Learning/Needs review/New grouping matches the definitions.
- T-B2-3 `seen === 0` category shows "Building evidence", never 0%.
- T-B2-4 Coverage never labeled mastery (text search of rendered output).
- T-B2-5 Engine off / degraded → neutral message, no bars.
- T-B2-6 2008 vs 2020 data not merged; version change swaps the data.
- T-B2-7 Row expand shows exact counts; keyboard operable; weakest marker has text, not color alone.
- T-B3-1 Archive collapsed by default; "Daily Progress Reports" title in all four locales.
- T-B3-2 Pagination loads beyond 20 using a `date` cursor; no duplicate rows between pages.
- T-B3-3 Today's report labeled "in progress", earlier ones "Final"; grouping by account-local date across a DST boundary (mock timezone).
- T-B3-4 Viewer renders headings/lists/bold; unknown markup rendered as text; HTML in report text is escaped (XSS case).
- T-B3-5 Viewer: focus trap, Escape closes, focus returns to the opener; mobile full-screen classes.
- T-B3-6 Print document: `lang` and `dir` correct for en and ar-SA, no `<pre>`, includes the same revision as the viewer.
- T-B3-7 Lifecycle lock: generation requested at the 10-answer milestone and at session end; second request while one is running is queued, not parallel.
- T-B3-8 RLS (DB test): another user cannot read this user's report.

### Wave C
- T-C1-1 Section order exactly Overview → Score breakdown → Question by question → Strengths → Next steps.
- T-C1-2 Header outside the scroll body; body has the scroll classes; Escape/focus-return unchanged.
- T-C1-3 Decision save, continue, and double-tap guard still pass (existing tests untouched).
- T-C2-1 Brief renders only available sections (engine off, degraded, no evidence variants).
- T-C2-2 "Where you stand" shows strong/seen/pool and due; coverage never labeled mastery.
- T-C2-3 Focus-today picks the two weakest categories with evidence; none when all `seen === 0`.
- T-C2-4 No "today" stats rendered at first open.
- T-C2-5 "Yesterday's report" appears only when a prior report exists and opens the viewer.
- T-C2-6 Action events: `shown` after successful write and retried after failure; `accepted` only after the action succeeds; failed action not recorded as accepted; double click launches once.
- T-C2-7 Unfinished Standard Interview still takes precedence (existing card policy tests untouched).
- T-C2-8 RTL snapshot (ar-SA) and mobile collapsed/expanded states.

### Wave D
- T-D1-1 No "Your progress" bars or coverage text; primary recommended-action CTA still renders and works.
- T-D2-1 Header "Learning profile"; intro, "four quick questions", and "n of 4" absent in the panel variant.
- T-D2-2 `WelcomeModal` still shows intro and counter (default variant).
- T-D2-3 Each change autosaves once (debounced); no Save button.
- T-D2-4 Failure shows per-section error with retry and rolls back; stale response cannot overwrite a newer choice.
- T-D3-1 Help button on the opposite side in LTR and RTL; opens on click/Enter/Space.
- T-D3-2 Escape closes and focus returns; outside click closes (desktop); mobile sheet traps focus.
- T-D3-3 All four locales have non-empty, non-English-fallback help content (parity test + a check that ar-SA text contains Arabic script).
- T-D4a-1 Never-saved settings resolve to on, with no initial `false` flash; saved `false` stays `false`; saved `true` stays `true`.
- T-D4c-1 Task message shows "Start voice" when input is typed during reading, and "Switch to typing" when voice is active during writing.
- T-D4c-2 Reading never graded from typed text; writing never from speech.
- T-D4c-3 Declined microphone offers skip (only if the server supports it) and records no wrong answer.
- T-D4c-4 No English task inserted into the civics sequence.

### Wave E
- T-E1-1 Retry after a successful insert (23505) returns the existing row, no duplicate bubble.
- T-E1-2 Same text sent twice with different `client_message_id` stays two messages.
- T-E1-3 Two rows with equal `created_at` keep a deterministic order (by `id`) in initial load, older page, and UI.
- T-E1-4 Cursor pagination has no gaps or duplicates on timestamp ties.
- T-E1-5 Hydration merge: optimistic row replaced by canonical row; dedupe by `id` then `client_message_id`.
- T-E1-6 Older prepend preserves the scroll anchor; a new message does not pull a reader out of older history.
- T-E1-7 Account switch clears in-memory messages.
- T-E1-8 (DB) RLS: cross-user message read blocked; unique index rejects duplicate `(session_id, client_message_id)`.

### End-to-end (Playwright; 390×844, 1280×800; one ar-SA run) **[E2E]**
- E-A1 Left panel order, defaults, collapse stacking, short-height (768 px) scroll reach.
- E-A2 No document scroll on desktop; each panel scrolls independently; mobile typing does not zoom (assert focused input font-size ≥ 16 and `visualViewport.scale === 1`; real-device check recorded separately).
- E-A3 Sheet above the status island; card centered on desktop, full-width on mobile.
- E-B1 Answer a question → tiles and bar update without reload; zero-state shows "Not measured".
- E-B2 Mastery rows render and expand; engine-off neutral state.
- E-B3 Open a report from the archive, scroll, print view opens with correct direction; load more beyond 20 (seeded data).
- E-C1 Report order and sticky header while scrolling a long report.
- E-C2 First open of the day shows the Brief with sections; accept starts the session once; dismiss persists on reload.
- E-D3 Help popover open/close with keyboard on desktop; bottom sheet on mobile.
- E-D4c Standard Interview reaches English stage in text mode → one-tap switch to voice works.
- E-E1 Reload twice and open in two tabs: no duplicate or reordered bubbles.

### Gates per PR
`lint`, `typecheck:test`, `vitest run`, `verify:governance`, `build`; `npm run verify` and the Playwright specs for PRs marked **[E2E]** (A1–A3, B1–B3, C1–C2, D3, D4c, E1). No `eval:language` script exists and none is added in this plan.

---

## 7. Stop-and-ask conditions
Stop and report if: a PR needs a migration, dependency, contract change, new surface or event (unless marked **[NEEDS APPROVAL]** and approved); `partial` does not mean "incomplete" (§3.2); the English skip is not supported server-side (D4c); report Markdown contains constructs the small renderer cannot handle safely; a protected invariant would be weakened; Arabic copy is uncertain.

## 8. Out of scope (and why)
Language rubric scores / "English Clarity" (no rated evaluation set); per-session report schema and structured-metrics column (not needed: one report per day already); message sequence numbers and realtime merge (no realtime messages, timestamps are server-assigned); typed "reading" and dictated "writing" (would change what is measured); standalone English check-in (needs `exam_id` schema change); server-side PDF; cross-device Daily Brief dismissal; `completed` event.
