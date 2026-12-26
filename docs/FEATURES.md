# ImmiGO Feature Registry

**Version:** 1.0.0  
**Updated:** 2026-12-11  
**Machine-readable source:** `docs/features.json`  
**Policy:** `docs/CONSTITUTION.md`

This registry is the contract between the product, the tests, and every AI coding tool. A feature is not "done" because code exists. It is done when its behavior is listed here and protected by at least one executable test.

## How to use this registry

1. Find the feature ID that owns the behavior you are changing.
2. Read its invariants and its test map.
3. Run the mapped tests before editing.
4. Add or update a failing test before changing behavior.
5. Update this file and `docs/features.json` in the same change.

## Status meanings

| Status | Meaning | Change rule |
|---|---|---|
| `protected` | User-visible or security-relevant behavior that must not regress | Spec delta, failing test, explicit approval, test update |
| `active` | Supported behavior with a lower regression risk | Test update required; approval for contract changes |
| `experimental` | Intentionally incomplete or behind a flag | May change, but must stay tested |
| `deprecated` | Scheduled for removal | Do not add new dependencies on it |

## Feature index

| ID | Feature | Status | Primary owner |
|---|---|---|---|
| F-01 | Authentication and session ownership | protected | `src/context/AuthContext.tsx` |
| F-02 | Transcription FSM and reconciliation | protected | `src/context/TranscriptionContext.tsx` |
| F-03 | Audio capture and playback lifecycle | protected | `src/hooks/useVAD.ts` |
| F-04 | Conversation modes and Standard Interviews | protected | `src/hooks/useConversation.ts` |
| F-05 | Civics grading and turn policy | protected | `amplify/functions/transcript/turn/` |
| F-06 | Progress reports and daily learning | protected | `amplify/functions/aggregateSession/handler.ts` |
| F-07 | History persistence and pagination | protected | `src/services/chatPersistenceService.ts` |
| F-08 | Settings and preferences | protected | `src/services/userSettingsService.ts` |
| F-09 | Internationalization and RTL | protected | `src/i18n/` |
| F-10 | Accessibility and responsive layout | protected | `src/components/` |
| F-11 | Account settings and deletion | protected | `src/components/AccountSettingsPage.tsx` |
| F-12 | Notifications and feedback | active | `src/hooks/useNotifications.ts` |
| F-13 | API contracts and backend functions | protected | `src/services/apiClient.ts` |
| F-14 | Database schema and RLS | protected | `supabase/migrations/` |
| F-15 | Security and privacy boundaries | protected | `src/supabaseClient.ts` |
| F-16 | Observability and error handling | active | `src/logger.ts` |
| F-17 | Learner profile and unified recommendation engine | active | `amplify/functions/shared/recommendation/index.ts` (engine live; server-side legacy retired in PR-16a–c) |
| F-18 | Installable app shell (PWA) | protected | `public/sw.js` |
| F-19 | Workspace Card System | protected | `src/hooks/useCardCoordinator.ts` |

---

## F-01 — Authentication and session ownership

**Status:** protected  
**Entry points:** `src/context/AuthContext.tsx`, `src/context/authContextTypes.ts`, `src/hooks/useAuth.ts`, `src/components/AuthPage.tsx`, `src/supabaseClient.ts`

**Invariants**

- Supabase Auth is the only user authentication provider.
- Protected backend routes validate the Supabase bearer token server-side.
- Authentication is not authorization; ownership is enforced by RLS and user-scoped queries.
- Single-active-device replacement is intentional and must not be bypassed.
- Auth state changes must not unmount a live transcription session without cleanup.

**Tests:** `src/context/__tests__/AuthContext.test.tsx`, `src/components/__tests__/AuthPage.test.tsx`, `tests/ui-agent/specs/smoke/auth-onboarding.spec.ts`, `tests/ui-agent/specs/features/auth/auth.spec.ts`, `tests/e2e/lifecycle.spec.ts`

---

## F-02 — Transcription FSM and reconciliation

**Status:** protected  
**Entry points:** `src/context/TranscriptionContext.tsx`, `src/context/transcriptionReducer.ts`, `src/utils/diffReconciliation.ts`, `src/hooks/useWhisper.ts`, `src/workers/whisper.worker.ts`

**Invariants**

- Browser speech is speculative; Whisper is the truth ledger.
- The FSM guards every transition. Invalid transitions return the previous state.
- `WHISPER_COMPLETE` merges browser text and Whisper text, then returns to `LISTENING`; it must not strand the session in `COMMITTED`.
- Recovery is `FAILED -> RECOVERING -> LISTENING`. A direct `FAILED -> LISTENING` transition is blocked.
- `SESSION_END` clears speculative text and the active trace ID.
- Token-level reconciliation must not drop or duplicate committed text.

**Tests:** `tests/unit/transcription_state.test.ts`, `src/context/__tests__/TranscriptionContext.test.tsx`, `tests/unit/diff_reconciliation.test.ts`, `src/utils/__tests__/diffReconciliation.test.ts`, `tests/e2e/transcription_flow.spec.ts`, `tests/e2e/voice-roundtrip.spec.ts`, `src/hooks/__tests__/useWhisper.test.tsx`, `tests/e2e/voice-civics-clips.spec.ts`, `eval/stt/__tests__/adapters.test.ts`

---

## F-03 — Audio capture and playback lifecycle

**Status:** protected  
**Entry points:** `src/hooks/useConversation.ts`, `src/hooks/useVAD.ts`, `src/hooks/useWhisper.ts`, `src/utils/AudioRingBuffer.ts`, `src/utils/audioConditioning.ts`, `src/utils/audioUtils.ts`, `src/utils/bargeIn.ts`, `src/utils/micConsent.ts`

**Invariants**

- Microphone access is user-initiated and consent-gated.
- Workers, audio nodes, media streams, timers, and subscriptions are released on session end, unmount, and visibility changes.
- Barge-in must not leave two playback paths active.
- Echo and recognizer noise heard during or just after Polly playback never interrupt it and never become a learner turn; the decision is made per VAD segment against recent Polly responses, and an explicit stop command always interrupts.
- A suspected interruption pauses Polly instead of cutting her. She resumes from the same audio when only echo, recognizer noise, or silence follows (2 s, 6 s cap); the turn ends only on a stop command, verified speech that is not hers, or speech that carries on after the pause settles (400 ms). A paused turn never resumes after it was replaced or torn down, and a refused resume degrades to a normal interruption.
- The microphone's echo-cancellation state is read from the live track; only an explicit false relaxes echo matching, and an unreported value is treated as unknown.
- Device preferences are applied before the next session starts.
- Long-running audio work stays out of synchronous Lambda requests.

**Tests:** `tests/unit/audio_ring_buffer.test.ts`, `src/utils/__tests__/audioConditioning.test.ts`, `src/utils/__tests__/audioUtils.test.ts`, `src/utils/__tests__/bargeIn.test.ts`, `tests/unit/barge_in_echo_corpus.test.ts`, `src/hooks/__tests__/useWhisper.test.tsx`, `src/hooks/__tests__/useConversation.test.tsx`, `tests/e2e/voice-errors.spec.ts`, `tests/e2e/voice-permission-denied.spec.ts`, `tests/e2e/lifecycle.spec.ts`, `tests/unit/civics_clips.test.ts`, `tests/e2e/voice-civics-clips.spec.ts`, `tests/e2e/voice-full-audio-mode.spec.ts`, `tests/e2e/voice-accent-clips.spec.ts`, `tests/e2e/voice-leakage.spec.ts`, `tests/ui-agent/specs/features/center/voice-answer.spec.ts`

---

## F-04 — Conversation modes and Standard Interviews

**Status:** protected  
**Entry points:** `src/hooks/useConversation.ts`, `src/App.tsx`, `src/utils/recommendationActions.ts`, `src/context/conversationContextTypes.ts`, `src/components/ConversationHistory.tsx`, `src/components/CenterPanel.tsx`, `src/services/chatPersistenceService.ts`, `src/components/WelcomeModal.tsx`, `src/utils/onboardingHandoff.ts`, `src/services/userSettingsService.ts`, `src/context/ConversationContext.tsx`, `src/services/mockExamService.ts`, `src/hooks/useLearningActivity.ts`, `src/services/learningActivityService.ts`, `src/constants/examLimits.ts`, `src/components/cards/InterviewReportCard.tsx`, `src/components/cards/report/InterviewReportContent.tsx`, `src/hooks/useInterviewReport.ts`, `src/components/FocusOnboardingCard.tsx`, `src/components/FocusAreaCombobox.tsx`, `src/constants/focusCategories.ts`, `amplify/functions/transcript/handler.ts`, `amplify/functions/transcript/turn/engine-selection.ts`, `amplify/functions/shared/recommendation/scheduler/index.ts`, `amplify/functions/transcript/turn/focus.ts`, `amplify/functions/transcript/turn/mode-onboarding.ts`, `amplify/functions/transcript/turn/seeded-random.ts`, `amplify/functions/transcript/english-exercises.ts`

