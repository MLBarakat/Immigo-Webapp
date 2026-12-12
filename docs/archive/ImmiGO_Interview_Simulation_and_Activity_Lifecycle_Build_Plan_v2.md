# ImmiGO — Interview Simulation & Activity Lifecycle: Build Plan v2 (builder-ready)

Baseline: **iteration 40**, branch **`dev` only**. Date: 2026-12-10.
Supersedes v1 of this plan. Sources: `ImmiGO_Interview_Simulation_Enhancements_for_Approval.md` (all rows approved), `ImmiGO_Interview_Simulation_Decisions_Log.md` (11 decisions), the approved card designs, and the owner confirmations below. Where they differ, **this file wins**.
Visual assets: `docs/plans/assets/next-step-cards/` (open `index.html`).
Markers:
- ✔ verified in iteration 40
- **[RUN]** reproduce at runtime before fixing
- **[VERIFY]** confirm in the repo and record the result in the PR
- **[STOP]** don't guess; ask the owner

---

## 0. Rules of engagement

1. **Branch policy.** Branch from the latest `dev` and open every PR **into `dev`**. Never touch `main`, merge, deploy or force-push. Record the starting `dev` SHA in each PR.
2. **Three PRs, in order:**
   - PR-1 Interview correctness
   - PR-2 Activity lifecycle and Exit
   - PR-3 Report enrichment and interview language

   Each PR starts only after the previous one is merged by the owner.
3. **Governance.** Follow `AGENTS.md`, `docs/CONSTITUTION.md`, `docs/CHANGE_POLICY.md` and `docs/TESTING.md`. Protected features touched:
   - F-08 daily report
   - F-17 recommendation
   - F-19 cards
   - Learning Modes
   - F-07 message persistence

   Each needs, in the same PR: a red test written before the fix, a change receipt and a `docs/features.json` delta.
4. **Migrations.** Only the six listed in §4. Each must be expand-only where possible, with a rollback note, `npm run db:verify`, `npm run docs:db`, regenerated types, and owner-only RLS tests.
5. **Out of bounds.** No new npm dependencies, RPCs beyond the replaced decision RPC (§4.5), or new recommendation surfaces or event types.
6. **Numbers.** The server owns every number, verdict and recommendation. Missing evidence reads **"Not measured yet"**. Never show readiness scores.
7. **Locales.** Locales are `en-US`, `es-ES`, `fr-FR`, `ar-SA` (no `ar-AR`). Every new string goes in all four, and uncertain translations are flagged for native review. Use `useDirection()` and logical CSS (`ps/pe`, `start/end`). Never use `window.innerWidth`.
8. **Server copy.** Server copy lives in the `server.*` keys of the locale files and is read via `serverCopy` / `serverCopyTemplate`. The Interview Simulation intro and officer stay in English unless B-4 applies.
9. **Tests.** A previously green test may change only where this plan changes the behaviour; explain each change. ADRs, receipts and `features.json` describe only tested behaviour.

### Correction to earlier documents
The audit review said switching modes during an interview shows a "Pause this Interview Simulation?" dialog. **That is wrong.** The copy keys exist (`pauseInterviewTitle` / `pauseInterviewDescription` in all four locales) but **no component renders them**. `handleSimulationModeChange` (`App.tsx` ~L579) switches immediately, and `changeMode` only pauses the interview timer. F-4 builds that confirmation.

---

## 1. Owner decisions (locked)

| ID | Decision |
|---|---|
| A-3 | One unfinished interview at a time across both test versions. Resume switches the Question Bank to the attempt's version; Start new ends the old attempt after confirmation |
| B-4 | English by default. Learners whose profile says `exception_50_20` or `exception_55_15` may choose their app language before Ready. The official question and answers stay visible in English; reading and writing are not required |
| C-3 | Keep "Correct." for right answers. A wrong or partial answer gets a concise, direct reply: no lesson, and never the answer |
| C-4 | Store partial as partial. The report says "Partly correct — counted as incorrect". Scoring is unchanged |
| E-2 | Explicit English section outcome: `passed` / `not_passed` / `skipped` / `not_required` (migration) |
| F-6 | Same day: "in progress" banner with Continue / End. Next day: record as interrupted and show its Session Summary once |
| F-7 | New `learning_activities` table + `graded_answers.activity_id` |
| H-1 | Link graded answers to the learner's transcript messages; the report shows "You said" |
| H-3 | Remove `review_answers` everywhere (migration) |
| I-1 | Replaced interviews become `abandoned`, with a one-time data correction for past ones |
| I-2 | Report created at the first activity of the day (facts only, no AI narrative until there are answers). Report updated when any activity ends (Exit, completion, interruption), including an unfinished interview, shown as "in progress" with no pass/fail. Opening or downloading today's report mid-activity shows "Updating…" and regenerates only if there are new answers. The 10-answer report trigger and the chat progress summary are removed |
| Exit style | **Red icon only** (`CircleStop`, lucide). Tooltip and accessible name "Exit Interview" / "Exit Practice" / "Exit Study". 44×44 px hit area. At the inline start of the message input |
| Other rows | Every non-decision row in the approval list is approved as written, **except D-4 status labels, which are withdrawn** |
| Cards | All redesigned/new cards approved as in the assets: Resume Interview (redesign), Interview not started, Session Summary / Session ended, Activity in progress, **Welcome back**, Daily Brief **Yesterday strip**, **Interview paused notice**, Exit dialogs, ended input.  |
| Buttons | **All buttons on a card or dialog are equal size** (`CardActionGrid`, §3.0) |
| Status island | **Unchanged** (labels, visuals, behaviour). Only the wrapper gets `aria-live="polite"` and `aria-atomic="true"` |
| Interview Report | Redesign on top of the current report: last 5 simulations vs pass mark, missed focus areas, “You said” next to accepted answers, partial and English outcome labels, definitions, miss chips (§3.13) |

---

## 2. Activity lifecycle contract (PR-2; read before any code)

### 2.1 States (client)
```
idle ──start──▶ starting ──ok──▶ active ──Exit / complete / switch──▶ ending ──saved──▶ ended
  ▲                │ fail                                              │ save failed
  └────────────────┘                                                   └──▶ active (error shown, retry)
ended ──next activity starts──▶ starting
```
- **idle:** no activity today, or the previous one ended and the learner hasn't started another. Input is disabled.
- **starting:** the start request is in flight. Input is disabled; the Exit icon is hidden.
- **active:** input enabled; Exit visible and enabled.
- **ending:** Exit confirmed (or completion received). New input is refused; voice is stopped; in-flight requests are aborted; the activity end is being saved. The Exit icon is disabled.
- **ended:** the input area is replaced by the ended line (§3.2); the next-step card shows.

