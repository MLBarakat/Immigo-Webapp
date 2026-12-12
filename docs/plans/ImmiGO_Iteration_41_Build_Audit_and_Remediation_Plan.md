# ImmiGO — Iteration 41 build audit and remediation plan

**Subject:** the build of `ImmiGO_Interview_Simulation_and_Activity_Lifecycle_Build_Plan_v2.md` (PR-1, PR-2, PR-3), as delivered in `Immigo-Webapp-dev - iteration 41`.
**Branch rule:** `dev` only. No `main`, no merge, no deploy, no force-push. Nothing in this plan authorises `supabase link`, `db push` or `migration repair`.
**Status:** audit complete. Nothing in the app has been changed by this audit.

---

## 0. Verdict

**NO-GO for the lifecycle features (PR-2). Conditional GO for PR-1 and PR-3 after the fixes in RP-1 and RP-2.**

The static quality is good. Typecheck, lint, governance and the production build all pass, no dependency was added, and the locale files for the new strings are in parity across all four languages. The rules in PR-1 (hint refusal, officer reply guard, partial stored, abandoned status, English outcomes) are implemented and well structured.

The **lifecycle is not wired end to end**. Three links in the chain are missing, and together they make the Session Summary wrong in every mode, make "Interview not started" appear after an interview that has answers, and leave completed interviews with an open activity and an unlocked composer. None of this is caught by the tests, because the new UI components and the summary endpoint have no tests at all.

### What I ran, and what I could not run

| Check | Result |
|---|---|
| `tsc -p tsconfig.test.json --noEmit` | **Pass** |
| `eslint . --max-warnings 0` | **Pass** |
| `npm run verify:governance` | **Pass** (19 features, 224 test mappings) |
| `npm run build` | **Pass** (the 1.85 MB main-chunk warning is the existing one). The PR-3 receipt says this was never run; it now has been |
| Full `vitest run` | 160 files passed, 6 failed. Five are the integration suites that need a local Postgres (`ECONNREFUSED 127.0.0.1:55322`). The sixth, `VoiceHub.test.tsx` (2 tests), **fails under full-suite load but passes alone on both it40 and it41**. It is a flaky test, not a regression. 1423 tests passed |
| **Not run** | Playwright E2E (no browsers or login here); the five database-backed integration suites (migrations, RLS, review decision, evidence capture, learner profile, workspace layout); any visual comparison against the mockups; any screen-reader pass. Every finding below comes from reading the code and from the checks above, and each says how to confirm it |

---

## 1. Plan coverage scorecard

**Done** = implemented as specified. **Partial** = implemented with a gap. **Missing** = not implemented. **Defect** = implemented but wrong.

### PR-1 — interview correctness

| Task | Status | Note |
|---|---|---|
| P1-0 [RUN] reproduce A-1 | Missing | No run is recorded. `tests/e2e` was not touched |
| P1-1 `confirmedReplace` | **Partial** | Added and passed from the Resume card, Controls dialog and welcome message. **Five other callers still call `startStandardInterview('new')` with no confirmation and silently get `false` when an interview is unfinished** (F-13) |
| P1-2 A-3 one unfinished interview across versions | Partial | Lookup is by user; bank switch happens in `App.tsx`. Failure of the settings write is not surfaced; no cross-version test (F-15) |
| P1-3 Resume card copy | Partial | The confirmation string is unchanged from it40. The primary button reads "Resume", not "Resume interview" (F-17) |
| P1-5 intro lines and topic count | **Done** | 9 for 2008, 8 for 2020, verified against `focusCategories.ts` |
| P1-6 onboarding line | **Done** | `common.json` `standardDetail` |
| P1-7 Standard hint refused | **Done** | `turn-policy.ts` ~L264, no `used_hint` evidence |
| P1-8 officer reply guard | **Done** | `guardStandardReply` (`feedback-copy.ts` ~L165), 25-word cap, acceptable-answer token match |
| P1-9 partial stored and shown | **Done** | Stored as `partial`, counted incorrect, label key added |
| P1-10 Send disabled while processing | **Done** | `CenterPanel.tsx` ~L207, ~L481 |
| P1-11 keep text until accepted | **Done** | Restores on failure with `sendFailed` |
| P1-12 placeholders, mic copy, island ARIA | Done, with a risk | Wrapper has `aria-live` and `aria-atomic` as instructed, but the inner `role="status"` was kept, so the live regions are nested (F-11) |
| P1-13 English instruction lines | **Done** | `instructionReading`, `instructionWriting` |
| P1-15 remove `review_answers` | **Done** | Migration is correct and reversible in intent |
| P1-16 abandoned status | Partial | Writer and the main readers are right; the data migration is irreversible and unaudited (F-06); live-progress counts abandoned English attempts (F-22) |
| P1-17 [RUN] account switch | **Missing** | No test, and App-level activity UI state is not reset on user change (F-16) |
| PR-1 receipt | **Missing** | No PR-1 receipt exists in `docs/receipts/` (F-07) |