**Invariants**

- First-run onboarding is exactly three steps: Welcome, Learning Goal and Learning Mode. Learning Goal asks four required questions (main goal, interview timing, civics knowledge, spoken English) and two optional ones (N-400 filing window, age and residency); answers save as the learner types, saved answers are restored if onboarding is interrupted, and the step can be skipped.
- Onboarding status lives only in `user_settings` (`not_started`, `in_progress`, `skipped`, `completed`); legacy `has_seen_welcome=true` maps to `completed` and `false/null` maps to `skipped` so existing learners are never re-prompted.
- The welcome modal shows only for `not_started`/`in_progress` and is never offered again from Settings; there is no persistent onboarding card.
- Choosing a mode persists `completed`, `onboarding_completed_at`, and `preferred_mode`, then starts that mode. Practice and Study show a short deterministic localized continuation before the opening bubble; Standard suppresses that generic continuation because its one-bubble intro is the first message.
- Skipping (the Skip for now action, or Escape on the Welcome step) persists skipped, onboarding_skipped_at, and the Standard default, posts a deterministic continuation with an explicit Start a Standard Interview action, and never auto-starts a session. Escape on the Learning Goal and Learning Mode steps goes back one step and never skips.
- If the settings save fails, the modal offers Retry and Continue anyway; Continue anyway dismisses the modal for the current mount and completes the chosen handoff locally without claiming persistence.
- A same-day refresh after onboarding handoff replays the deterministic continuation instead of a Daily Brief until the mode's first message is persisted.
- `useConversation` requests one `daily_first_open` plan per authenticated user/app load and applies it to the existing right-panel state even when history exists or a session is active. The Daily Brief fetches its coach note only when it is eligible to appear.
- The Daily Brief is a card, not a chat message. It may appear with earlier history, but not during an active session, onboarding/handoff, a focus gate, a pending/failed unfinished-interview lookup, or while Resume takes precedence. Acting, dismissing, or starting another session suppresses it for that account-local day.
- An unfinished Standard Interview is presented in a Resume card with explicit Resume and confirmed Start new actions; a lookup failure shows retry only and withholds the Daily Brief. The existing Controls dialog remains unchanged.
- Any Controls mode change persists `preferred_mode`; a new daily session seeds `current_mode` from `preferred_mode` (standard fallback) and never overwrites an existing session.
- Standard Interview is the user-facing name for the existing scored interview flow; internal identifiers and scoring behavior remain unchanged.
- Standard Interview, Practice, and Study workflows preserve their turn semantics.
- In text mode, consecutive assistant bubbles from one turn appear sequentially with a short readable delay; voice mode continues to reveal them in step with Polly playback.
- Mode changes do not lose persisted history or corrupt the active exam run.
- Switching modes during an active activity ends it through a confirmation dialog (Pause and switch for an unfinished Interview Simulation, Switch for Practice/Study); the activity is recorded as exited and its progress remains saved (ADR 0011).
- Returning to an unfinished Standard Interview explicitly offers resume or start new.
- Starting a new Standard Interview marks every previously unfinished Standard Interview as completed; those closed interviews do not receive a new report or scorecard.
- The Daily Brief appears at most once per account-local date, even when prior conversation history is present; existing history is preserved and no welcome chat message is added.
- The Daily Brief's next-step actions come only from the existing `POST /recommendations` plan: the server's primary action plus at most one secondary. The client maps server ids and i18n keys but never computes an action; shown is recorded at most once per persisted snapshot on `welcome_banner`, and accepted or dismissed is recorded on click. When the engine is off, only the coach-note-backed neutral action can appear; when the plan is unavailable, no card appears.
- Capturing a resume or start-new decision never activates or deactivates voice mode: a text conversation stays text-only, and an active voice session keeps its microphone and playback.
- Starting a Standard Interview immediately displays its one-bubble intro and waits for Ready; resuming shows the resume intro and current question. The persisted intro, including its Ready action, survives refresh until the first question starts.
- The daily report is created (facts-only, no Bedrock call) when the first activity of the account-local day starts via completeSession reason activity_started; the once-a-day marker lives on the server, so a later start returns today's stored report. An activity end (reason activity_ended) regenerates only when an answer is newer than the stored report, and returns the stored report untouched otherwise; opening today's report mid-activity uses reason viewed with the same rule. Exit of an unfinished interview is shown in progress, never pass/fail, and excluded from simulations (PR-2/I-2, iteration 41 F-12).
- Reading/writing stages and stable prompt selections are preserved.
- An interview review is server-generated; the client renders it without inventing scores.
- The final graded answer of a Standard Interview explicitly states that the interview is complete and includes a deterministic score line with the total answered, correct, and incorrect counts plus the question at which the learner passed, when applicable; the next assistant bubble is one formal-but-warm qualitative sentence with no numbers, scores, or recommendations.
- The completion summary never mentions questions to review.
- Completion, returning intro, report, and scorecard describe the civics result as reaching or not reaching the passing threshold; the word failed is never used.
- The scorecard exposes `passAt` and `thresholdReached` so the client renders the recorded result without recalculating it.
- The completed-exam review presents the interview report, score breakdown, question outcomes, strengths, focus areas, and one explicit next-step decision; it has no separate question-review or detailed-report entry points.
- A live completion never opens the Interview Report by itself. The report link (Review this exam) is attached to the last AI feedback bubble, not shown as a separate bubble, and the learner opens the sheet by clicking it. The link persists with that bubble, so it reopens the saved report after a reload; older separate marker rows still render as a link row.
- Dismissing the review is not a decision; Save persists each next-step choice and Back returns to the choices without saving. A saved decision is immutable, and Practice/Study choices require one to three official USCIS focus categories that update the account goal atomically.
- A successful `finish_for_now` save closes the report automatically without inline confirmation or a second prompt.
- A saved next-step decision is shown consistently in the report and remains distinct from the follow-on action, which can be retried without changing the saved decision.
- When a decision is saved, the report shows that choice only. With no saved decision, the next-step section remains available until the learner sends a message after the completed interview; reopening the report after proceeding hides the section.
- `Learning Modes` is the user-facing name for the mode selector; internal `SimulationMode`, API `simulationMode`, and database values remain unchanged.
- Each Learning Mode row has a Begin button beside it. Begin takes the learner to the chat (on mobile it opens the interview workspace) and starts that mode by the existing rules, reading what the chat is doing: the same mode already running only shows the chat; a different running mode opens the exit/switch dialog; a paused activity of that mode is continued; a Standard Interview with an unfinished attempt asks Resume or Start new; otherwise Standard starts a new interview and Practice/Study switch mode and start an activity. The panel no longer shows a "Question mastery" block.
- Panels and charts never print a raw sample size ("n = 12"); evidence strength is shown only as words such as Provisional or Early. Question Bank Coverage counts each normalized category once, so its total equals the active bank (100 for 2008, 128 for 2020), and its bars use the status colours.
- Every open card blurs the chat behind it, whether centred or filling the stage. The composer clears as soon as a typed turn is submitted and is restored only if the send fails. The exit (stop) control is vertically centred with Send and Voice and stays clickable in voice mode. Speak and Type share one row at equal size.
- First-time Standard Interviews use version-specific limits: 2008 ends at 10 questions with a pass at 6 correct or a fail at 5 incorrect; 2020 ends at 20 questions with a pass at 12 correct or a fail at 9 incorrect. The interview ends as soon as either threshold is reached. With the 65/20 special-consideration profile and `RECOMMENDATION_ENGINE_MODE=on`, every mode draws only from the special list and Standard asks up to 10 questions, passes at 6 correct, and stops at 5 incorrect (D-12); off and shadow keep the legacy limits.
- First-time detection is per mode and test version. Standard is first-time when the learner has no completed interview with a real report; Practice and Study are first-time when no graded answer exists for that mode and version. Auto-closed abandoned interviews never count as completed reports.
- A first-time Standard Interview opens with exactly one English assistant bubble containing a device-local greeting (`Good morning.`, `Good afternoon.`, or `Good evening.`; missing or invalid hour uses `Hello.`), the officer introduction named after the resolved Polly voice, version facts, deterministic rules, and one combined instruction: "When you are ready, choose Speak to answer in your own voice or Type to key in your answer." The Speak (microphone) and Type (keyboard) actions, named "Answer by speaking" and "Answer by typing", are attached to that bubble. The first question starts only after the learner chooses one, and the choice sets the mode: Speak opens the microphone (after the one-time consent) and runs the interview by voice, Type runs it by text; if the microphone cannot start, the gate stays open. The gate buttons stay usable while the composer is closed. A returning Standard Interview that starts a new test folds the deterministic previous-score sentence into the same bubble.
- A resumed Standard Interview opens with one English resume intro bubble ("Welcome back. My name is Officer …" plus progress facts) followed by the current question; it does not replay the new-test intro or show Ready. The returning score comes from the latest completed interview for the same test version.
- The Standard first message and resume intro are deterministic and English-only, contain no digits, and never depend on the model; the officer name comes from the resolved Polly voice, including legacy voice aliases.
- Standard ignores focus areas entirely and hides the Learning Goals section, including the weekly target.
- Standard selection is dynamic: `mock_exams.question_ids` is the list actually asked and grows by one appended question per turn; `current_index` identifies the current question.
- Over the questions actually asked, 20% are least-recently-seen mastered review questions and 80% are split evenly between new and weak questions, with no repeats and a hard maximum of 10 of 20. Mastered and weak classification comes from the engine item model (D-13); when the plan is unavailable the selector uses neutral fallback facts.
- Each next-question lead-in is numbered ("Question N:", localized through `questionNumberLabel`) so the learner knows their position in the interview; in Study mode the number reflects the bank question number.
- Standard turns are exam-scoped: when a turn arrives in Standard mode without `examRunId` (for example after a page refresh), the server resumes the learner's in-progress exam, grades against the exam's persisted current question, advances that exam, and returns its id. A Standard turn never falls back to Practice question selection, so the interview cannot alternate or repeat questions.
- Topic diversity is owned by the engine scheduler: 2020 Standard and Practice use at least 6 of the 8 official USCIS categories (M-1778 09/25), no category more than 3 times, never more than 2 consecutive; 2008 Standard uses at least 5 categories with the same caps. `topicCluster` metadata suppresses the same cluster within the last 3 questions. Selection is seeded by exam/session id for reproducibility. Cross-bucket fall-back is preferred over constraint relaxation; relaxations are logged and never silently dropped. Study is sequential and does not use topic diversity. The retired `turn/topic-diversity.ts` helper is gone.
- The scheduler always serves the bucket furthest below its target share; ties break new, then weak, then review, then item ID.
- English reading and writing run only after a civics pass when English is enabled, then the report; a civics fail goes straight to the report, and disabled English goes to the report after civics. English never changes civics pass/fail, and a post-fail report says English was not administered.
- The English preference defaults on when nothing has ever been saved; an existing saved value, including off, is always respected once loaded, so the client never flashes false first.
- English reading runs with voice input and writing runs with text input; a mismatch renders a one-tap action on the task message (start voice / switch to typing). Skipping reading practice (microphone unavailable or declined) advances to writing without recording an incorrect answer; English never changes civics pass/fail.
- Practice and Study entry always ends at a chat Ready gate before the first question. A first-time entry explains the mode, why it matters, and what to expect, then opens the focus card; choosing or confirming a focus produces the Ready prompt. A returning entry shows per-version mastered, practiced-but-not-mastered, and not-yet-practiced counts for the overall bank and the saved focus, then the Ready prompt. In on mode those counts come from engine item statuses: mastered = mastered, practiced-not-mastered = any other seen status, not practiced = unseen (D-13). The gate reads the latest server-side focus (session goal first, then account goal), and no path skips it.
- Practice and Study intro bubbles carry no Continue or Edit actions; the focus card opens automatically and is the only action surface. The card states the limit of three focus areas, submits the focus, and stays actionable when submission fails. Confirming a focus produces the Ready prompt; only Ready selects and presents the first question.
- A first Learning Mode introduction is one assistant bubble only. For Standard, that bubble contains the greeting, officer introduction, version facts, rules, and the Ready instruction, and it carries the Speak and Type actions; there is no separate Ready bubble.
- A mode change commits the selection in the UI immediately and enters 'preparing' state, which locks text input and voice capture. The backend response is revealed when the transition completes: immediately on desktop, and when the learner returns to the chat tab on mobile. If voice was active when the switch was accepted, Polly speaks the transition response (with typewriter reveal and barge-in support) before resuming listening; text-mode transitions render without Polly.
- The first-run welcome introduces Learning Modes and offers Standard Interview, Practice, and Study as the first mode; choosing one closes the welcome and activates that mode.
- Practice and Study advance through every bank item for the selected test version over the learner's lifetime in that mode, continuing an unfinished pass across sessions; a pass restarts only after every item has been seen. In on mode the engine schedulers implement the same strict pass with no interleaved review slots (D-05).
- Practice and Study focus constrains question selection; a category cycle restarts only after a full pass and shows a deterministic notice.
- The Standard Ready gate reuses the existing opening-response path, returning `nextItemId: null` until the learner confirms. Practice and Study persist their gate in `sessions.mode_ready_pending`, which is cleared when Ready is confirmed; the focus card and Ready gate flags are mutually exclusive.
- The Standard Interview timer starts when the first question is presented, pauses and hides when the interview is interrupted, resumes the same unfinished exam's elapsed time in the same browser, and clears on completion.
- The Interview Report suggests two or three weakest categories from structured grading signals, never by reading qualitative report prose. The suggestion pre-fills the decision form only when the learner chooses Use this focus, and nothing persists until Save.
- The decision form replaces Cancel with Back, which returns to the choice cards and discards unsaved edits, and Save my choice with Save. The focus combobox appears in the report only for Practice and Study decisions and offers only official USCIS categories.
- Server-owned mode selection replaces the retired 60% accuracy rule; when the engine is off or its plan is unavailable the transcript Lambda uses neutral fallback selection and never recommends a mode. Mode labels remain localized via modeLabel, with French practice canonicalized as Mode entraînement.