### 2.2 Ownership
- **New `src/hooks/useLearningActivity.ts`** (the coordinator) owns:
  - the state
  - the activity id
  - start / end / interrupt calls
  - the same-day banner
  - next-step card selection signals

  It does **not** own audio, transcripts or exams.
- **New `src/services/learningActivityService.ts`** handles Supabase reads and writes for `learning_activities` (owner RLS).
- **`useConversation`** receives `activityGate: { isActive: boolean; activityId: string | null }` through its options, and:
  - refuses `sendTextMessage`, voice start and English-stage actions unless `isActive`;
  - drops any assistant response whose request started before the activity ended (reuse `assistantRequestGenerationRef`; bump it on end);
  - passes `activityId` in transcript requests (new optional `activityId` field) so the server writes `graded_answers.activity_id`.
- **`App.tsx`:** wires the coordinator to `CenterPanel`, `VoiceHub`, `RightPanel`, `CardHost` and the existing start paths.

### 2.3 When an activity starts (exactly one active activity per user)

| Trigger | Mode | Notes |
|---|---|---|
| `startStandardInterview` succeeds (new or resume) | standard | Link `exam_id`. A resume reuses the open activity of that exam if one exists, else creates one |
| `startModeWithFocus` / `submitFocusOnboarding` / `changeMode` succeeds | practice / study | Focus areas stored |
| A recommended action that starts a mode (`applyRecommendedAction`) succeeds | as applied | |

Before a start, any **open** activity is closed: `exited` if the learner chose another mode, `interrupted` if it is from an earlier local day (§2.5).

### 2.4 When an activity ends

| Trigger | Outcome | Next-step card |
|---|---|---|
| Interview `examCompleted` | completed | Interview Report (existing auto-open) |
| Exit Interview, ≥ 1 answer | exited | Resume Interview card |
| Exit Interview, 0 answers | exited | "Interview not started" card (G-1) |
| Exit Practice / Exit Study | exited | Session Summary (or "Session ended" with no answers) |
| Study sequence finished **[VERIFY whether Study has a natural end]** | completed | Session Summary |
| Mode switch in Controls (F-4) | exited | None; the new mode starts |
| Clear Conversation while active (F-5) | exited | None; the screen is cleared |
| Stale open activity found on a later local day | interrupted | Interview: Resume card. Practice/Study: Session Summary once (F-6) |
| Account switch or sign-out | none (left open) | Handled on that user's next visit |

### 2.5 Same-day return and interruption (F-6)
- **On hydration with an open activity from today**, the state is `active` for interviews, which show the existing Resume card while no session is live. For Practice/Study the state is `idle` with the **Activity in progress banner** (§3.8). **Continue** sets `active`; **End practice** runs Exit.
- **On hydration with an open activity from an earlier local day,** close it as `interrupted` with `ended_at = last_activity_at`, then run the I-2 report update for that day's session. For Practice/Study, set a one-time Session Summary for it (marked shown in `learning_activities.summary_shown_at`).
- **`last_activity_at`** updates on every graded answer (server) and on start/continue (client).

### 2.6 Offline / failures
- **Exit while offline:** go to `ended` locally, queue the end write, and retry on reconnect or next load. The card shows; the report update runs when the write succeeds.
- **End write fails online:** return to `active`, show an inline error ("Couldn't end. Try again."), and keep the transcript and input.
- **Exit pressed twice:** one end write (idempotent: `update … where id = :id and ended_at is null`).

---

## 3. UI specifications and card system

**Visual source of truth:** the HTML assets in `docs/plans/assets/next-step-cards/` (start at `index.html`). Each asset has light/dark, desktop/mobile (390 px) and LTR/RTL toggles plus a spec box listing when the card shows, its data and its buttons. Build to match them. Example numbers in the assets are invented.

### 3.0 Shared card rules (every card and dialog)
- **Shell:** the existing `CardFrame` (16 px radius, 1 px `immigo-gray-200` border, soft shadow); header = 40 px rounded icon tile + title (17 px, bold) + one-line subtitle + 44×44 close button (“Not now”) where the asset shows one.
- **Body order:**
  1. context strip (optional);
  2. **“Where you stand”**: a navy stat panel or tiles, from the reporting system;
  3. visual (progress dots / segment bar / chart);
  4. **recommendation panel**: pale blue, “Recommended” / “Up next”, title, one-line reason, reason chips from `ReasonChips`;
  5. **actions**.
- **Equal-size buttons (owner rule):**
  - **One shared component:** `CardActionGrid` (`src/components/cards/CardActionGrid.tsx`). It is a CSS grid with `grid-template-columns: repeat(n, minmax(0, 1fr))` on desktop (n = number of buttons, max 4) and one full-width column below 560 px card width (container query, or `useMediaQuery` fallback).
  - **Sizing:** every button has `min-height: 44px`, the same padding, a 12 px radius and centred text that may wrap to two lines. Never size a button to its content.
  - **Styles:** primary filled blue · secondary outlined blue · tertiary neutral (filled grey with border) · destructive red (dialogs only).
  - **Order:** primary first in reading order (mirrors in RTL).
  - **Scope:** dialogs use the same grid. The existing report choice cards already form an equal 2×2 grid; keep it.
- **Data honesty:** every figure comes from the server plan, reporting facts or the activity summary. A missing figure omits its tile or line, never shows 0 % or a placeholder. No readiness.
- **Colours:** the status tokens (`status-strong`, `status-learning`, `status-review`, `status-not-started`) for verdicts and progress, each with a symbol and a word; the navy stat panel uses `deep-navy` with white text.
- **Copy:** all strings live in the four locales; the asset text is the en-US source.

### 3.1 Message input with the red stop icon (F-1, D-1, D-6) — asset `composer-states.html`
- **The icon:** `CircleStop` (lucide; add it to `UTILITY_ICONS`), drawn as a red filled circle with a white square, 22 px, inside a 44×44 transparent button at the **inline start** of the input.
  - **Accessibility:** `aria-label` and tooltip are “Exit Interview” / “Exit Practice” / “Exit Study”.
  - **When it shows:** visible only in `active`; disabled in `ending`; hidden in `idle` / `starting` / `ended` and before **Ready**.
- **Placeholders:**
  - Interview: “Type your answer to the officer…”
  - Practice: “Type your answer…”
  - Study: “Type your answer or ask a question…”