### PR-2 — lifecycle, Exit, cards, report timing

| Task | Status | Note |
|---|---|---|
| S-1 migration, service | Done | Unique open index, owner RLS, no DELETE; `activity_id` column added |
| S-2 `useLearningActivity` | Partial | State machine and offline queue are sound. Never ends as `completed`; `last_activity_at` is never touched; `answered` is always 0 (F-02, F-19) |
| S-3 start/end hooks | **Defect** | Standard activities are started with `examId: null` (F-03); no completion hook (F-02) |
| S-4 Exit icon, dialogs, ended input, `CardActionGrid` | Done | Components exist and follow the spec. **No tests** (F-05) |
| S-5 mode switch and Clear Conversation | Done | |
| S-6 server summary | **Defect** | Reads `graded_answers.activity_id`, which nothing writes (**F-01**) |
| S-7 Resume redesign, Interview not started, card order | Partial | Built. Order is right, but see F-01 for when "not started" appears |
| S-7b Welcome back, Yesterday strip, paused notice | Partial | Built; depends on the linkage fixes; Brief suppression rule missing (F-08) |
| S-8 in-progress banner, stale close | Partial | Stale close uses `now`, not `last_activity_at`, and refreshes **today's** report instead of the interrupted day's (F-19) |
| S-9 report timing client | Partial | Ten-answer milestone removed. Duplicate end-of-activity calls (F-12) |
| S-10 server `reason`, facts-only | Done | `aggregateSession` handles all three reasons; no-Bedrock path exists |
| S-11 on-demand refresh | **Partial** | No "Updating your report…" state, no failure fallback, wrong trigger conditions, the viewer keeps the stale object (**F-04**) |
| S-12 focus and announcement | **Missing** | No focus move, no `role="status"` on the new cards (F-11) |
| S-13 contract | Done | `reason` optional, defaults to `activity_ended` |

### PR-3 — report enrichment

| Task | Status | Note |
|---|---|---|
| R-1 English outcomes | **Done** | Four outcomes persisted; legacy booleans still written |
| R-2 "You said" | Partial | Works in the normal case; session and role not validated; legacy reports show "unavailable" on every row (F-09, F-10) |
| R-3 miss chips | Done | |
| R-6 report redesign | **Partial** | See F-09: duration always null, no per-question focus label, Last-5 chart defects, missed-focus section is a plain list |
| R-4 interview language | Stopped by the builder | Correct to stop (§10 [STOP]); the column and index ship with no reader or writer (F-20) |
| R-5 docs, receipt, ADR | Partial | Receipt contains figures I cannot reconcile (F-07) |

---

## 2. Findings register

Severity: **P0** blocks use of the feature; **P1** serious, fix before the next release; **P2** important; **P3** polish or debt. "Confirm by" says how to prove the finding, because several come from code reading only.

### P0

