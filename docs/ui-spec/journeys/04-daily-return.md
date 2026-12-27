---
id: UI-JOURNEY-04
title: Daily return
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: fecf317
features: [F-06, F-17, F-19]
adrs: [0007, 0008, 0011]
sources:
  - src/utils/cards/cardPolicy.ts
  - src/utils/cards/cardTypes.ts
  - src/hooks/useCardCoordinator.ts
  - src/hooks/useDailyBrief.ts
  - src/App.tsx
scenarios: [CRD-03, CRD-04, CRD-05, CRD-16, CRD-17, CRD-18, CRD-19, CRD-20, CRD-21, CRD-26, CRD-29, CRD-30, CRD-36, CRD-37, CRD-38, CRD-44, CRD-45, INT-16, INT-17, INT-18]
snapshots: []
supersedes: null
open_questions:
  - "`CARD_ORDER` in `src/utils/cards/cardTypes.ts` lists `resume_interview, interview_report, activity_in_progress, session_summary, welcome_back, daily_brief, interview_not_started`. `resolveCards` evaluates the sheet first and then checks `resume_interview, interview_not_started, activity_in_progress, session_summary, welcome_back, daily_brief`. Documenting the code order; owner to decide which order is canonical (a code change is a behaviour change and is gated)."
  - "Daily Brief day-state is browser-local (localStorage, account-scoped). A second device can show the Brief again on the same account-local day. Confirm this remains accepted."
  - "No scenario covers the Daily Brief when the plan request fails before a snapshot exists; confirm the expected surface."
---

# Daily return

**Scope:** Daily Brief, Welcome Back (same-day and gap), Resume precedence, the card precedence order, and account-local midnight rollover.

**Card precedence (code order, `resolveCards` in `src/utils/cards/cardPolicy.ts`):** sheet `interview_report` → `resume_interview` (including lookup error) → `interview_not_started` → `activity_in_progress` → `session_summary` → `welcome_back` → `daily_brief`.

**Withholding conditions:** no user, auth not ready, onboarding not terminal, onboarding handoff pending, session active, focus gate pending, lookup `checking`, or owner mismatch → no banner.

| State | Entry condition | Visible UI | Disabled controls | Allowed actions | Next states | Persistence | Error / retry | Analytics event | Scenario |
|---|---|---|---|---|---|---|---|---|---|
| Daily Brief | Eligible day-state `idle`/`presented`, plan present, engine `on` (or `off` with coach note), no higher card | `DailyBriefCard`: yesterday strip, priorities, metrics, come-back, action grid rows of up to 3 equal 44 px buttons; Details/Back toggle; 44×44 close | Actions while busy | Choose action, open yesterday's report, Details, dismiss, Not now | Action starts mode/activity; dismiss hides for the day | Record `immigo.cards.daily:{userId}:{accountDate}`; one plan request per load; status `presented` on show | Failed plan or degraded payload shows neutral content; server text only (D9) | recommendation `shown` with `welcome_banner` surface; `card_action`; `card_dismissed` | CRD-03, CRD-16, CRD-17, CRD-18, CRD-26, CRD-29, CRD-30, CRD-36, CRD-44, CRD-45 |
| Daily Brief (engine off) | Engine `off` with coach note | Neutral note plus the interview call to action in one equal grid row | as above | Start interview, dismiss | as above | as above | — | as above | CRD-19, CRD-37 |
| Daily Brief suppressed | Plain says so, acted/dismissed/superseded today, session active, or higher card | No Daily Brief | — | — | — | Record status `acted` / `dismissed` / `superseded` | — | none | CRD-04, CRD-16, CRD-17 |
| Acted | Learner chooses an action from the Brief | Brief closes while the action runs | — | — | Mode/activity start | Status `acted`; one accepted event (CRD-18) | Start failure returns to workspace; Brief stays acted for the day | `card_action` once | CRD-18 |
| Welcome Back (same-day) | Activity idle, no resume card, Brief record not acted, not dismissed today, ended non-interrupted activity today not shown | `WelcomeBackCard` same-day: today summary, saved next step, recommendation, due count, come-back; action row plus single-column 44 px list for Choose another | Actions while busy | Primary action, Choose another, dismiss | Mode/activity start, or idle | Welcome-back dismissal stored per user/date; showing it marks Daily Brief `superseded` for the day | Server figures only; missing figure omits the line | `card_action`, `card_dismissed`, recommendation events | CRD-05, CRD-21, CRD-38, CRD-45 |
| Welcome Back (gap ≥ 2 days) | No same-day target; gap ≥ 2 account-local days | `WelcomeBackCard` gap variant with weekly progress, saved next step, due count | as above | as above | as above | as above | as above | as above | CRD-05 |
| Midnight rollover | Idle session; account-local date changes (focus, visibilitychange, 60 s interval) | Previous Brief/state replaced by the new day's eligible card | — | — | Daily Brief for the new day | `day_changed` resets day-state and restores the new day's record | — | none | CRD-20 |
| Resume outranks Brief | Unfinished interview lookup `ready` with exam, or `error` | `ResumeInterviewCard`, or Resume error card with Try again; Brief withheld | Actions while busy | Resume, Start new (confirm), Not now, Try again | Interview journey | Dismissal this load only | Failed lookup alert + Try again (`INT-18`) | `card_dismissed` | INT-16, INT-17, INT-18, CRD-06 |
| Session active | Any activity `active` | No banner; Daily Brief status becomes `superseded` for the day if idle/presented | — | — | Activity ended → summary/welcome back | Record updated to `superseded` where applicable | — | none | CRD-16 |

## Rules

- The Daily Brief never adds a chat message and is requested once per authenticated user/app load (ADR 0007, CRD-16).
- Welcome Back shows once per account-local day and outranks the Daily Brief; once either is actually rendered, the Brief is superseded that day (F-19, ADR 0007).
- Card actions use existing application handlers; cards never generate a new recommendation plan or request the microphone.
