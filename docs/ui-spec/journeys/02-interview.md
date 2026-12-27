---
id: UI-JOURNEY-02
title: Interview
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: fecf317
features: [F-04, F-05, F-06, F-17, F-19]
adrs: [0003, 0007, 0011, 0012]
sources:
  - src/App.tsx
  - src/hooks/useLearningActivity.ts
  - src/hooks/useConversation.ts
  - src/hooks/useInterviewReport.ts
  - src/utils/cards/cardPolicy.ts
scenarios: [INT-01, INT-02, INT-03, INT-04, INT-05, INT-06, INT-07, INT-08, INT-09, INT-10, INT-11, INT-12, INT-13, INT-14, INT-15, INT-16, INT-17, INT-18, INT-19, CRD-06, CRD-07, CRD-08, CRD-09, CRD-28, CRD-31, CRD-32, CRD-39, CRD-40, CRD-43, CTR-11, CTR-12]
snapshots: []
supersedes: null
open_questions:
  - "Idle over 300 s caps the recorded duration (INT-04). Confirm whether the UI shows any cue before the cap; today no UI indicator exists."
  - "`CARD_ORDER` in `cardTypes.ts` lists `interview_not_started` after `daily_brief`, while `resolveCards` checks it before `activity_in_progress`. Documenting the code order; owner to decide which order is canonical."
---

# Interview

**Mode:** `standard` (ADR 0011). One in-progress exam per learner; a user-chosen new interview is challenged when an unfinished one exists (INT-06, INT-17).

| State | Entry condition | Visible UI | Disabled controls | Allowed actions | Next states | Persistence | Error / retry | Analytics event | Scenario |
|---|---|---|---|---|---|---|---|---|---|
| Start | Mode `standard` selected; none unfinished | Focus onboarding card if focus gate pending; else activity `starting` | Composer, Exit | Wait | Active, or idle on failure | `learning_activities` (`mode = standard`) | Start failure returns to idle | none | INT-01, INT-06, INT-07 |
| Active (gate closed) | `activity.state === 'active'`, intro/Ready gate not yet passed | Composer disabled/locked, announced; Exit hidden until ready | Text, mic, send | Wait for Ready | Active (gate open) | — | — | none | CTR-02 |
| Active | Timer visible and counting; ready gate passed | Composer active; Exit button (`ActivityExitButton`) with progress ring; status island `interview` | Input while `starting`/`ending`; English toggle rules as implemented | Answer (text or voice), exit, switch mode | Next question, complete, exit | Every graded answer stamped with `activity_id`; idle > 300 s caps duration | Offline answer keeps text and retries (`RES-01`); 401 keeps text and retries (`RES-04`) | server transcript events | INT-01, INT-02, INT-04 |
| Exit requested | Exit or switch trigger | `ActivityExitDialog` (modal, focus trap, Escape = Keep going); equal 2-column `CardActionGrid` | Confirm/cancel while busy | Confirm, cancel | Active, or `ending` | — | — | none | CTR-11, CRD-42 |
| Pause and switch | Switch confirmed from dialog | `InterviewPausedNotice` (`role="status"`, Resume and Dismiss, auto-hides after 15 s); system line in transcript | — | Resume, dismiss | Active (new mode) or idle | Exam row kept; activity closed as `exited` | — | none | INT-03, INT-09, INT-19 |
| Paused (exit with answers) | Activity closed `exited` with ≥ 1 answer | `EndedComposer` `interviewPaused`; Resume card on return (answered, correct/incorrect, remaining, paused date, version note when it differs) | Composer locked | Resume, Start new (confirm), warm-up, Not now | Active (resume) or `starting` | Exam row and activity kept; login returns to Resume | Failed lookup → Resume error card with Try again, Daily Brief withheld (`INT-18`) | `card_dismissed` on Not now | INT-03, INT-05, INT-18, CRD-06, CRD-31, CRD-39 |
| Exit with zero answers | Standard activity closed `exited` with 0 answers | `EndedComposer` `interviewEnded`; Interview Not Started card (server primary action when present) | Composer locked | Start interview, dismiss, Not now | `starting` or idle | `interview_not_started` payload cleared on move on | — | none | INT-03, CRD-07, CRD-40 |
| Start new challenged | New interview chosen while unfinished exists | Resume card switches to inline confirm (Cancel, Start new) in the footer grid | — | Cancel, confirm | Cancel leaves exam untouched; confirm closes old and starts new | — | — | none | INT-17, INT-19, CRD-39 |
| Completed | All questions answered; completion received | Assistant audio settles; report opens once per exam; `EndedComposer` `interviewCompleted` | Composer locked | Read report, save decision | Report decision flow | Completion written by server | Report load failure shows retry in grid (`CRD-09`) | report events | INT-02, CRD-08, CRD-09 |
| Report open | Sheet slot active (`activeReportExamId`) | `InterviewReportCard` fills the stage; body scrolls; Escape closes; tiles equal height; Save and Back equal 2-column grid; Use this focus as grid action | Controls while saving | Read paged report, Save, Back, Use this focus, Close/Escape | Saved choice replaces buttons; Start next interview; close | Saved decision persists; reload does not auto-open (`INT-14`) | Failed start after saved choice → Try again (`INT-12`); `finish_for_now` saves and closes | `card_action` `{ card_type: 'interview_report', action: 'open' }` | INT-08, INT-10, INT-11, INT-12, INT-13, INT-14, INT-15, CRD-08, CRD-28, CRD-32, CRD-43 |
| Report closed | Escape, Close, or saved `finish_for_now` | Stage closes, focus returns to composer; persisted marker reopens the report | — | Reopen report, start next | Report open or idle | Marker row persists | — | none | INT-15, CRD-32 |

## Rules

- Civics correctness is decided by the server; the client never grades (`F-05`).
- After a completed exam the "not started" card is never shown (App.tsx onActivityEnded).
- A paused attempt from the other bank edition shows the version note; resume continues the attempt's own version (INT-05).