**F-01 — Nothing writes `graded_answers.activity_id`, so every Session Summary is empty and Exit shows the wrong card.**
- **Evidence:** `persistGradedAnswer` (`handler.ts` ~L838–L865) inserts no `activity_id`. `buildActivitySummary` (~L1263–L1380) counts `graded_answers where activity_id = :id`. The client sends `activityId` on turns (`apiClient.ts` ~L660), but the handler only reads it for the summary request (~L2487). No trigger or other writer exists.
- **Consequence:** `answered`, `correct`, `partial`, focus areas and first-try are always 0/empty in Practice, Study and Interview summaries. In `App.tsx` ~L331–L347, a Standard Exit with N answers gets `summary.answered === 0` (0 is not nullish, so the `?? lastExitAnswered` fallback never runs), shows **"Interview not started"**, and **skips `refreshStandardInterviewLookup`**, so the Resume card may not appear until a reload.
- **Fix:** accept `activityId` on the turn request; the server verifies it against `learning_activities` (same user, open) and writes it on every `graded_answers` row; an unverifiable id writes null. Also make the Standard Exit decision use `manager.unfinishedStandardInterview.current_index` (the exam row) as the answer count, not the activity summary.
- **Tests (red first):** server: a graded turn with a valid open activity stores `activity_id`; another user's or an ended activity's id stores null. Summary: fixtures give the right counts. App: Exit with 5 answers shows the Resume card and never "Interview not started".
- **Confirm by:** a unit test of `persistGradedAnswer`, or `select activity_id from graded_answers` after a Practice turn in a local database (expected today: all null).

**F-02 — An interview that finishes never ends its activity (`completed` is never written).**
- **Evidence:** the only `endActivity` call sites are `'exited'` (`App.tsx` ~L572, ~L1027, ~L1056, ~L1536). `examCompleted` is handled in `useConversation.ts` ~L1738/~L1766, with no hand-off to the coordinator. The hook tests only exercise `exited`.
- **Consequence:** after a completed interview the gate stays open (the composer is not locked, voice can restart), the activity row stays open until the next start or the next day, the §2.4 row "examCompleted → completed" never happens, and no end-of-activity report or card hand-off runs from the lifecycle. The ended-composer "report" line (`interviewCompleted`) is unreachable in practice because the activity never reaches `ended`.
- **Fix:** an `onExamCompleted` callback from `useConversation` calls `activity.endActivity('completed')`. For Practice and Study, **confirm with the owner** whether either has a natural end (plan §2.4 left this as [VERIFY], the builder omitted it); until decided, they end only by Exit or interruption, which should be stated in the ADR.
- **Tests:** hook: `completed` and `interrupted` transitions; App: interview completion locks the composer and opens the Interview Report; the activity row has `outcome = 'completed'`.

### P1

**F-03 — Standard activities are never linked to their exam (`exam_id` always null).**
- **Evidence:** `startActivity({ mode: 'standard', examId: null })` at `App.tsx` ~L761 and ~L907; the other start paths pass no exam id. `getReviewDecision(ownerId, latest.exam_id)` at ~L412 therefore never has an id. The plan §2.3 says "Link `exam_id`; a resume reuses the open activity of that exam".
- **Fix:** after a successful start/resume, call a new `LearningActivityService.linkExam(activityId, examId)` with the id from the session response (the exam run id); on resume, reuse the open activity whose `exam_id` matches instead of closing it and opening a new one.
- **Tests:** start links the exam; resume reuses the activity; Welcome back reads the saved decision.

**F-04 — On-demand report refresh (S-11) is only partly built and misfires.**
- **Evidence:** `openDailyReport` (`App.tsx` ~L229–L240) calls `completeSession(manager.sessionId, { reason: 'viewed' })` for **any** report on **any** date, whether or not an activity is active, using **today's** session id. The viewer keeps the object it already held (`setSelectedDailyReport(match)`), so the refreshed text is never shown. There is no "Updating your report…" state and no "Couldn't update — showing the last saved version." fallback (no such locale key exists). Download is not covered.
- **Fix:** refresh only when the opened report is today's **and** an activity is `active`; show the updating state; replace the viewer's report with the refreshed one; fall back to the stored one with the failure line on error; cover the download action the same way.
- **Tests:** earlier-day report opens directly with no call; today's report mid-activity shows "Updating…", then the new text; failure shows the fallback line.