**Tests:** `src/hooks/__tests__/useConversation.test.tsx`, `src/hooks/__tests__/useCardCoordinator.test.tsx`, `src/hooks/__tests__/useDailyBrief.test.tsx`, `src/hooks/__tests__/useInterviewReport.test.tsx`, `src/components/cards/__tests__/CardHost.test.tsx`, `src/components/cards/__tests__/InterviewReportCard.test.tsx`, `src/__tests__/App.cardCharacterization.test.tsx`, `src/components/__tests__/ConversationHistory.test.tsx`, `src/services/__tests__/apiClient.test.ts`, `src/services/__tests__/chatPersistenceService.test.ts`, `src/services/__tests__/mockExamService.test.ts`, `src/components/__tests__/ConversationHub.test.tsx`, `src/components/__tests__/CenterPanel.test.tsx`, `src/components/__tests__/FocusOnboardingCard.test.tsx`, `src/components/__tests__/FocusAreaCombobox.test.tsx`, `src/constants/__tests__/focusCategories.test.ts`, `amplify/functions/transcript/__tests__/english-exercises.test.ts`, `amplify/functions/transcript/__tests__/focus.test.ts`, `amplify/functions/transcript/__tests__/mode-onboarding.test.ts`, `amplify/functions/transcript/__tests__/mock-exam-routing.test.ts`, `amplify/functions/transcript/__tests__/engine-selection-routing.test.ts`, `amplify/functions/transcript/turn/__tests__/engine-selection.test.ts`, `amplify/functions/shared/recommendation/__tests__/scheduler.test.ts`, `amplify/functions/shared/recommendation/__tests__/time.test.ts`, `tests/ui-agent/specs/features/practice/practice.spec.ts`, `tests/e2e/edge-cases.spec.ts`

---

## F-05 — Civics grading and turn policy

**Status:** protected  
**Entry points:** `amplify/functions/transcript/turn/turn-policy.ts`, `amplify/functions/transcript/turn/turn-interpreter.ts`, `amplify/functions/transcript/turn/matching.ts`, `amplify/functions/transcript/turn/bank.ts`, `amplify/functions/transcript/turn/dynamic-answers.ts`, `amplify/functions/transcript/turn/server-copy.ts`, `amplify/functions/transcript/turn/feedback-copy.ts`, `amplify/functions/transcript/turn/paraphrase-grader.ts`, `amplify/functions/transcript/turn/seeded-random.ts`, `src/i18n/locales/en-US/conversation.json`, `src/i18n/locales/es-ES/conversation.json`, `src/i18n/locales/fr-FR/conversation.json`, `src/i18n/locales/ar-SA/conversation.json`, `amplify/functions/transcript/civics-dynamic-answers.json`, `amplify/functions/transcript/handler.ts`

**Invariants**