- **Layout:** logical CSS only (`ps-`/`pe-`/`start`/`end`; replace `pr-[112px]` and `right-1.5`). The text area keeps at least 160 px at 320 px viewport width.

### 3.2 Ended input (F-3) — asset `composer-states.html`
The text area, mic, send and stop icon are replaced by a locked, non-interactive line (lock icon + text) on a grey dashed surface:

| Situation | Line |
|---|---|
| Interview exited (Resume card shown) | This interview is paused. Choose your next step above. |
| Interview ended (completed / not started) | This interview has ended. Choose your next step above. |
| Interview completed (report open) | This interview has ended. Choose your next step in the report. |
| Practice ended | This practice has ended. Choose your next step above. |
| Study ended | This study session has ended. Choose your next step above. |
| Same-day return, no activity yet | Choose how to start today above. |

The transcript stays visible and read-only; message action buttons inside it (old **Ready** etc.) are disabled.

### 3.3 Status island (J-2) — **unchanged**
Labels, colours, positions and behaviour stay exactly as they are; no new state. The only change: the island wrapper gets `aria-live="polite"` and `aria-atomic="true"`. (This replaces the earlier D-4 label change, which is withdrawn.)

### 3.4 Exit confirmation dialogs (F-2, F-4) — asset `exit-dialogs.html`
- Modal (`z-modal`), focus trap, **Escape = Keep going**; focus returns to the stop icon (or the mode control). Buttons use `CardActionGrid` (equal size).

| Case | Title | Body | Buttons |
|---|---|---|---|
| Interview, ≥ 1 answer | Exit this interview? | Your progress is saved. You can resume it later. | **Exit** (red) · Keep going |
| Interview, 0 answers | Exit this interview? | This interview hasn't started yet, so it won't be saved. | **Exit** (red) · Keep going |
| Practice | End this practice? | Your answers are saved. | **End practice** (red) · Keep going |
| Study | End this study session? | Your progress is saved. | **End study** (red) · Keep going |
| Mode switch from an interview with answers | Pause this Interview Simulation? (existing key) | Your progress is saved and you can resume later. Then start {mode}. | **Pause and switch** · Keep going |
| Mode switch from Practice/Study | End this {mode} and start {newMode}? | Your answers are saved. | **Switch** · Keep going |

### 3.5 Resume Interview card (redesign) — asset `resume-interview-card.html`
- **Shown:** an unfinished interview (≥ 1 answer, either test version, A-3) exists and no session is live. It **outranks every card**.
- **Variants:**
  - just exited (“Paused just now”);
  - same day (“Paused 2 hours ago”);
  - next day (“From yesterday, 7:40 PM”, plus “· 9 reviews due today”);
  - other version (adds “Resuming switches your Question Bank to 2008. Your Controls setting applies to new interviews.”).
- **Content:**
  - title “Your interview is waiting”;
  - subtitle “Unfinished Interview Simulation · **{version} test** · {paused}”;
  - **navy stat panel:** answered · correct (“{needed} more correct to pass”) · “{remainingMax} questions left at most · {failRemaining} more incorrect ends it”;
  - **progress dots:** one per possible question, coloured by verdict in order (correct / partly / incorrect / not asked yet), with a legend;
  - “Reading & writing practice: included/not included, after civics”;
  - **recommendation panel:** the plan's `resume_mock_interview` action and its reasons;
  - footnote: “Resume continues exactly where you stopped. Start new asks first…”.
- **Buttons (equal):** **Resume interview** · **Warm up first · {n} due** (only when the plan has a `review_due` action and `dueCount > 0`) · **Start new** · **Not now**.
  - **Resume interview** → switches the bank if needed, then `startStandardInterview('resume')`.
  - **Warm up first** → applies `review_due` as a Practice activity; its Session Summary then recommends resuming.
  - **Start new** → the A-2 confirmation, then `confirmedReplace`.
  - **Not now** → dismissed for this exam id until the next app load; input stays locked.
- **Payload (`ResumeInterviewPayload` additions):**
  - from the exam row and format: `examId`, `testVersion`, `answered`, `correct`, `incorrect`, `neededToPass`, `remainingMax`, `failRemaining`, `maxQuestions`, `verdictSequence: ('correct'|'partial'|'incorrect')[]` (from `mock_exam_answers` by `created_at`), `includeEnglish`, `pausedAt` (`updated_at`), `versionDiffers`;
  - from the plan: `recommendation` and `warmUp` (`review_due` action + `dueCount`).
  - **[VERIFY]** the policy emits `resume_mock_interview` while an unfinished exam exists. If it doesn't, show the deterministic copy “Finish this interview” with no reasons, and record the gap.

### 3.6 Interview not started — asset `interview-not-started-card.html`
- **Shown:** after Exit Interview with 0 answers.
- **Tiles:**
  - simulations this week;
  - passed this week (`plan.reporting.simulations`, current week);
  - Weekly Learning Goal answered / target.
- **Recommendation:** plan primary.
- **Buttons (equal):** plan primary · **Start interview** · **Choose another** (menu: Practice / Study / Interview Simulation) · **Finish for now**.
- **Engine off:** Start interview · Choose another · Finish for now.