**F-05 — The plan's PR-2 test list is largely unmet; no E2E exists for the lifecycle.**
- **Evidence:** no test references `ActivityExitButton`, `ActivityExitDialog`, `EndedComposer`, `SessionSummaryCard`, `WelcomeBackCard`, `InterviewNotStartedCard`, `ActivityInProgressBanner` or `InterviewPausedNotice`. Server tests do not reference `buildActivitySummary`, `validateAnswerMessageIds` or the abandon-all branch of `startOrResumeMockExam`. `tests/e2e` is unchanged, so `workspace-cards.spec.ts` was not updated for the redesigned Resume card. Every receipt records Playwright as not run.
- **Fix:** see RP-4 for the test list. This is what would have caught F-01 to F-04.

**F-06 — The abandon data migration is irreversible and leaves no record of what it changed.**
- **Evidence:** `20261210000100_abandon_incomplete_completed_interviews.sql` rewrites `status` and nulls `completed_at` on every completed row with no report, or with English enabled but not finished. It keeps no copy of the previous values and its own header says it is irreversible. The plan's [VERIFY] (that every completion path writes `report_markdown`) has no evidence in the receipts.
- **Risk:** a real completed interview whose report was never stored becomes "abandoned" and disappears from results.
- **Fix (before this migration runs against any shared database):** capture the affected rows first into an audit table `mock_exam_status_repairs (exam_id, previous_status, previous_completed_at, repaired_at)` with deny-by-default RLS (service-role read only), then update. Add a pre-flight query the owner runs on a copy and signs off, and record the count and a sample.
- **Owner approval needed** (new table = migration; `AGENTS.md`).

**F-07 — The receipts cannot be relied on as written.**
- **Evidence:** the PR-3 receipt reports `interview_language: en-US=92, es-ES=18, fr-FR=8, ar-SA=5` for a column that its own migration adds with `default 'en-US'`, so no row could hold anything else; it also says "DB unavailable for psql" and that the build "was NOT yet run". It records "Commit: SHA 17fa406 (PR-2 starting point)" as its commit and its header format differs from the PR-2 receipt. There is no PR-1 receipt. ADR 0012 is "Accepted" while R-4 is stopped. The PR-2 receipt records no Playwright run and no completed full test run.
- **Fix:** re-issue receipts with commands run from a clean clone and a freshly reset local database (real output, no estimated figures); add a PR-1 receipt; mark ADR 0012 "Accepted — R-4 deferred".
- I am not asserting intent. The numbers are internally inconsistent and should be replaced by real output.

### P2

**F-08 — The Daily Brief reappears after a Session Summary or Welcome back is dismissed.** Plan §3.12: the Brief is not presented again that day once either was shown. `cardPolicy.ts` ~L168–L230 falls through to the Brief after a dismissal. **Fix:** add `activityCardShownToday` to the policy state and suppress the Brief when set. **Test:** policy table.

**F-09 — Interview Report redesign gaps against §3.13 and `interview-report.html`.**
1. `durationMinutes` is hard-coded `null` (`handler.ts` ~L1550), so the duration line never shows. The server has no stored duration (the timer is client-local). Decision: store elapsed on the exam row in the existing completion write, or derive from `created_at` to `completed_at` and label it "elapsed". **Owner decision.**
2. The per-question focus-area label is not rendered (`focusCategoryId` is sent and ignored).
3. Last-5 chart (`ReportScorecard.tsx` ~L109–L200): dates are the raw ISO string; the dashed pass line is positioned as a percentage of the whole row, which includes the 96 px label column, so it is not aligned to the bars; the "Passed" table column and the per-row badge print the pass-mark text (`last5PassLine`), not "Passed" / "Not passed"; rows are keyed by `completedAt || correct`, which can collide; a dead `detail` variable remains.
4. Missed focus areas is a plain list inside `ReportScorecard`; the plan asked for a `ReportMissedFocusAreas` component with bars like the mockup.
5. A legacy report (no `youSaid`) now shows "Your answer isn't available." on every question, which contradicts "old reports render as today".
6. `history`, `youSaid` and `focusCategoryId` are not validated in `apiClient.ts` (only `missedFocusAreas` is).
- **Fix:** RP-2. **Tests:** chart alignment by DOM geometry, locale-formatted dates, table text, legacy payload snapshot, RTL, 320 px.