- Civics answers are graded server-side. The client never decides correctness.
- The 128-question bank matches the checked-in USCIS M-1778 (09/25) official-list fixture: official question wording, the 65/20 star list, the eight official categories and ranges, and an official answer for every static item that the grader accepts. Lenient grading synonyms are kept in `acceptableAnswers` only; Study mode presents official wording only.
- Partial answers, confirmations, hints, repeats, progress questions, and dynamic questions without verifiable current answers remain distinct.
- Dynamic answers are checked against the maintained dynamic-answer JSON; state-specific entries use the authenticated user's persisted registration/account state.
- For the representative question, any current U.S. House member listed for the selected state is accepted because registration does not collect a congressional district; clarifications use the approved wording "a U.S. representative from your state" and never a district-specific answer.
- The 2020 Congress-powers question accepts the official answer variants "Makes the federal budget" and "Approves the federal budget".
- `graded_answers` is the authoritative record for progress reports.
- A grading change requires an eval run and a reviewed prompt change.
- Server copy (`safeReplyKey`) is typed and localized for all four supported locales; exam content remains in English.
- The Standard completion announcement and deterministic score line are localized; the closing numeric facts (total, correct, incorrect, and pass point) are code-generated, while the model contributes exactly one qualitative sentence with no numbers, scores, or recommendations.
- The civics-to-English reading and writing transition lines, and the English-completion fallback, are localized; only the exercise prompt and task content remain English.
- The Standard Ready gate opening acknowledgement is localized when Study requests it; Practice keeps the English-immersion path.
- Final-answer feedback removes model-authored question sentences, next-question announcements, and the dangling lead-ins they leave behind without truncating complete statements before or after them.
- When feedback sanitizes to nothing, the fallback is verdict-aware and localized; it is never an empty non-answer.
- Committed civics feedback begins with a deterministic, mode-specific verdict prefix in the learner's locale. Only a "correct" verdict carries a leading verdict word ("Correct."); incorrect and partial verdicts stand alone without a verdict label so learners are not bluntly told "Incorrect." The prefix is applied after sanitization so a question-only model reply still falls back to verdict-aware copy.
- When a learner offers several ideas and more than one matches the acceptable answers, feedback acknowledges every matched idea rather than only the first.
- Practice near-miss retry copy is distinct from the generic retry; grading, scoring, and advancement are unchanged by that copy choice.
- HYBRID PARAPHRASE GRADING: after the deterministic bank match, a non-numeric static answer that failed deterministic verification may receive a second LLM semantic-review pass. The model proposes an equivalent verdict plus a canonical bank answer; code accepts only when the canonical answer is in the bank, non-numeric, and confidence >= 4. Accepted paraphrases are committed as `correct` with `matchedBy: 'llm_semantic'`, the canonical bank answer as `matchedAnswer`, and the model confidence as `matchConfidence`. The canonical bank answer is restated in the reply. Deterministic bank and raw-transcript matches keep `matchedBy: 'bank'` / `'raw_transcript'`; numbers and dates never use semantic acceptance.
- Question-bank IDs and test-version routing remain stable.

**Tests:** `amplify/functions/transcript/turn/__tests__/turn-policy.test.ts`, `turn-policy.flow.test.ts`, `turn-policy.confirmation.test.ts`, `turn-interpreter.test.ts`, `turn-interpreter.transcript-fixes.test.ts`, `turn-interpreter.prompts.test.ts`, `matching.test.ts`, `bank.test.ts`, `dynamic-answers.test.ts`, `feedback-copy.test.ts`, `paraphrase-grader.test.ts`, `amplify/functions/transcript/__tests__/mock-exam-routing.test.ts`, `amplify/functions/transcript/__tests__/bank-conformance.test.ts`, `welcomeBanner.test.ts`, `amplify/functions/transcript/__tests__/ssml.test.ts`, `amplify/functions/transcript/turn/__tests__/server-copy.test.ts`, `eval/civics/__tests__/civics-eval.test.ts`, `eval/feedback/__tests__/feedback-eval.test.ts`, `tests/unit/civics_clips.test.ts`, `eval/stt/__tests__/banks.test.ts`, `amplify/functions/transcript/__tests__/civics-dynamic-answers-freshness.test.ts`

---

## F-06 — Progress reports and daily learning

**Status:** protected  
**Entry points:** `amplify/functions/aggregateSession/handler.ts`, `amplify/functions/aggregateSession/reportFormat.ts`, `src/services/liveProgressService.ts`, `src/services/sessionEvaluationService.ts`, `src/hooks/useSessionEvaluation.ts`, `src/hooks/useConversation.ts`, `src/components/analytics/SessionAnalytics.tsx`, `src/components/analytics/MetricTile.tsx`, `src/components/analytics/BankProgressBar.tsx`, `src/components/analytics/CategoryMastery.tsx`, `src/components/reports/ReportArchive.tsx`, `src/components/reports/ProgressReportViewer.tsx`, `src/components/reports/ReportMarkdown.tsx`, `src/components/reports/printReport.tsx`, `src/components/LeftPanel.tsx`, `src/App.tsx`

**Invariants**

- Reports are generated from persisted messages and authoritative graded answers.
- The Lambda never overrides recorded verdicts with model judgment.
- All report numbers are rendered from recorded grading facts; Bedrock supplies qualitative commentary only.
- Category ratings are not inferred from transcript prose or copied forward as scores.
- A report's displayed date and grading facts refer to the account-local session date.
- Live civics analytics use committed `graded_answers`; accuracy is `correct / (correct + incorrect + partial)` and completeness is `correct / (correct + partial)`. Missing evidence is shown as “Not measured,” and completeness is not labeled mastery.
- Daily bank progress counts each item once using its latest committed verdict for the active test version; retries remain visible as attempts, and coverage is not labeled mastery.
- English reading and writing practice metrics use committed `mock_exam_english_answers`; uncertain attempts are shown separately and excluded from the scored denominator. No English Clarity or LLM language score is displayed.
- A session with no messages and no graded answers returns an empty report without calling Bedrock.
- The report includes the educational disclaimer and is upserted by `(user_id, date)`.
- Bedrock or database failures return a typed error, not a fabricated report.
- Learners can request a progress report at any time; the answer states current progress and the distance remaining, uses warm encouraging phrasing, and offers to continue.
- A requested progress report is grounded in mode-specific recorded facts: Standard reports questions answered and remaining, Practice reports today's activity, accuracy, and the weekly target, and Study reports the position in the sequential bank, questions ahead, and the current category.
- Weekly progress counts persisted graded answers from Monday through the current account-local date in the account time zone, across all three modes and all verdicts.
- A weekly target is optional and disabled when unset; the learning-goal card distinguishes an unset target from zero progress.
- Applying a saved focus in Practice or Study requires confirmation and sends it through the existing conversation message flow.
- There is no ten-answer milestone: no chat progress card and no per-answer report refresh; the next step after an activity is shown only through cards (PR-2).
- The activity card, the Practice progress answer, and the left-panel counters all use the same account-day daily stats.
- Opening today's report mid-activity uses reason viewed and regenerates only when newer graded answers exist, otherwise returns the stored report (PR-2/I-2).
- The left panel places Performance and Exports before USCIS Knowledge Bank, uses one panel-body scroller with sticky section headers, and keeps the weekly target in Learning Goals rather than a duplicate left-panel summary. Study Bank, Official USCIS Media, and Daily Progress Reports start collapsed; saved-focus confirmation remains available in Practice and Study.
- The activity card is never spoken, persisted, exported, or included in the LLM conversation window.
- Mastery means at least three graded attempts with more than 85% correct, counting every graded answer including Standard Interview answers.
- Practice and Study returning onboarding reports per-version mastered, practiced-but-not-mastered, and not-yet-practiced counts from authoritative graded answers, plus the same counts for the selected focus subset; this copy is deterministic and never model-generated.
- Suggested focus is derived from structured signals only: question mastery, previous exam misses, and recent graded answers by category. Qualitative report prose is never read by a model to produce it.

**Tests:** `src/services/__tests__/liveProgressService.test.ts`, `src/hooks/__tests__/useConversation.test.tsx`, `src/hooks/__tests__/useLearningActivity.test.tsx`, `src/components/__tests__/PanelHeaders.test.tsx`, `amplify/functions/aggregateSession/__tests__/handler.test.ts`, `amplify/functions/transcript/__tests__/mock-exam-routing.test.ts`, `eval/reports/__tests__/reports-eval.test.ts`, `tests/e2e/network-chaos.spec.ts`, `tests/e2e/workspace-cards.spec.ts`, `tests/ui-agent/specs/features/interview/report-decisions.spec.ts`, `tests/ui-agent/specs/features/interview/unfinished-card.spec.ts`, `tests/ui-agent/specs/features/cards/daily-brief-lifecycle.spec.ts`, `tests/ui-agent/specs/features/summary/practice-summary-exit.spec.ts`, `tests/ui-agent/specs/features/cards/card-layout.spec.ts`, `tests/ui-agent/specs/features/center/chat-persistence.spec.ts` (E-A1 left-panel structure)