### 3.7 Session Summary and Session ended — asset `session-summary-card.html`
- **Shown:** Practice/Study ended (Exit or natural completion); once the next day for an interrupted activity (strip: “Your last practice ended unexpectedly. Here's what was saved.”); “Session ended” when nothing was answered.
- **Title:** “Practice ended” / “Practice complete” / “Study ended” / “Study complete”. **Subtitle:** focus areas · duration.
- **Tiles:**
  - answered;
  - correct (with %);
  - third tile: first try on your own (eligible answers only; “early estimate · n = x” under 30) for Practice, or questions studied + sequence position for Study.
- **Segment bar:** correct / partly / incorrect, with a legend.
- **Focus line:** “Focus areas: **Geography** +2 Strong · 4 reviews due”.
- **Up next:** the plan primary with its reasons. With an unfinished interview, the engine's primary is `resume_mock_interview`.
- **Buttons (equal):** plan primary · **Keep practicing / Keep studying** · **Choose another** · **Finish for now**.
- **Engine off:** hide Up next; buttons = Practice · Study · Interview Simulation · Finish for now.
- **Session ended (no answers):** the same four mode buttons.

### 3.8 Activity in progress banner (F-6) — asset `activity-in-progress-banner.html`
- **Shown:** same-day return to an open Practice/Study activity. No close button; one of the two actions must be chosen.
- **Content:** “{Mode} in progress” · focus areas · “**7 answered** · last activity 25 min ago”.
- **Buttons (equal):**
  - **Continue {mode}** → `active`, with the current question highlighted;
  - **End {mode}** → the Exit dialog, then the Session Summary.

### 3.9 Welcome back (same-day return) — asset `welcome-back-card.html`
- **Shown:** on a fresh app load the same account-local day, when:
  - the Daily Brief was already presented today;
  - no activity is active;
  - no unfinished interview exists (Resume wins);
  - at least one activity ended today.

  Once per load; dismissible.
- **Navy stat panel:**
  - a Weekly Learning Goal ring with “{left} to go”;
  - today's latest result: interview “✓ Passed · 12 correct of 15 asked” / “Not passed …”, or practice “14 answered · 11 correct”.
- **“Your saved next step”** (when today's interview `review_decision` was saved after the last activity start and not yet started):
  - recommendation panel headed “From your interview report · {time} ago”, with the choice and its focus areas;
  - miss chips.
- **Otherwise:** “Recommended” with the plan primary.
- **Priorities:** due today; Strong delta since today's first snapshot.
- **Buttons (equal):**
  - with a saved step: **Continue with {choice}** · plan secondary (e.g. **Review 6 due**) · **Choose another** · **Open today's report**;
  - without one: plan primary · **Choose another** · **Open today's report** · **Not now**.
- **Open today's report** refreshes the report first (I-2).

### 3.10 Daily Learning Brief with the “Yesterday” strip — asset `daily-brief-card.html`
- Keep the approved W-7 body (navy weekly stats, today's priorities, recommendation). Buttons now use `CardActionGrid`: plan primary · plan secondary · **Yesterday's report** (only if one exists) · **Not now**.
- **New “Yesterday” strip** at the top, from the previous local day's latest ended activity:
  - **completed interview:** green strip, “✓ Interview Simulation passed · {correct} correct of {asked} asked”, plus most missed and the saved next step;
  - **unfinished interview:** neutral line, “Yesterday: Interview Simulation paused at {n} answered. You can resume it any time.” (shown after the Resume card is handled);
  - **practice / study:** “Yesterday: Practice · {answered} answered · {correct} correct · +{n} Strong in {area}”;
  - **nothing yesterday:** omitted.

  Abandoned attempts and interviews ended with no answers never appear.

### 3.11 Interview paused notice — asset `interview-paused-notice.html`
- **Shown:** after **Pause and switch** from an interview.
- **Form:**
  - a navy pill at the top of the conversation, for 10 s: “⏸ Interview paused · {n} answered”, with a **Resume** button;
  - a persistent system line in the transcript.
- **Accessibility:** `role="status"`.
- **Resume** → the Exit dialog for the just-started activity, then `startStandardInterview('resume')`.

### 3.12 Card order (G-5)
Order in `cardPolicy.ts`:
1. **Resume Interview**
2. **Interview Report**
3. **Activity in progress**
4. **Session Summary**
5. **Welcome back**
6. **Daily Brief**

- The Daily Brief is not presented again on a day once a Session Summary or Welcome back was shown.
- Dismissals are keyed by card type + activity id / exam id / date and stored in the existing banner-dismissal mechanism.
- **Interview not started** appears only right after the Exit that caused it.

### 3.13 Interview Report redesign — asset `interview-report.html`
Builds on the **current** report (`InterviewReportContent` and its sections). Keep the structure, header, focus handling, loading/error/retry, the decision flow (focus picker, save, saved state, continue) and the 2×2 equal choice cards. Section order and changes:

1. **Header:** unchanged.
2. **Overview** (`ReportSummary`): unchanged; adds the interview duration next to the question bank.
3. **Score breakdown** (`ReportScorecard`):
   - **Tiles:** keep the three tiles (civics accuracy with bar · correct “x of asked” · incorrect). Recolour correct/incorrect with the status tokens. Add a grey **definition line** under each tile (H-2):
     - accuracy: “Correct answers out of the questions asked.”
     - correct: “You need {passAt} correct to pass the {version} test.”
     - incorrect: “Includes {partial} partly correct answer(s). {failAt} incorrect ends the interview.”
   - **Threshold line:** unchanged.
   - **NEW — Your last 5 simulations:**
     - bars of correct answers against a dashed **pass {passAt}** line, ✓/✗ above each bar, dates below; the current interview labelled **“This one”**;
     - same test version only, abandoned attempts excluded, empty slots dashed;
     - legend and **Show as table**; time axis mirrors in RTL.
   - **English:** shows the E-2 outcome: Passed / Not passed / **Skipped** (“Your microphone wasn't available.”) / Not required, with a detail line.
   - **Disclaimer:** unchanged.
4. **NEW — Missed focus areas:**
   - one row per focus area with ≥ 1 incorrect or partial answer in this interview: name, “{missed} missed of {asked}” (or “{partial} partly correct of {asked}”), and a segment bar (correct / partly / incorrect);
   - footnote “From this interview only. Focus areas with no misses aren't listed.”;
   - section omitted when there are no misses.
5. **Question-by-question** (`ReportOutcomes`):
   - **Header:** keep the collapsible header; its count reads “{total} · {toReview} to review”.
   - **Per question:**
     - a coloured start border;
     - the verdict badge with a symbol: ✓ Correct / half-circle **Partly correct — counted as incorrect** / ✗ Incorrect;
     - the **focus area** name;
     - **You said:** “…” (both turns for a follow-up: “…” … then: “…”; “Your answer isn't available.” when missing);
     - **Accepted answers:** ….
   - **Mobile:** the badge moves under the question.
6. **Strengths and focus areas** (`ReportStrengths`): unchanged.
7. **Choose the next step** (`ReportDecision`):
   - unchanged choices, behaviour and saved state;
   - **NEW:** under the title, “Based on this interview:” plus miss chips (H-4);
   - Practice/Study open with the missed focus areas preselected (existing suggested-focus behaviour);
   - The saved state's button (**Close report**) use `CardActionGrid`. 
  8. Once the report closes, the app starts the chosen action if the chosen action is a practice or a study or any other activity.

**`MockExamReview` contract additions** (server review builder, `handler.ts` ~L1230–1330; client types in `apiClient.ts`; all optional, so old reports still render):
```ts
scorecard.history?: { completedAt: string; correct: number; asked: number; passed: boolean; isCurrent: boolean }[]; // ≤ 5, same version, status 'completed' only
scorecard.english.readingOutcome?: 'passed'|'not_passed'|'skipped'|'not_required'|null;
scorecard.english.writingOutcome?: same;
scorecard.civics.partial?: number;
scorecard.durationMinutes?: number | null;
missedFocusAreas?: { categoryId: string; title: string; missed: number; partial: number; asked: number }[];
questionOutcomes[].focusCategoryId?: string; questionOutcomes[].youSaid?: string[] | null;
```

---

## 4. Data changes (migrations; PR named in brackets)

### 4.1 `learning_activities` [PR-2]
```sql
create table public.learning_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  mode text not null check (mode in ('standard','practice','study')),
  test_version text not null check (test_version in ('2008','2020')),
  focus_category_ids text[] not null default '{}',
  exam_id uuid references public.mock_exams(id) on delete set null,
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  ended_at timestamptz,
  outcome text check (outcome in ('completed','exited','interrupted')),
  summary_shown_at timestamptz,
  check ((ended_at is null and outcome is null) or (ended_at is not null and outcome is not null))
);
create unique index learning_activities_one_open_per_user on public.learning_activities(user_id) where ended_at is null;
create index on public.learning_activities(user_id, started_at desc);
alter table public.graded_answers add column activity_id uuid references public.learning_activities(id) on delete set null;
```
- **RLS:** owner select / insert / update. No delete. **[VERIFY]** the session FK name and `sessions.id` type.
- **Server write rule:** the transcript Lambda sets `graded_answers.activity_id` only if the activity belongs to the user and is open; otherwise it writes null and logs.

### 4.2 English section outcomes [PR-3]
- Add `reading_outcome` and `writing_outcome` (`text`, check in `passed`, `not_passed`, `skipped`, `not_required`, null while the section isn't reached) to `mock_exams`.
- **Writers** set both the outcome and the legacy `*_passed`:
  - skipped → `*_passed = null`
  - not required → `null`
  - passed → `true`
  - not passed → `false`
- **Readers switch to the outcome:**
  - review builder (`handler.ts` ~L1230–1330)
  - report facts English
  - `ReportScorecard`
  - snapshot builder / engine `english.ts` **[VERIFY each]**
- **Backfill:**
  - `include_english_simulation = false` → `not_required`
  - `*_passed` true/false → passed/not_passed

  Past skips can't be told apart from failures, so they stay `not_passed` (documented).

### 4.3 Answer ↔ message links [PR-3]
- Add `answer_client_message_ids text[] not null default '{}'` to `mock_exam_answers` and `graded_answers`.
- The client sends `answerMessageIds` with each answer: the current `client_message_id`, plus the earlier attempt's id when this is the confirmation retry for the same item (the hook knows this via `awaitingConfirmationRef`).
- The server keeps only ids that exist in `messages` for this user and session.
- The review builder reads the texts with one query on `messages(user_id, client_message_id)`. A missing text shows "Your answer isn't available."

### 4.4 Interview language [PR-3]
- `mock_exams.interview_language text not null default 'en-US' check (interview_language in ('en-US','es-ES','fr-FR','ar-SA'))`.

### 4.5 Remove `review_answers` [PR-1]
1. `update public.mock_exams set review_decision = 'finish_for_now' where review_decision = 'review_answers'`. The note and timestamp are kept; the count is logged in the migration output.
2. Replace `mock_exams_review_decision_check` and recreate the save function without the value (same signature and grants **[VERIFY]**).
3. Remove the value from the client types (`apiClient.ts`, `mockExamService.ts`) and the locale message `…review_answers`.

### 4.6 Replaced interviews → abandoned [PR-1]
- **Code:** `startOrResumeMockExam` (`handler.ts` ~L1686) sets `status = 'abandoned'`, `completed_at = null`, `updated_at = now()`, scoped per A-3 (the user's in-progress attempts).
- **One-time data migration:**
  ```sql
  update public.mock_exams set status = 'abandoned', completed_at = null
  where status = 'completed'
    and (report_markdown is null
         or (include_english_simulation and english_stage is distinct from 'complete'));
  ```
  **[VERIFY]** against every completion path (`handler.ts` ~L1814, ~L1848, ~L1940, ~L2031 all write `report_markdown`). Run it on a copy first and record the row count in the PR.

---

## 5. Pull requests

### PR-1 — Interview correctness and officer behaviour
Branch `fix/interview-simulation-correctness` → `dev`. Migrations: §4.5, §4.6.

| Task | Change | Files |
|---|---|---|
| P1-0 | **[RUN]** Reproduce A-1 by running E2E E7 ("Start new requires confirmation…") and a unit test calling `startStandardInterview('new')` with an unfinished exam and no options. Record the results | `tests/e2e/workspace-cards.spec.ts`, `useConversation.test.tsx` |
| P1-1 (A-1) | Add `confirmedReplace?: boolean` to the hook's `startStandardInterview` options (contract change; document it). The `'user'`-origin challenge applies only when `!confirmedReplace`. Pass `confirmedReplace: true` from: the Resume card after its confirmation, the Controls dialog after confirmation, the welcome message's Start new after its confirmation, and the report "New interview" (no unfinished exam exists then, but harmless). Unconfirmed paths stay challenged | `useConversation.ts` ~L2569, `App.tsx` ~L374/L413/L551/L1165, `RightPanel.tsx` |
| P1-2 (A-3) | `getLatestInProgress`: drop the `test_version` filter and return the latest unfinished attempt with its version. The hook lookup key becomes `userId` only. **Resume**: if the attempt's version ≠ the selected one, set the Question Bank to the attempt's version first (`updateUserSettings({ question_bank_test_version })`), then resume with the attempt's version. Server `startOrResumeMockExam`: `resume` looks up by user only and uses the row's version; `new` abandons every in-progress attempt of the user (§4.6) | `mockExamService.ts` ~L110, `useConversation.ts` ~L239/L266, `App.tsx`, `handler.ts` ~L1640–1700 |
| P1-3 (A-2, A-4) | Resume card copy per §3.5; Controls dialog uses the same confirmation string (replace `unfinishedInterviewDescription` value); English line from `include_english_simulation` | `ResumeInterviewCard.tsx`, `RightPanel.tsx`, locales |
| P1-4 (A-5) | Covered by F-2 in PR-2 (copy depends on the answer count). In PR-1, change only the confirmation copy that exists today | — |
| P1-5 (B-1, B-2) | Intro rules: add three lines (`examIntroTestVersion` "Civics test: {version} version.", `examIntroInput` "You can answer by speaking or typing.", `examIntroNoHints` "The officer won't give hints. You'll see feedback in your report afterwards."). Make `examIntroTopics` a template with `{count}` from the bank's category count (2008 = 9, 2020 = 8, from `focusCategories.ts` **[VERIFY]**) | `handler.ts` ~L1440–1460, `server-copy.ts`, locales |
| P1-6 (B-3) | Onboarding mode step: one line under Interview Simulation "Officer-led, one question at a time. Feedback comes after." | `LearningModeStep.tsx`, locales |
| P1-7 (C-1) | In `turn-policy.ts` `case 'hint'`: when `mode === 'standard'`, return a fixed reply `standardHintRefused` ("I can't give hints during the interview. Please answer as best you can.") with no grading, no advance and **no `used_hint` evidence** | `turn-policy.ts` ~L255–330, `server-copy.ts`, locales |
| P1-8 (C-2, C-3) | Standard prompt: add "Never state, spell or paraphrase any acceptable answer. For a wrong or partial answer reply in one short sentence (max 15 words) with no explanation." Server guard after the model reply in standard mode: if the reply contains any acceptable answer (case/diacritic-insensitive token match against the item's acceptable answers) or exceeds 25 words, replace it with the deterministic `standardAnswerAck` ("Thank you.") and log. Keep "Correct." prefix behaviour unchanged | `turn-interpreter.ts` ~L104, `handler.ts` ~L2925–2975, `feedback-copy.ts` |
| P1-9 (C-4) | Stop converting partial at save (`handler.ts` ~L1759: store `verdict` as is). Counts unchanged. Review builder already passes partial ✔. Report label "Partly correct — counted as incorrect" (new key) in `ReportOutcomes.tsx`. Check `mostMissedFromAnswers` counts partial **[VERIFY]** | `handler.ts`, `ReportOutcomes.tsx`, locales |
| P1-10 (D-2) | `CenterPanel` `handleSend` and the Send button: disabled when `appStatus === 'processing'` | `CenterPanel.tsx` ~L165, ~L391 |
| P1-11 (D-3) | Keep the text until the send is accepted: the hook returns a promise from `sendTextMessage`; `CenterPanel` clears only on success and restores on failure with an inline "Couldn't send. Try again." **[RUN]** current behaviour first | `CenterPanel.tsx`, `useConversation.ts` ~L1421 |
| P1-12 (D-1, D-5, D-6, J-2) | Placeholders (§3.1), mic failure copy (three cases; map from the existing mic error kinds **[VERIFY names]**), composer logical properties (§3.1). Status island: **no label or visual change**; add `aria-live="polite"` and `aria-atomic="true"` to its wrapper | `CenterPanel.tsx`, `VoiceHub.tsx`, locales |
| P1-13 (E-1) | One instruction line in `EnglishStageActions` per section: reading "Read the sentence on screen out loud.", writing "Listen to the sentence, then type it." | `EnglishStageActions.tsx`, locales |
| P1-14 (H-2) | Moved to PR-3 R-6 (the report redesign) | — |
| P1-15 (H-3) | §4.5 | migration, `apiClient.ts`, `mockExamService.ts`, locales |
| P1-16 (I-1) | §4.6 + tests that the returning intro (`loadMockExamHistory`), engine aggregate/policy, review lookups and the chat review marker ignore abandoned attempts | `handler.ts`, migration |
| P1-17 (J-4) | **[RUN]** Account switch in the same tab: no previous user's cards, report, typed text or lookup. Fix any leak found | `App.tsx`, hooks |

**PR-1 tests:**
- **Start new:** unconfirmed is challenged; confirmed from each entry point starts; cross-version resume switches the bank and resumes the right exam; `new` abandons all in-progress attempts.
- **Intro:** contains the version, input and no-hints lines; topic count 9 vs 8.
- **Officer:** a Standard hint is refused with no `used_hint`; Practice/Study hints are unchanged. Fixtures for wrong, partial, multi-part and "what's the answer?" never contain an acceptable answer; a reply over 25 words is replaced.
- **Partial:** stored and shown as "Partly correct — counted as incorrect"; pass/fail counts unchanged.
- **Composer:** Send disabled while processing; text restored on failure.
- **Migrations:** `review_answers` rejected by the RPC after migration; existing rows mapped. Abandoned excluded from every consumer; the data migration selects only unfinished attempts (fixtures for each completion path).
- **Copy:** locale parity for all new keys.

### PR-2 — Activity lifecycle, Exit, cards, report timing
Branch `feat/activity-lifecycle-exit` → `dev`. Migration: §4.1.

| Task | Change |
|---|---|
| S-1 | Migration §4.1, `learningActivityService.ts` (start, touch, end, closeStale, getOpen, getSummary), types, RLS tests |
| S-2 | `useLearningActivity` coordinator per §2; `activityGate` input to `useConversation`; bump the request generation on end; refuse sends and voice outside `active` |
| S-3 | Hook every start path in §2.3 to `start` (after the existing start succeeds) and every end trigger in §2.4 to `end` |
| S-4 (F-1, F-2, F-3) | `ActivityExitButton` (§3.1), Exit dialogs (§3.4), ended input (§3.2); `VoiceHub` and `EnglishStageActions` disabled outside `active`; transcript actions disabled when ended. New shared `CardActionGrid` (§3.0), used by every card, dialog and the report's saved state |
| S-5 (F-4, F-5) | `handleSimulationModeChange` goes through the Exit dialog (switch rows) when an activity is active; Clear Conversation ends the activity first (`exited`), then clears |
| S-6 (G-2, G-3; asset `session-summary-card.html`) | Server summary: extend the transcript Lambda (or the recommendation history endpoint **[VERIFY best owner]**) with an `activity_summary` read that returns, for an activity id: answered, correct, partial, first-try eligible/clean (evidence rule), focus areas covered (categories of answered items), due count from the plan, and Study position **[VERIFY]**. No AI. The client renders `SessionSummaryCard` (§3.7); `cardTypes.ts` adds `session_summary` and `activity_in_progress` |
| S-7 (G-1, G-4, G-5) | **Resume Interview redesign** (§3.5, payload additions, plan recommendation, warm-up); **Interview not started** (§3.6); card order and dismissal keys (§3.12) in `cardPolicy.ts` |
| S-7b | **Welcome back** card (§3.9): new `welcome_back` card type, eligibility in `cardPolicy.ts`, payload from weekly stats, the latest ended activity of today, today's saved `review_decision`, due count and today's Strong delta (from the first snapshot of the day). **Daily Brief Yesterday strip** (§3.10): extend `DailyBriefPayload` with `yesterday: { kind: 'interview_completed'|'interview_paused'|'practice'|'study'; … } | null` built from `learning_activities` + `mock_exams` for the previous local day. **Interview paused notice** (§3.11) after Pause and switch |
| S-8 (F-6) | Activity in progress banner (§3.8); stale close as `interrupted` on hydration (§2.5); one-time summary via `summary_shown_at` |
| S-9 (I-2) | **Report timing:** (a) delete the 10-answer milestone block and `showProgressCard` (`useConversation.ts` ~L1695–1716, ~L1391) and its locale key; (b) on the **first activity start of the local day**, call `completeSession(sessionId, { reason: 'activity_started' })`; (c) on every activity end (§2.4, all outcomes, all modes, **including Exit of an unfinished interview**), call `completeSession(sessionId, { reason: 'activity_ended' })`; (d) keep the existing catch-up |
| S-10 (I-2) | **Server `aggregateSession`:** accept `reason`. With **zero graded answers today**, write a deterministic facts-only report (date, activity started, mode, today's plan primary action; **no Bedrock call**). With an unfinished interview, the facts add `simulationInProgress: { answered, testVersion }` and the markdown adds "Interview Simulation in progress — {n} answered" (never pass/fail; never counted in `simulations`). The extra optional facts field must be tolerated by `parseReportFacts` **[VERIFY; else bump the version per the reporting ADR]** |
| S-11 (I-2) | **On-demand refresh:** when the learner opens or downloads **today's** report while an activity is `active`, the viewer shows "Updating your report…", calls `completeSession(…, { reason: 'viewed' })`, and the server regenerates only if the newest `graded_answers.created_at` for the session > `daily_progress_reports.updated_at`, else returns the stored report. On failure: show the stored report with "Couldn't update — showing the last saved version." Earlier days open directly | 
| S-12 (J-1) | Focus management for the Exit dialogs and the new cards (focus moves to the card heading on end, the end is announced through the card's heading/`role="status"`, not through new island labels) |
| S-13 | `completeSession` contract change (`reason` optional; old callers default to `activity_ended`). Document it in the API contract and ADR 0011 "Learning activity lifecycle" |

**PR-2 tests (red first):**
- **State machine:** every transition, including failures; a double Exit makes one write; a late response after Exit is dropped; sends and voice are refused outside `active`.
- **Activities:** one open activity per user (unique index); a start closes the previous one; the outcome matches the §2.4 table for each trigger.
- **Exit and cards:** dialog copy for all six cases; Escape cancels; focus return. Ended line per mode; transcript actions disabled. Cards per outcome; order and once-a-day Brief rule; dismissals per activity id.
- **Interruption (F-6):** same-day banner Continue/End; next-day interrupted close and one-time summary; `summary_shown_at` respected across devices.
- **Summary:** server counts match fixtures; first-try only with eligible answers; empty lines omitted; engine off.
- **Report timing (I-2):** no report at 10/20 answers; a facts-only report at the first start with no Bedrock call (mocked); a report at each end including an unfinished interview, which appears as "in progress" with no pass/fail and is excluded from `simulations`; on-demand regeneration only with new answers, with the failure fallback.
- **Offline:** an Exit queued and retried.
- **RLS:** another user cannot read or write activities.
- **Accessibility:** RTL composer layout; 320 px width; screen-reader names for the Exit icon.

### PR-3 — Report enrichment and interview language
Branch `feat/report-enrichment-interview-language` → `dev`. Migrations: §4.2, §4.3, §4.4.

| Task | Change |
|---|---|
| R-1 (E-2) | §4.2 writers and readers. The skip branch (`handler.ts` ~L1926) writes `skipped`; exempt/English-off interviews write `not_required`; the scorecard and report show the four labels (§3.13). The markdown says "English reading: skipped." |
| R-2 (H-1) | §4.3. The client sends `answerMessageIds`; the server validates and stores them; the review builder joins the texts; `ReportOutcomes` shows "You said" (both turns for a retry) or "Your answer isn't available." |
| R-3 (H-4) | Miss chips under “Choose the next step” (incorrect + partial) |
| R-6 (H-2, report redesign) | Implement §3.13 on top of the current report components: review-builder additions (`history`, `missedFocusAreas`, `focusCategoryId`, `youSaid`, `partial`, `durationMinutes`, English outcomes), `ReportScorecard` definitions, last-5 chart (reuse the existing chart components in `src/components/charts/` (add a `ScoreBars` there if none fits)), new `ReportMissedFocusAreas.tsx`, `ReportOutcomes` per §3.13 item 5, `ReportDecision` chips and `CardActionGrid` in the saved state. Old reports without the new fields render as today |
| R-4 (B-4) | **Interview language:** the intro card (before Ready) shows a language choice **only** when `user_settings.age_residency_exception in ('exception_50_20','exception_55_15')`: "Your profile says you qualify to take the civics test in your own language with an interpreter." with radio options **English** / **{app language name}**. The choice is saved to `mock_exams.interview_language` on Ready (server validates the exception server-side). When non-English: the officer speaks and replies in that language; each question shows the official English text beneath; `include_english_simulation = false` and outcomes `not_required`; the choice persists on Resume. **Grading [STOP if unsupported]:** answers in the chosen language must be graded against the English acceptable answers. Route them to the paraphrase grader with a cross-language instruction (the exact-match bank matcher is English-only); add fixtures per locale. Server copy for the officer in es-ES/fr-FR/ar-SA needs native review |
| R-5 | Docs: F-08/F-17 deltas, `docs/DATABASE.md`, receipt, ADR 0012 "Interview language and English outcomes" |

**PR-3 tests:**
- **English outcomes:** each writer path; readers use outcomes; backfill mapping; skipped shown as "Skipped"; exempt shown as "Not required".
- **"You said":** multi-part shows both turns; missing message shows the fallback; ids from another user or session are rejected.
- **Chips:** present only for misses.
- **Report redesign:** history only same-version completed exams, ≤ 5, current marked; chart table view equals the bars; missed-focus rows only for areas with misses; partial badge text; English outcome labels; definitions per tile; missing new fields render the old layout; RTL mirroring; 320 px.
- **Interview language:** the choice is hidden without the exception and shown with it; the server refuses a non-English language without the exception. Officer copy is in the chosen language; English question text is shown; grading fixtures pass for es/fr/ar answers; Resume keeps the language; English sections are skipped.

---

## 6. Edge cases (each needs a test)

| Case | Expected |
|---|---|
| Exit while the officer is speaking | Audio stops, the request aborts, `ending` → `ended`; no new message appears |
| Exit while an answer is being checked | If the server already graded it, the answer counts (it is in `graded_answers`); the late reply is dropped; the summary reflects the server state |
| Exit before Ready | Exit hidden; switching modes just switches |
| Exit during English reading/writing | Same as interview Exit; the exam stays in progress at that stage; Resume returns to it |
| Exit while the Practice focus picker is open | Exit hidden (the activity hasn't started); the picker's own Cancel applies |
| Two tabs, Exit in one | The other tab receives the end via the next action or refresh (the coordinator re-reads the open activity on focus); its input becomes disabled |
| Second device mid-activity | Opening the app shows the in-progress banner (Practice/Study) or the Resume card (interview) |
| Day changes during an active Practice | The next answer after midnight belongs to the new session; the open activity is closed `interrupted` at the next start or hydration, per §2.5 **[VERIFY session rollover behaviour]** |
| Start new while another device has the interview open | The server abandons it; the other device's next request receives the existing "no active exam" error, shows the Resume/Start card and refreshes the lookup |
| Interrupted activity with no answers | Closed silently; no summary |
| Engine off | The Session Summary hides "Up next"; mode buttons remain |

---

## 7. Gates (every PR, from a clean clone)
- **Visual check:** for every card touched, a screenshot next to its asset (same variant, light/dark, desktop/mobile, LTR/RTL) in the PR.
- **Always:** `npm ci` · `npm run lint` · `npm run typecheck:test` · `npx vitest run` (full suite) · `npm run verify:governance` · `npm run build`.
- **With migrations:** `npm run db:verify` and `npm run docs:db:check`.
- **Playwright:** viewports 1280×800, 1024×600 and 390×844, plus one ar-SA run, covering E2E: Start new confirmed; cross-version resume; Exit in each mode → correct card; ended composer; same-day banner; Session Summary actions; report updated at Exit; report opened mid-activity updates.
- **Evidence:** paste exact commands and exit codes. State what didn't run and why.

## 8. Builder checklists

**PR-1**
- [ ] P1-0 reproduction results recorded (A-1, D-3)
- [ ] Confirmed Start new works from every entry point; unconfirmed is still challenged
- [ ] One unfinished interview across versions; Resume switches the bank with the card notice
- [ ] Start new confirmation copy identical on the card and in Controls
- [ ] Intro has the three new lines; topic count per bank
- [ ] Standard hint refused, with no `used_hint`; no acceptable answer ever in an officer reply; wrong-answer reply ≤ 25 words
- [ ] Partial stored and shown; counts unchanged
- [ ] Send disabled while processing; typed text kept on failure
- [ ] Placeholders, mic messages, English instructions in four locales; status island labels unchanged, wrapper has `aria-live="polite"` + `aria-atomic="true"`
- [ ] Composer uses logical properties
- [ ] `review_answers` removed (migration, RPC, types, copy)
- [ ] Abandoned status written; data migration run on a copy, count recorded; all consumers tested
- [ ] Account-switch check done
- [ ] Gates green; [VERIFY] answers in the PR

**PR-2**
- [ ] Table, RLS, service and coordinator in place; `useConversation` only gates
- [ ] Red Exit icon at the inline start, 44 px, tooltip and name per mode; hidden/disabled per state; RTL correct
- [ ] Exit dialogs (six cases), ended line, transcript read-only
- [ ] Mode switch and Clear Conversation go through Exit
- [ ] `CardActionGrid`: every card/dialog button equal size (desktop columns, one column under 560 px)
- [ ] Resume Interview redesign, Interview not started, Session Summary, Session ended, Activity in progress, Welcome back, Daily Brief Yesterday strip, Interview paused notice — each matches its asset in light/dark, desktop/mobile, LTR/RTL
- [ ] Card order and dismissal keys per §3.12
- [ ] Interrupted handling with one-time summary
- [ ] 10-answer report and chat summary removed
- [ ] Report at the first start (facts only, no AI) and at every end, including the unfinished interview "in progress"
- [ ] On-demand refresh with fallback
- [ ] Focus and live-region behaviour
- [ ] `completeSession` reason contract documented; ADR 0011
- [ ] Gates and Playwright green

**PR-3**
- [ ] English outcomes written and read everywhere; backfill run; labels shown
- [ ] "You said" with both turns and the fallback; id validation
- [ ] Miss chips
- [ ] Interview Report redesign per §3.13 and `interview-report.html` (last 5, missed focus areas, You said, partial, English outcomes, definitions); old reports unchanged
- [ ] Interview language for exempt learners only; server-validated; grading fixtures pass in es/fr/ar
- [ ] Docs, ADR 0012, receipts
- [ ] Gates and Playwright green

## 9. Acceptance criteria (owner checks)
1. Pressing **Start new** after confirming always starts a new interview. The old one is marked abandoned and never appears as a result, in the returning intro or in recommendations.
2. An unfinished interview in either version is always offered. Resuming one in the other version switches the Question Bank and says so first.
3. The intro states the test version, input options and the no-hints rule, with the correct topic count.
4. During an Interview Simulation, the officer never gives a hint or states an answer. Wrong answers get one short sentence. "Correct." still follows right answers.
5. A **red stop icon** sits at the start of the message input during any activity. It asks to confirm with the right message, then ends the activity, closes input, and shows the right card: Resume / Not started / Report / Session Summary / Session ended.
6. Switching modes and Clear Conversation end the current activity the same way.
7. A same-day return shows the in-progress banner. A next-day return shows the interrupted activity's summary once.
8. The daily report:
   - is created when the day's first activity starts, as facts only;
   - updates whenever any activity ends, including Exit of an unfinished interview, shown as "in progress";
   - updates before opening it mid-activity;
   - is never refreshed every 10 answers, and no chat progress summary appears.
9. The interview report keeps its current design and adds: the last 5 simulations against the pass mark, missed focus areas, "You said" next to accepted answers, "Partly correct — counted as incorrect", English **Skipped / Not required**, score definitions and miss chips.
10. Learners with the 50/20 or 55/15 exception can take the interview in their language. Everyone else stays in English.
11. Every new string exists in four languages; the layout works in Arabic, at 320 px and with a keyboard only.
12. Every card and dialog matches its asset, and **all buttons on a card are the same size**. The status island looks and reads exactly as before; screen readers announce its changes.

## 10. Stop-and-ask [STOP]
- Any migration or contract change beyond §4 and §5.
- Cross-language grading can't meet the fixtures (R-4).
- Study has no identifiable natural end or position source (S-6).
- The I-1 data rule disagrees with any completion path.
- Session rollover at midnight conflicts with §2.5.
- Native review is unavailable for officer copy in es/fr/ar (R-4).