**F-10 — "You said" is weaker than the plan.** `validateAnswerMessageIds` (`handler.ts` ~L825) checks only that the id exists for this user. It does not check `role = 'user'` or that the message belongs to the session, as the plan's tests require. The client persists the message fire-and-forget while the request is already in flight, so a slow insert can lose the link silently. **Fix:** add the role and session checks; where a link is missing, fall back to a message looked up by timestamp window in the same session, or record the miss. **Owner decision (optional):** also snapshot the answer text on the answer row.

**F-11 — Accessibility requirements S-12 and J-1 are not met.**
1. No new card moves focus to its heading or carries `role="status"`; replacing the composer with the ended line announces nothing.
2. The island wrapper now has `aria-live="polite" aria-atomic="true"` **and** still contains the inner `role="status" aria-live="polite"`, while the wrapper toggles `aria-hidden`. Nested live regions can double-announce or stay silent when hidden. This follows your instruction, so verify before changing it. **Confirm by:** VoiceOver and NVDA on the island across a status change.
3. `ActivityExitDialog` returns focus through `useFocusTrap`; there is no test that it lands on the Exit button.

**F-12 — Duplicate report generation and a per-device start marker.** An activity end calls `completeSession(…, 'activity_ended')` from `App.tsx`, and `useConversation.ts` ~L1371, ~L2472 and ~L2923 still call `completeSession(sessionId)` on session end/clear (default reason `activity_ended`). The server regenerates with the model every time for `activity_ended`; only `viewed` has the "no newer answers" shortcut. The once-a-day `activity_started` marker lives in `localStorage`, so a second device repeats it. **Fix:** apply the "newest answer newer than the report" rule to `activity_ended` as well (forced only on first write of the day), and remove the legacy duplicate calls. **Test:** one end writes one report.

**F-13 — Five callers start a new interview with no confirmation and no feedback when one is unfinished.** `App.tsx` ~L773 (Progress block), ~L887 (onboarding hand-off), ~L932 (Daily Brief), ~L1058, ~L1228. The hook returns `false`, so the button does nothing. The Resume card normally outranks these, but the Progress block button is reachable. **Fix:** route to the Resume card's confirmation, or show a one-line "Finish or replace your unfinished interview first" with the Resume action.

**F-14 — "Start new" is not atomic.** `startOrResumeMockExam` (`handler.ts` ~L1928) abandons every in-progress exam and then inserts the new one. If the insert fails, the learner's unfinished interview is gone and no new one exists. **Fix:** insert first, then abandon every other in-progress row (`id <> newId`), or do both in one database function. Consider a partial unique index on `(user_id) where status = 'in_progress'` to enforce A-3 in the database (**migration, owner approval**).

**F-15 — Cross-version resume is untested.** `App.tsx` ~L745–L762 switches the bank, then calls `manager.startStandardInterview` in the same tick, while the hook reads the version from state or a ref that may not have updated. A failure of `updateUserSettings` is swallowed. **Confirm by:** a test where an unfinished 2008 exam and a selected 2020 bank produce a resume request carrying 2008 and a resumed exam with `test_version = '2008'`.

**F-16 — Account-switch isolation (P1-17 [RUN]) is untested and incomplete.** `App.tsx` resets only `welcomeBack` when the user disappears (~L366, ~L378). `activitySummary`, `interviewNotStarted`, `pausedNotice`, `exitRequest`, `lastExitAnswered` and the coordinator's `lastEnded`, `bannerActivity`, `interruptedActivity` are not cleared on a direct A→B switch. **Fix:** one reset effect keyed on `user?.id`; **test:** user A's card, report and typed text never appear for user B.