---

## F-07 — History persistence and pagination

**Status:** protected  
**Entry points:** `src/services/chatPersistenceService.ts`, `src/components/ConversationHistory.tsx`, `src/components/ChatMessageContent.tsx`, `src/hooks/useConversation.ts`, `src/utils/revealTokens.ts`

**Invariants**

- Messages remain ordered and are never dropped or duplicated by pagination or refresh.
- Every client-created message carries a stable `client_message_id`; hydration replaces the warmed cache with the database page plus only locally displayed turns newer than the newest database row, deduped by `client_message_id` or `id`.
- History is user-scoped and RLS-protected.
- Loading older messages preserves scroll position and the active session.
- Transcript download reflects the persisted conversation.
- Transcript export labels each message by its durable speaker — USCIS Officer, Practice Coach, Study Coach, ImmiGO, Interview Report, or User — using the persisted speaker and falling back to persisted actions.
- Transcript export omits ephemeral banner, progress-card, and error bubbles, renders the exam-review marker as a localized report line, shows elapsed duration for same-day history or a date range across days, notes partial history when older pages are not loaded, and never includes a session id.
- Assistant messages render safe rich text — headings, paragraphs, lists, quotes, emphasis, code, and http(s) links — without injecting raw HTML; user-authored messages remain literal.
- Assistant feedback renders the verdict only in the reply text (a leading "Correct." for correct answers); no verdict badge or stamp appears on chat bubbles.
- The assistant reveal keeps paragraph breaks and list indentation so Markdown structure survives the typewriter and reconstructs the stored message exactly.

**Tests:** `src/services/__tests__/chatPersistenceService.test.ts`, `src/components/__tests__/ConversationHistory.test.tsx`, `src/components/__tests__/ChatMessageContent.test.tsx`, `src/utils/__tests__/revealTokens.test.ts`, `tests/e2e/infinite-scroll.spec.ts`, `tests/ui-agent/specs/features/practice/practice.spec.ts`

---

## F-08 — Settings and preferences

**Status:** protected  
**Entry points:** `src/App.tsx`, `src/context/AuthContext.tsx`, `src/services/userSettingsService.ts`, `src/types/settings.ts`, `src/components/ApplicationSettingsModal.tsx`, `src/components/RightPanel.tsx`, `src/components/FocusAreaCombobox.tsx`, `src/components/LeftPanel.tsx`, `src/components/FontSizeSelector.tsx`, `src/constants/focusCategories.ts`, `src/constants/voices.ts`, `src/constants/voicePreview.ts`, `src/hooks/useVoicePreview.ts`, `src/utils/fontSize.ts`, `src/utils/theme.ts`

**Invariants**

- Settings persist per user and survive reloads.
- Question Bank test-version and English-practice choices persist per account and are restored after refresh or sign-in.
- Application Settings has no Save or Cancel action: every selection applies immediately, updates the visible UI, and is queued to the database in order.
- Failed auto-saves surface an inline error while the chosen value remains selected for retry; a later successful save clears the error.
- Language, voice, audio-device, notification, and accessibility preferences keep their existing keys.
- Exactly two Polly voices exist per supported language: Ruth (default) and Matthew for English, Mía (default) and Andrés for Spanish, Léa (default) and Rémi for French, and Hala (default) and Zayd for Arabic.
- Legacy voice IDs (Joanna, Lupe, Pedro, Stephen, and accented variants) normalize to their supported replacement, and a voice from another language falls back to the selected language's default.
- Changing the selected voice previews one localized introduction in the newly chosen voice; consecutive previews for the same language never repeat the same sentence.
- Up to three official USCIS focus categories persist as the account learning goal with an optional weekly graded-answer target; the selector does not accept free-text Other. Focus options follow the resolved question-bank version's official categories: nine for the 2008 bank, eight for the 128-question list (USCIS M-1778 09/25), with no Geography in the 128-question list.
- Learning Goals are edited only in the right panel under Question bank and auto-save without a Save button; Application Settings does not edit or persist them.
- The right panel shows the engine-proposed weekly target from the server plan; when the engine is off the fixed suggestion of 20 applies. The stored target remains unset until the user chooses one.
- The target week is Monday through Sunday in the account time zone and counts answers from every mode.
- Invalid or missing settings fall back to documented defaults.
- The mode selector is labeled Learning Modes; internal identifiers and API/database values stay unchanged.
- Focus selection is a searchable, accessible multi-select combobox with selected chips inside the input and All focus areas as the default. Choosing an individual category turns All off, removing the last category returns to All, and at most three official categories are allowed. The offered categories are version-specific (nine with Geography for 2008; eight without Geography for the 128-question list). A saved 2008 Geography goal resolves to Symbols and Recent American History under the 128-question list, and the old Principles id/title resolves to the new Principles of American Government category.
- The exact string `All focus areas` is stored in `learning_goal` as the All sentinel. Existing free-text goals are preserved as Other and are never discarded.
- Standard Interview hides the entire Learning Goals section, including the weekly target; focus settings apply only to Practice and Study.
- The English reading and writing preference defaults on when nothing has ever been saved; an existing saved value, including off, is always respected once loaded, so the client never flashes false first.
- When `RECOMMENDATION_ENGINE_MODE=on`, a `practice_english` recommendation enables English through the existing account setting and save path, and location, test-version, weekly-target and interview-date recommendations open only the existing settings UI. No new profile flow or setting is introduced.

**Tests:** `src/components/__tests__/ApplicationSettingsModal.test.tsx`, `src/components/__tests__/RightPanel.test.tsx`, `src/components/__tests__/FocusAreaCombobox.test.tsx`, `src/constants/__tests__/focusCategories.test.ts`, `src/services/__tests__/userSettingsService.test.ts`, `src/components/__tests__/PanelHeaders.test.tsx`, `src/components/__tests__/FontSizeSelector.test.tsx`, `src/constants/__tests__/voices.test.ts`, `src/constants/__tests__/voicePreview.test.ts`, `src/hooks/__tests__/useVoicePreview.test.tsx`, `src/utils/__tests__/fontSize.test.ts`, `tests/ui-agent/specs/features/settings/settings.spec.ts`

---

## F-09 — Internationalization and RTL

**Status:** protected  
**Entry points:** `src/i18n/index.ts`, `src/i18n/I18nProvider.tsx`, `src/components/LanguageSelector.tsx`, `src/i18n/locales/{en-US,es-ES,fr-FR,ar-SA}/{conversation,settings}.json`, `amplify/functions/transcript/turn/{server-copy,feedback-copy}.ts`

**Invariants**

- English, Spanish, French, and Arabic remain supported.
- Arabic renders RTL; layout, icons, and overlays respect direction.
- New user-facing strings live in locale files, not components.
- All user-facing copy — client and server — resolves from `src/i18n/locales/{en-US,es-ES,fr-FR,ar-SA}/`; inline per-locale maps or dictionaries in source files are forbidden.
- Every locale key exists in all four locales; missing non-English keys are a defect, not a fallback.
- Language changes persist and do not reset the active session.
- Learning Modes, Standard Interview onboarding, Practice/Study focus onboarding, the focus combobox, and report actions and statuses are localized in English, Spanish, French, and Arabic.
- Deterministic onboarding and report status copy is localized rather than model-generated; the All focus areas sentinel is displayed through a localized label.
- The focus combobox and onboarding card support RTL and dark mode without a new dependency.
- Ten-answer activity cards, threshold result lines, and report result labels are localized in English, Spanish, French, and Arabic.
- Server fallback, question-transition, Practice retry, silence, and unclear-session copy is localized in all four locales through a typed catalog; the official USCIS question remains English.
- Question-number lead-ins (`questionNumberLabel`) and Study bank-number labels are localized in all four locales; the official USCIS question remains English.
- Feedback copy preserves the official question in English while translating only the lead-in.

**Tests:** `src/i18n/__tests__/i18n.test.tsx`, `src/components/__tests__/RtlOverlays.test.tsx`, `src/utils/__tests__/focusCategoryLabels.test.ts`, `src/components/__tests__/PanelHeaders.test.tsx`, `src/components/__tests__/FocusAreaCombobox.test.tsx`, `src/components/__tests__/FocusOnboardingCard.test.tsx`, `amplify/functions/transcript/__tests__/mode-onboarding.test.ts`, `amplify/functions/transcript/turn/__tests__/server-copy.test.ts`, `amplify/functions/transcript/turn/__tests__/feedback-copy.test.ts`, `eval/feedback/__tests__/feedback-eval.test.ts`

