# UI journey specs (Phase 3)

**Status:** all five journeys are **Approved** (owner approval recorded 2026-12-27; plan §7.1, §7.4). They describe the code and tests as they were when written (`commit: fecf317`). Open questions remain open until the owner decides them.

Each journey is a table, not prose: state · entry condition · visible UI (card, composer mode, panel state) · enabled/disabled controls · allowed actions · next states · persistence · error/retry · analytics event · scenario ID.

## The five journeys

| ID | Journey | File |
|---|---|---|
| UI-JOURNEY-01 | Onboarding and first activity | `01-onboarding-first-activity.md` |
| UI-JOURNEY-02 | Interview (start, pause/interrupt, exit, complete, report, resume) | `02-interview.md` |
| UI-JOURNEY-03 | Practice and Study (set start, natural end, fatigue end, early exit, next step) | `03-practice-study.md` |
| UI-JOURNEY-04 | Daily return (Daily Brief, Welcome Back same-day and gap, resume) | `04-daily-return.md` |
| UI-JOURNEY-05 | Interruption and recovery (mic denied, offline, 401/session replaced, STT/TTS failure, tab backgrounded) | `05-interruption-recovery.md` |

## Rules written down (plan §7.2)

1. **UI state derives from domain state.** `useLearningActivity` owns `idle → starting → active → ending → ended`. `useCardCoordinator` owns resolved cards. Panels read context; no component keeps a second copy of the same flag.
2. **Ended activities show no active composer.** `EndedComposer` replaces text, mic, send and stop once an activity is ended or interrupted (ADR 0011 §2.1). `useConversation` refuses sends unless the activity gate is active and drops late responses.
3. **Card precedence.** `resolveCards` in `src/utils/cards/cardPolicy.ts` evaluates: the Interview Report sheet first, then any banner in this order — `resume_interview`, `interview_not_started`, `activity_in_progress`, `session_summary`, `welcome_back`, `daily_brief`. The `CARD_ORDER` constant in `src/utils/cards/cardTypes.ts` lists `interview_not_started` last, which disagrees with the evaluation order; see the open question in `04-daily-return.md`.
4. **Account switch and late responses.** `useCardCoordinator` resets on `user_changed`; `useLearningActivity` clears id-bearing cards when the owner changes; a report or summary response for the previous account is dropped (`AUTH-05`).
5. **Stale-data policy.** Recommendations hold their place with a skeleton (`RES-03`); a failed recommendations call hides only the recommendation and keeps the workspace usable (`RES-02`); a failed unfinished-interview lookup shows the Resume error card and withholds the Daily Brief (`INT-18`); a failed activity summary keeps the workspace usable and omits server numbers rather than inventing them (D9).

## Notes

- Scenario IDs refer to `tests/ui-agent/ui-acceptance.json`.
- Where a state has no scenario, the table cell reads **no scenario** and lists it under open questions.
- Component contracts are in `../specs/`. Geometry is in `../03-layout-and-responsive.md`.