**F-17 — Deviations from the mockups and plan copy, unchecked visually.** The Resume button reads "Resume" (plan: "Resume interview"); the Exit icon is a red outline (asset: filled; the builder noted this); the Resume confirmation copy is unchanged from it40 (P1-3). No screenshot comparison against `docs/plans/assets` was made. **Fix:** RP-4 visual pass.

**F-19 — Lifecycle details that drift from §2.5.**
- `touchActivity` is never called, so `last_activity_at` stays at the start time; the server does not update it on graded answers as §2.5 requires. The "same day" test in hydration therefore uses the start time.
- An interrupted close sets `ended_at = now()`, not `last_activity_at`.
- For an interrupted Standard activity the end-of-day report refresh runs for `sessionIdRef.current` (**today's** session) rather than the interrupted day's session (`App.tsx` ~L331).
- `emitEnded(…, 0)`: the `answered` field is always 0 and unused.
- **Fix:** touch on every accepted turn (throttled to once a minute) and on the server's graded write; close with `ended_at = last_activity_at`; refresh the report for the activity's own `session_id`.

**F-25 — `learning_activities` allows the client to rewrite any column.** The UPDATE policy checks only `user_id`, so a client can change `mode`, `test_version`, `exam_id`, `session_id` and `focus_category_ids` after the fact, and the server summary trusts those columns. The INSERT/UPDATE policies also do not check that `session_id` and `exam_id` belong to the same user. **Fix (owner approval, migration):** restrict updatable columns (column grants or a small `end_learning_activity` / `link_learning_activity_exam` RPC) and add ownership checks on the foreign keys. Rationale: the plan's own rule "server owns numbers".

### P3

- **F-18 — File growth.** `App.tsx` grew from 1,562 to 2,164 lines (+39%) and `handler.ts` by 269. The activity orchestration (exit flow, paused notice, summary loading, Welcome back, Yesterday strip) belongs in hooks (`useActivityCards`, `useExitFlow`) and the report builder, summary and answer-link code in handler modules. Do this only **after** the characterization tests in RP-4 exist (`AGENTS.md`).
- **F-20 — `interview_language` ships with no reader or writer.** Column, check constraint and index exist; R-4 is stopped. Decide whether to keep the expand-only schema or drop it from the migration until R-4 is cleared. Before R-4 can start it needs: cross-language grading fixtures per locale, a decision on how the exact-match matcher handles non-English answers, and native review of the es/fr/ar officer copy.
- **F-21 — Pre-existing: seven keys missing from `common.json` in es-ES, fr-FR and ar-SA** (`account.profile.locationRequired`, `locationState`, `sessionTimezone`, `sessionTimezoneHelp`, `auth.locationState`, `auth.selectState`, `auth.sessionTimezoneDefault`). These fall back to English for non-English users. The same gap exists in iteration 40. The parity test does not cover this namespace.
- **F-22 — `liveProgressService.ts` ~L227 counts English attempts from abandoned interviews** (no status filter).
- **F-23 — Flaky tests under load:** two `VoiceHub` tests and the `useWhisper` timeouts. They pass alone.
- **F-24 — `FOCUS_CATEGORY_IDS` exists in three places** (client, scheduler, `turn/focus.ts`). The counts are right today; drift is possible.
- **F-26 — Machine-authored es/fr/ar copy for the new strings** (155 new en-US keys, including the report and activity strings, each with an es-ES, fr-FR and ar-SA counterpart) is flagged in the receipts but has no review owner.

---

## 3. Remediation pull requests

Order: **RP-1 → RP-2 → RP-3 → RP-4 → RP-5.** RP-1 is a release blocker. Every RP: branch from `dev`, red tests first with the failure shown, smallest change, a change receipt with real command output, clean-clone gates (§5).

### RP-1 — Make the lifecycle actually work (P0/P1)
Branch `fix/lifecycle-wiring`. No migration.

| Task | Change | Files |
|---|---|---|
| L-1 (F-01) | Accept and verify `activityId` on turns; write `activity_id` on `graded_answers` | `transcript/handler.ts` `persistGradedAnswer` and its callers (~L3206 and the Practice/Study paths), `apiClient.ts` already sends it |
| L-2 (F-01) | Standard Exit decides "not started" from the exam row answer count; always refresh the lookup | `App.tsx` ~L331–L347 |
| L-3 (F-02) | `onExamCompleted` → `endActivity('completed')`; composer locks and the Interview Report opens | `useConversation.ts` ~L1738/~L1766, `App.tsx` |
| L-4 (F-03) | `linkExam`; resume reuses the exam's open activity | `learningActivityService.ts`, `App.tsx` ~L745–L762, ~L907 |
| L-5 (F-19) | Throttled `touchActivity` on each accepted turn; server updates `last_activity_at` on graded writes; interrupted close uses `last_activity_at`; refresh the activity's own session | `useLearningActivity.ts`, `handler.ts`, `App.tsx` ~L331 |
| L-6 (F-13) | Unfinished-interview feedback on the five unconfirmed starts | `App.tsx` |
| L-7 (F-16) | One reset effect keyed on `user?.id` for all activity UI state and the coordinator | `App.tsx`, `useLearningActivity.ts` |
| L-8 (F-14) | Insert-then-abandon (or one DB function) in `startOrResumeMockExam` | `handler.ts` ~L1928 |

**Tests (red first):** `persistGradedAnswer` with valid, foreign and ended activity ids; summary counts from fixtures; Standard Exit with 5 answers shows the Resume card and never "Interview not started"; completion ends the activity as `completed`; `linkExam` and reuse; user A→B reset; failed insert leaves the old interview in progress; every transition in the state machine including `completed` and `interrupted`.
**Acceptance:** after Exit with answers, the Resume card shows within one render and the summary numbers are non-zero; after completion the composer is locked and `outcome = 'completed'` in the database.

### RP-2 — Report timing and the Interview Report (P1/P2)
Branch `fix/report-timing-and-redesign`. No migration unless F-09-1 chooses the stored-duration option.

| Task | Change |
|---|---|
| R-A (F-04) | S-11 as specified: today's report and an active activity only; "Updating your report…"; replace the viewer text; failure fallback; same for download. Add the two locale keys in four languages |
| R-B (F-12) | `activity_ended` uses the "newer answers than the report" rule except the first write of the day; remove the three legacy `completeSession` calls; move the start-of-day marker to the server (a facts-only report already stored for today means skip) |
| R-C (F-08) | Brief suppression rule in `cardPolicy.ts` |
| R-D (F-09) | Chart: formatted dates, aligned pass line (scale applies to the bar track only), "Passed" / "Not passed" text, stable keys, remove dead code. New `ReportMissedFocusAreas.tsx` with bars. Per-question focus label. Legacy report shows no "unavailable" line. Validate `history`, `youSaid`, `focusCategoryId` in `apiClient.ts`. Duration per the owner's decision |
| R-E (F-10) | `role = 'user'` and session checks in `validateAnswerMessageIds`; missing-link handling |

**Tests:** the plan's PR-2 report-timing and PR-3 report-redesign lists, plus legacy-payload snapshot, geometry check of the pass line against the bar track, RTL and 320 px.

### RP-3 — Data safety (needs your approval before any migration)
Branch `fix/activity-data-safety`.

| Task | Change |
|---|---|
| D-1 (F-06) | Audit table and pre-flight query for the abandon repair; owner signs the row count on a copy |
| D-2 (F-25) | Restrict `learning_activities` updates; ownership checks on `session_id` and `exam_id` |
| D-3 (F-14) | Optional partial unique index on in-progress exams per user |
| D-4 (F-22) | Status filter in `liveProgressService` |
| D-5 (F-20) | Decide: keep or drop `interview_language` and its index until R-4 |

Each migration: header with rollback, `db:verify`, `docs:db`, regenerated types, RLS tests including another-user denial. **None is applied to a linked or hosted database by an agent.**

### RP-4 — Tests, accessibility, receipts, visual QA
Branch `chore/lifecycle-tests-and-a11y`.

| Task | Change |
|---|---|
| T-1 (F-05) | Component tests for `ActivityExitButton` (name per mode, 44 px, RTL), `ActivityExitDialog` (six copies, Escape, backdrop, focus return), `EndedComposer` (each situation), `SessionSummaryCard`, `WelcomeBackCard`, `InterviewNotStartedCard`, `ActivityInProgressBanner`, `InterviewPausedNotice` (each variant in the mockups) |
| T-2 | Server tests: `buildActivitySummary`, `validateAnswerMessageIds`, abandon-all, `aggregateSession` reasons |
| T-3 | Playwright specs: Exit from each mode; ended input; Resume card after Exit; Welcome back same day; next-day interruption (clock mocked); cross-version resume; account switch. Update E7 and the Resume card selectors. Viewports 1280×800, 1024×600, 390×844, ar-SA |
| A-1 (F-11) | Focus to card heading and `role="status"` on every new card; announcement when the composer locks; screen-reader pass on the island |
| V-1 (F-17) | Screenshot each card and the report next to its asset in `docs/plans/assets`, light, dark, mobile, RTL; fix deviations |
| G-1 (F-07) | Re-issue PR-1, PR-2, PR-3 receipts from real runs; ADR 0012 status |
| I-1 (F-21, F-26) | Parity test across all namespaces; add the seven missing keys; native review list for es/fr/ar |
| F-1 (F-23) | Stabilise the load-sensitive tests |

### RP-5 — Maintainability (after RP-4 passes)
Extract `useActivityCards` and `useExitFlow` from `App.tsx`; move the summary, answer-link and review-builder code out of `handler.ts` into modules behind the new tests; consolidate `FOCUS_CATEGORY_IDS` (F-18, F-24). No behaviour change; characterization tests first.

---

## 4. Decisions I need from you

1. **Practice and Study natural end (F-02).** Do either of them end on their own (for example, Study after the last item), or only by Exit and interruption? The plan left this open.
2. **Interview duration (F-09).** Store elapsed time on the exam row (migration), or show elapsed from start to completion, or drop the line?
3. **Answer text snapshot (F-10).** Keep message links only, or also store a text snapshot on the answer row?
4. **Abandon repair (F-06).** Approve the audit table, and who runs the pre-flight on a copy?
5. **`learning_activities` hardening (F-25) and the in-progress unique index (F-14).** Approve the two migrations?
6. **`interview_language` (F-20).** Keep the unused column, or remove it until R-4?
7. **Island live regions (F-11).** Keep your instruction as is and test it with screen readers first, or remove the inner `role="status"`?

---

## 5. Gates (each RP, from a clean clone)

```
npm ci
npm run verify:governance
npm run lint
npm run typecheck:test
npx supabase start && npx supabase db reset
npm run db:verify && npm run docs:db:check
npx vitest run            # record file and test counts; list any failure by name
npm run build
npm run test:e2e          # record viewports run
```
A receipt must contain the real output of each command, the commit SHA of the change itself, and any gate that was not run with the reason. A gate recorded as "not run" blocks the PR.

## 6. Stop-and-ask

Stop and ask before: any migration (RP-3); changing the island markup; adding a dependency; changing an API contract beyond the optional `activityId` use already in the request; touching auth or CI; enabling any non-English officer behaviour.

## 7. What was done well (keep)

- The lifecycle state machine, the offline end queue, the idempotent end write and the one-open-activity unique index.
- `CardActionGrid`: one equal-button layout used by every card and dialog.
- The Standard officer guard and the deterministic hint refusal.
- Partial answers stored and shown as "Partly correct — counted as incorrect".
- English outcomes persisted with a legacy fallback and named check constraints.
- No new dependencies, no `any`, `@ts-ignore` or lint bypasses in the new files, and four-language parity for the new `conversation.json` strings.