---

## F-10 — Accessibility and responsive layout

**Status:** protected  
**Entry points:** `src/hooks/useFocusTrap.ts`, `src/components/RightPanel.tsx`, `src/components/MobileMenuOverlay.tsx`, `src/components/CenterPanel.tsx`, `src/components/Header.tsx`, `src/components/Footer.tsx`, `src/components/help/HelpPopover.tsx`

**Invariants**

- Interactive controls are semantic, labelled, keyboard reachable, and have visible focus.
- Modals trap focus, restore focus on close, and close on Escape where appropriate.
- Layout works at narrow and wide widths without horizontal overflow.
- Reduced-motion preferences are respected.
- Touch targets remain usable on mobile.
- Contextual help popovers (D3) expose a labelled ? trigger with aria-expanded/controls; desktop is a non-modal anchored popover, mobile a focus-trapped bottom sheet; Escape and outside click close and return focus to the trigger; help copy is localized in all four locales.

**Tests:** `src/components/__tests__/MobileMenuOverlay.test.tsx`, `src/components/__tests__/Header.test.tsx`, `src/components/__tests__/WelcomeModal.test.tsx`, `src/components/__tests__/PanelHeaders.test.tsx`, `src/components/help/__tests__/HelpPopover.test.tsx`, `tests/ui-agent/specs/visual/visual.spec.ts`, `tests/e2e/performance.spec.ts`

---

## F-11 — Account settings and deletion

**Status:** protected  
**Entry points:** `src/components/AccountSettingsPage.tsx`, `amplify/functions/deleteAccount/handler.ts`

**Invariants**

- Profile and password updates are authenticated and user-scoped.
- Account deletion requires a valid bearer token and deletes only the caller.
- Deletion uses the service-role key server-side only.
- Deletion failures return a safe error and do not claim success.
- Cascade deletion removes user-owned data.

**Tests:** `src/components/__tests__/AccountSettingsPage.test.tsx`, `amplify/functions/deleteAccount/__tests__/handler.test.ts`, `tests/ui-agent/specs/features/settings/settings.spec.ts`, `tests/ui-agent/specs/features/privacy/account-deletion-real.spec.ts`

---

## F-12 — Notifications and feedback

**Status:** active
**Entry points:** `src/hooks/useNotifications.ts`, `src/components/NotificationsPanel.tsx`, `src/services/feedbackService.ts`

**Invariants**

- Notifications are user-scoped and respect notification preferences.
- Read/unread and clear-all state remain consistent.
- Feedback submission does not expose transcripts or PII beyond the intended payload.
- Feedback failures are visible to the user, not swallowed.

**Tests:** `src/hooks/__tests__/useNotifications.test.tsx`, `src/components/__tests__/HelpSupportModal.test.tsx`

---

## F-13 — API contracts and backend functions

**Status:** protected  
**Entry points:** `src/services/apiClient.ts`, `amplify/functions/transcript/handler.ts`, `amplify/functions/aggregateSession/handler.ts`, `amplify/functions/deleteAccount/handler.ts`, `amplify/functions/recommendation/handler.ts`, `amplify/functions/recommendation/resource.ts`, `amplify/backend.ts`

**Invariants**

- Routes remain `POST /transcript`, `POST /complete-session`, `POST /delete-account`, and `POST /recommendations` (D-01, F-17).
- `POST /recommendations` validates the bearer token before any work and uses only the owner-scoped Supabase client.
- Request/response shapes and status codes are contracts.
- Every protected route validates the bearer token before work.
- Invalid input returns `400`; missing/invalid auth returns `401`; downstream failure returns `500`.
- Backend handlers remain raw API Gateway handlers; no Express layer.
- `POST /transcript` accepts a validated speech-only progress-summary request and returns Polly audio without creating a user transcript or grading turn.
- Speech-only requests use the same voice resolver and speech sanitizer as conversation turns.
- Polly receives a sanitized copy of the reply: Markdown, emoji, raw HTML, decorative symbols, and date separators are removed or spoken as words without changing the visible response text.
- Only the two canonical voices for the requested language are synthesized; legacy IDs are mapped and cross-language or unknown voices fall back to that language's default.
- The completed-exam review response includes server-generated scorecard and question-outcome data; the client validates and presents those facts without calculating scores.
- Completed-exam scorecards carry additive civics fields `passAt` and `thresholdReached`; the client rejects a scorecard that omits them or whose `thresholdReached` contradicts the recorded correct count.
- `POST /transcript` accepts an optional `clientMessageId` for idempotent message persistence and returns the additive `verdictSegmentIndex`, which identifies the assistant segment carrying committed-answer feedback and is null when nothing was graded.
- Practice/Study entry and confirmation requests use `focusAreaIds`, `allFocusAreas`, `confirmFocus`, and `modeReady` without changing the existing transcript message contract.
- Existing transcript and complete-session request/response shapes are unchanged by recommendation shadow instrumentation (A-05).

**Tests:** `src/services/__tests__/apiClient.test.ts`, `amplify/functions/transcript/__tests__/mock-exam-routing.test.ts`, `amplify/functions/transcript/__tests__/ssml.test.ts`, `amplify/functions/aggregateSession/__tests__/handler.test.ts`, `amplify/functions/deleteAccount/__tests__/handler.test.ts`, `amplify/functions/recommendation/__tests__/handler.test.ts`, `tests/integration/websocket_api.test.ts`

---

## F-14 — Database schema and RLS

**Status:** protected  
**Entry points:** `supabase/migrations/`

**Invariants**

- Migrations are the only schema source of truth. The baseline records the existing hosted schema; later migrations advance it.
- Schema changes are expand/contract and include a rollback plan.
- Every user-owned table has RLS enabled and owner-scoped policies. No policy is unconditional or explicitly targets anon.
- Anon has no EXECUTE on public functions; `SECURITY DEFINER` functions pin `search_path`; trigger-only helpers revoke EXECUTE.
- Foreign keys to `auth.users` cascade on delete.
- Every public table except `sessions` keeps NOT NULL `created_at`/`updated_at` with an on-update trigger.
- Generated TypeScript types and `docs/DATABASE.md` stay in sync with migrations.
- `messages.client_message_id` is nullable and unique per session through a partial index; the client sends it on every user and assistant message.
- `sessions.mode_ready_pending` is a non-null boolean defaulting to false, and it can never be true at the same time as `sessions.mode_goal_pending`.
- `user_settings.learning_goal` is nullable and limited to 300 non-whitespace characters; `weekly_graded_answer_target` is nullable and positive when set.
- Completed interview decisions are constrained to supported choices, saved once through an authenticated owner-scoped transaction, and immutable thereafter; Practice/Study decisions atomically synchronize the account learning goal.
- Learning activities are writable by clients only through the lifecycle columns; identity changes, reopening, foreign links, service-role set sizing and early completion before the frozen set size are rejected by the guard trigger (M-2, M-4, M-5).
- The live round-trip test remains available behind `RUN_DB_ROUNDTRIP=1`.

**Tests:** `tests/integration/migrations.test.ts`, `tests/integration/learningActivityLifecycle.test.ts`, `tests/integration/gradedAnswers.roundtrip.test.ts`, `tests/integration/mockExamReviewDecision.test.ts`, `tests/integration/rls.crossUser.test.ts`

---

## F-15 — Security and privacy boundaries

**Status:** protected  
**Entry points:** `src/supabaseClient.ts`, `src/logger.ts`, `amplify/functions/transcript/handler.ts`, `amplify/functions/aggregateSession/handler.ts`, `amplify/functions/deleteAccount/handler.ts`

**Invariants**

- Secrets never enter `VITE_*` variables, client code, logs, tests, or commits.
- Authorization is enforced server-side and by RLS.
- Public database objects are deny-by-default: no anon table access to user data and no anon EXECUTE on public functions.
- Maintenance RPCs such as `purge_old_messages` are not callable by clients.
- Logs exclude tokens, raw authorization headers, transcripts, and unnecessary PII.
- External input is validated at the boundary.
- Error responses do not leak stack traces or secrets.

**Tests:** `src/services/__tests__/apiClient.test.ts`, `src/__tests__/logger.test.ts`, `src/context/__tests__/AuthContext.test.tsx`, `amplify/functions/deleteAccount/__tests__/handler.test.ts`, `tests/integration/migrations.test.ts`, `tests/integration/rls.crossUser.test.ts`, `tests/ui-agent/specs/features/privacy/account-deletion-real.spec.ts`, `tests/ui-agent/specs/features/legal/disclaimer.spec.ts`

---

## F-16 — Observability and error handling

**Status:** active  
**Entry points:** `src/logger.ts`, `src/ErrorBoundary.tsx`, `src/services/apiClient.ts`, `src/components/AppLoadingOverlay.tsx`

**Invariants**

- Errors are logged with operation and correlation context, not raw payloads.
- The error boundary renders a recovery path instead of a blank screen.
- API failures surface a typed error and a user-visible message.
- Loading, empty, error, and retry states remain distinct.

**Tests:** `src/__tests__/logger.test.ts`, `src/__tests__/ErrorBoundary.test.tsx`, `src/services/__tests__/apiClient.test.ts`, `tests/e2e/voice-errors.spec.ts`

---

## F-17 — Learner profile and unified recommendation engine

**Status:** active  
**Entry points:** `src/services/apiClient.ts`, `src/utils/recommendationActions.ts`, `src/hooks/useConversation.ts`, `src/hooks/useDailyBrief.ts`, `src/hooks/useCardCoordinator.ts`, `src/hooks/useInterviewReport.ts`, `src/App.tsx`, `src/components/RightPanel.tsx`, `src/components/CenterPanel.tsx`, `src/components/cards/`, `src/components/FocusOnboardingCard.tsx`, `src/services/mockExamService.ts`, `src/i18n/locales/en-US/conversation.json`, `amplify/functions/transcript/turn/mode-onboarding.ts`, `amplify/functions/transcript/turn/engine-selection.ts`, `amplify/functions/transcript/turn/review-recommendation.ts`, `amplify/functions/transcript/turn/engine-next-step.ts`, `amplify/functions/transcript/turn/turn-interpreter.ts`, `amplify/functions/transcript/turn/set-size.ts`, `amplify/functions/aggregateSession/reportFormat.ts`, `amplify/functions/aggregateSession/handler.ts`, `amplify/functions/shared/recommendation/index.ts`, `amplify/functions/shared/recommendation/setSize.ts`, `amplify/functions/shared/recommendation/io/`, `amplify/functions/recommendation/handler.ts`, `src/components/onboarding/icons/index.ts`, `src/components/onboarding/optionConfig.ts`, `src/components/onboarding/LearningGoalStep.tsx`

This feature is registered in PR-01. PR-G1 adds the unwired onboarding building blocks: local icon components, shared option config, processed artwork, four-locale copy, and the layout/question components. PR-Ia renders the server plan as the daily next-step card; PR-Ib adds the on-mode right-panel progress block, current-item chip, weekly-target suggestion and profile editor. PR-14a moves mock-exam review recommendation facts to the persisted engine plan and removes recommendation input from the completion-summary prompt. PR-14b supplies a server-rendered next step to the welcome/progress prompts and pre-selects the validated server focus on the Practice/Study card without saving it early. PR-15 moves the daily report's next steps to the server and bumps the prompt to v2. PR-16a through PR-16c retire the duplicate server-side recommendation logic: off/shadow use neutral fallbacks and legacy parity is preserved by frozen fixtures. Client-side cleanup lands in later retirement PRs. All earlier engine PRs left off/shadow behavior untouched. D-01 was resolved in PR-F: the deployment shape is a dedicated `recommendation` Lambda with `POST /recommendations`, while the engine core stays shared in-process for the shadow hooks in the legacy Lambdas. The first PR-F deployment uses `RECOMMENDATION_ENGINE_MODE=shadow`; legacy decisions stay user-visible until the documented shadow exit review approves switching to `on`. ADR 0006 records the architecture.

**Invariants**

- One engine module is the only producer of recommendations; no legacy recommendation logic remains in the transcript Lambda, the client or the database (the question_mastery view is dropped by migration M5).
- The consolidation guard fails on retired recommendation identifiers outside the engine folder; frozen fixtures replay legacy Standard, Practice and Study sequences and the SC-6 baseline after the selectors were deleted.
- The neutral bank-order fallback preserves the strict lifetime Practice/Study pass and announces a completed pass only on the pick that starts the next pass.
- Practice and Study set sizes are computed by `computeSetPlan` (engine `reco-2.0.0`) and frozen once on the activity by the service role; clients cannot write `set_size` or `set_reason`, the size never grows mid-set, and a natural end requires the frozen distinct-question count while a fatigue end is the only server-marked early completion (M-4, M-5).

- Fatigue recovery serves one highest-recall recovery question after three consecutive misses and ends the set on it whether it is right or wrong; accuracy and pace signals end the set on the next correct answer.

- The activity summary derives next-set options, today's budget, the come-back hook and the tomorrow teaser from the engine: at most four options with Finish always present, two bonus dismissals suppress bonus offers for the day, and the client localises numbers and codes but never chooses an option.

- Recommendations are deterministic: the same profile, evidence, injected `now` and engine version produce the same plan.
- The engine reads graded answers but never produces a verdict; civics grading stays with F-05.
- Every plan field is plain data and every user-facing string is an i18n key plus params.
- Learner data is read through the owner-scoped user client, never the service role; protected routes validate the bearer token first.
- The client may render a plan and send action events but may not compute, modify or override a recommendation.
- Profile answers are stored as bands only; no exact age, birth date or green-card date is persisted.
- Readiness and other numeric facts are computed by the engine, not by a model or by the client.
- i18n, RTL, accessibility, font-size scaling and artwork rules are preserved across all recommendation surfaces.
- D-01 deployment shape is a dedicated recommendation Lambda and POST /recommendations route; the engine core is shared in-process with the transcript and aggregateSession Lambdas.
- The engine is on by default. RECOMMENDATION_ENGINE_MODE=off is a kill switch: the plan endpoint returns an empty plan, nothing is persisted and recommendation surfaces are hidden, while neutral server fallbacks keep selection and onboarding working. The retired shadow mode no longer exists, and logs never contain profile values, plan JSON, item text or transcripts.
- Onboarding is one three-step flow (see F-04): the client never branches on engine capability, a failed plan still lets the learner choose a mode with no invented recommendation, and the brand wordmark stays left-to-right in right-to-left locales.
- In on mode the next-step card consumes only the server plan: one primary action and at most one secondary, with i18n keys from the recommendation namespace. Click events carry the persisted snapshot id; when the server did not persist a snapshot, the card renders but emits no events.
- The right panel consumes only validated server-plan facts for the current-item status, the primary recommended-action CTA and the pacing-dependent suggested weekly target; it shows no readiness label, probability, band or projection (D-02). Duplicate coverage/mastered/category-bar progress was removed from the right panel (D1) and now lives in the left-panel Question Bank Mastery (B2). The profile editor reuses LearningGoalStep in a compact panel variant (no intro, no progress counter, all questions immediately editable) and autosaves each change through the existing user-settings path with a short debounce, per-section saving/saved/error-with-retry states and a latest-request-wins guard; there is no global Save button (D2). WelcomeModal keeps the default onboarding variant. When the engine is off the recommended-next-step block is hidden.
- The mock-exam review's mode, reason, suggestions and suggested focus come from the persisted engine plan; the model writes only summary and strengths, the optional recommendedChoice pill highlights without applying focus, and the saved decision records accepted or overridden against that snapshot. When the engine is off the response keeps its shape with neutral review facts and no suggested focus. The completion-summary prompt receives no recommendation input.
- The Daily Brief consumes the existing `daily_first_open` response; it does not request a plan. Its `shown`, `accepted`, and `dismissed` events use `welcome_banner` and the real persisted snapshot id. A cached per-user/per-account-day record preserves the first snapshot and actions across reloads; no event is sent without a snapshot id.
- The Practice/Study focus card pre-selects the validated server focus as a local suggestion with a 'Suggested for you' label; the learner still confirms and the suggestion is never persisted before confirmation. When the engine is off the saved-goal prefill applies.
- The daily report prompt is daily-report-qualitative-v2: Bedrock writes only Overall Session Summary and What Went Well, any model-authored What to Practice Next text is stripped, and the server appends a deterministic section with the suggested mode, focus names, due-item count and English practice when relevant. The Lambda persists a session_end snapshot; when the engine is off none of this is rendered or persisted, and no readiness label, probability, band or projection ever appears.

**Tests:** `src/hooks/__tests__/useConversation.test.tsx`, `src/hooks/__tests__/useDailyBrief.test.tsx`, `src/hooks/__tests__/useCardCoordinator.test.tsx`, `src/hooks/__tests__/useInterviewReport.test.tsx`, `src/components/cards/__tests__/CardHost.test.tsx`, `src/components/cards/__tests__/InterviewReportCard.test.tsx`, `src/components/__tests__/ConversationHistory.test.tsx`, `src/components/__tests__/RightPanel.test.tsx`, `src/components/__tests__/FocusOnboardingCard.test.tsx`, `src/services/__tests__/apiClient.test.ts`, `src/services/__tests__/mockExamService.test.ts`, `src/i18n/__tests__/i18n.test.tsx`, `src/__tests__/App.cardCharacterization.test.tsx`, `amplify/functions/transcript/__tests__/mode-onboarding.test.ts`, `amplify/functions/transcript/__tests__/mock-exam-routing.test.ts`, `amplify/functions/transcript/turn/__tests__/engine-selection.test.ts`, `amplify/functions/shared/recommendation/__tests__/scheduler.test.ts`, `tests/governance/recommendation-consolidation.test.ts`, `eval/recommendation/__tests__/recommendation-eval.test.ts`, `amplify/functions/transcript/turn/__tests__/review-recommendation.test.ts`, `amplify/functions/transcript/turn/__tests__/engine-next-step.test.ts`, `amplify/functions/transcript/turn/__tests__/welcomeBanner.test.ts`, `amplify/functions/transcript/turn/__tests__/turn-interpreter.prompts.test.ts`, `amplify/functions/aggregateSession/__tests__/handler.test.ts`, `amplify/functions/shared/recommendation/io/__tests__/snapshotBuilder.test.ts`, `amplify/functions/shared/recommendation/io/__tests__/persistence.test.ts`, `amplify/functions/shared/recommendation/io/__tests__/render.test.ts`, `amplify/functions/recommendation/__tests__/handler.test.ts`, `src/components/onboarding/__tests__/onboardingIcons.test.tsx`, `src/components/onboarding/__tests__/LearningGoalStep.test.tsx`, `src/utils/__tests__/reasonParams.test.ts`

---

## Adding a feature

1. Add an entry to this file and `docs/features.json`.
2. Add at least one test that fails for the right reason.
3. Add the test paths to the entry.
4. Run `npm run verify:governance`.
5. Run `npm run verify`.

If a feature cannot be tested at the unit level, document the integration or E2E test that protects it. "Hard to test" is not an accepted status.

## F-18 — Installable app shell (PWA)

**Status:** protected  
**Entry points:** `index.html`, `public/manifest.webmanifest`, `public/sw.js`, `public/icons/*`, `src/pwa/registerServiceWorker.ts`, `src/main.tsx`

**Invariants**

- The manifest declares a standalone ImmiGO app with 192, 512 and maskable 512 icons, and index.html links it with the iOS standalone metadata while keeping the existing title, description and security headers.
- The service worker is registered only in production builds, at root scope; development builds never register it, and a registration failure is logged and never thrown.
- Navigations are network-first so a new deploy is picked up immediately, falling back to the cached page or the app shell when offline.
- Only same-origin GET requests for hashed /assets/, /icons/ and the manifest are cached, cache-first; cross-origin and non-GET traffic is left to the browser.
- Authentication, API, realtime and audio paths, and .wasm, .onnx, .mjs and media files, are never intercepted or cached, so model weights and WASM stay fresh and out of the shell quota.
- Activating a new worker deletes only stale immigo-shell-* caches. CACHE_NAME must be bumped whenever the precache list or the caching rules change.

**Tests:** `tests/unit/pwa_installability.test.ts`, `tests/unit/pwa_service_worker.test.ts`, `src/pwa/__tests__/registerServiceWorker.test.ts`

---

## F-19 - Workspace Card System

**Status:** protected
**Entry points:** `src/utils/cards/cardTypes.ts`, `src/utils/cards/cardPolicy.ts`, `src/utils/cards/dailyBriefState.ts`, `src/utils/cards/welcomeBackState.ts`, `src/hooks/useCardCoordinator.ts`, `src/hooks/useDailyBrief.ts`, `src/hooks/useInterviewReport.ts`, `src/components/cards/`, `src/components/CenterPanel.tsx`, `src/components/ConversationHistory.tsx`, `src/App.tsx`, `src/context/AuthContext.tsx`, `src/hooks/useLearningActivity.ts`, `src/services/learningActivityService.ts`

**Invariants**

- Cards are rendered in the shared banner or sheet slot and do not add chat messages, request microphone access, or initiate recommendation-plan generation.
- The coordinator applies deterministic precedence and suppression: a sheet suppresses banners; Resume takes precedence over the Daily Brief; active sessions, onboarding/handoff, focus gates, and unresolved interview lookups withhold the Daily Brief.
- Daily Brief state is keyed by authenticated user and account-local date. Reload re-presents an unacted card; acted, dismissed, or superseded state suppresses it for that day. An idle open app checks for account-local day rollover, and logout clears that account's card state.

- Showing a Session Summary or Welcome back on the account-local day marks the Daily Brief superseded on the device, persists the same status, and keeps the Daily Brief away for the rest of that day (iteration 41 F-08).
- Welcome back has two shapes decided by account-local days since the last non-interrupted ended activity: same-day returns keep today's stats and Open today's report; gap returns (>= 2 account-local days) show the gap subtitle "It's been {{count}} days", the weekly-goal reassurance line when a target exists, and omit today's stats and Open today's report. A gap card is dismissed once per user and account-local day (persisted in localStorage, hidden on reload and back that day) and may appear again on a later account-local day while the learner is still away. Rendering either Welcome back shape still supersedes the Daily Brief for that account-local day (Phase 3 F-19).
- The Daily Brief consumes the single `daily_first_open` plan, fetches its coach note only when eligible to appear, and records recommendation events on `welcome_banner` with the persisted snapshot id.
- A live completed interview never opens the Interview Report sheet automatically; the learner opens it from the Review this exam link on the last AI feedback bubble, which stays openable after reloads and after the activity ends. Older separate marker rows remain a manual reopen path.
- Dismissing the Interview Report saves no decision. Decisions remain immutable; a successful `finish_for_now` save closes the sheet without a second prompt, and a failed continuation preserves the saved choice for retry.
- Resume shows existing unfinished-interview facts only; Start new requires explicit confirmation. A failed lookup offers retry and withholds the Daily Brief.
- Cards render only typed data available to their source services; they do not derive readiness or other unprovided metrics.
- The report sheet uses the card layer above the status island; modal dialogs remain above cards.
- Desktop cards are centered within a 768px maximum width. On mobile, an empty-history banner fills the available chat area, while a banner above messages stays compact; the sheet occupies the space above the composer and owns its scroll.
- All visible copy is localized; controls remain keyboard-accessible and layout supports RTL.
- The Daily Brief shows Where you stand (strong/seen/pool plus due reviews), This week (graded vs target), Focus today (up to two weakest categories with evidence), and a Yesterday's report quick link only when a prior report exists. Coverage is labeled seen, never mastery; no today-only stats are shown at first open.
- Banner precedence is Resume > Interview not started (when resume offers nothing new) > Activity in progress > Session summary > Welcome back > Daily Brief; the Interview Report sheet is outside banner policy.
- Every action button on a card or dialog uses the shared CardActionGrid: rows of 1 to 3 equal-width 44 px buttons, with actions beyond 3 continuing in further equal rows; never a lone third-width button, a text-link action row or content-sized buttons. Header controls (dismiss X, Details) are 44 px targets; ReasonChips, report outcome tiles, the report close button and scorecard toggle are exempt; notices use their own contract.

**Tests:** `src/utils/cards/__tests__/cardPolicy.test.ts`, `src/utils/cards/__tests__/dailyBriefState.test.ts`, `src/utils/cards/__tests__/welcomeBackState.test.ts`, `src/services/__tests__/learningActivityService.test.ts`, `src/hooks/__tests__/useCardCoordinator.test.tsx`, `src/hooks/__tests__/useDailyBrief.test.tsx`, `src/hooks/__tests__/useInterviewReport.test.tsx`, `src/hooks/__tests__/useConversation.test.tsx`, `src/components/cards/__tests__/CardHost.test.tsx`, `src/components/cards/__tests__/CardFrame.test.tsx`, `src/components/cards/__tests__/DailyBriefCard.test.tsx`, `src/components/cards/__tests__/DailyBriefCard.sections.test.tsx`, `src/components/cards/__tests__/WelcomeBackCard.test.tsx`, `src/components/cards/__tests__/InterviewReportCard.test.tsx`, `src/components/__tests__/CenterPanel.test.tsx`, `src/components/__tests__/ConversationHistory.test.tsx`, `src/__tests__/App.cardCharacterization.test.tsx`, `tests/e2e/workspace-cards.spec.ts`, `tests/ui-agent/specs/features/interview/report-decisions.spec.ts`, `tests/ui-agent/specs/features/interview/unfinished-card.spec.ts`, `tests/ui-agent/specs/features/cards/daily-brief-lifecycle.spec.ts`, `tests/ui-agent/specs/features/summary/practice-summary-exit.spec.ts`, `tests/ui-agent/specs/features/cards/card-layout.spec.ts`, `tests/ui-agent/specs/features/center/chat-persistence.spec.ts`
