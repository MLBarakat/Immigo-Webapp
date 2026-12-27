---
id: UI-JOURNEY-03
title: Practice and Study
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: fecf317
features: [F-04, F-05, F-06, F-17, F-19]
adrs: [0003, 0007, 0011, 0013]
sources:
  - src/App.tsx
  - src/hooks/useLearningActivity.ts
  - src/hooks/useConversation.ts
  - src/utils/cards/cardPolicy.ts
scenarios: [PRC-01, PRC-02, PRC-03, PRC-04, PRC-05, PRC-06, CRD-10, CRD-11, CRD-12, CRD-14, CRD-22, CRD-23, CRD-24, CRD-25, CRD-41, CTR-11, CTR-12, INT-10]
snapshots: []
supersedes: null
open_questions:
  - "Fatigue end (`completed` at the frozen set size with remaining budget) has no distinct visual state; it uses the same Session Summary as a natural end. Confirm whether a separate label is required."
  - "A failed `activity_summary` read after an end leaves the card absent; confirm the expected retry surface (today: reload only)."
---

# Practice and Study

**Modes:** `practice`, `study`. A set ends at its frozen size; the server owns size, budget, next options, today progress, come-back and tomorrow lines (D9, ADR 0013).

| State | Entry condition | Visible UI | Disabled controls | Allowed actions | Next states | Persistence | Error / retry | Analytics event | Scenario |
|---|---|---|---|---|---|---|---|---|---|
| Mode selected, focus gate | Practice/Study chosen | `FocusOnboardingCard`; composer locked; all cards withheld | Composer | Submit focus selection | `starting` | Focus saved via settings path | Inline card error | none | PRC-01, PRC-02 |
| Starting | Start request in flight | Composer disabled; Exit hidden | Composer, Exit | Wait | Active or idle | `learning_activities` row (`mode = practice|study`) | Failure returns to idle | none | **no scenario** |
| Active | `activity.state === 'active'` | Ready gate first; then composer active with Exit button and progress ring (`done / setSize`); status island mode label | Composer during Ready | Answer, hint, exit | Next question, natural end, fatigue end, early exit | `learning_activities.last_activity_at` touched ≤ once/min; answers stamped with `activity_id` | Offline/401 preserve text and retry (see `05-interruption-recovery.md`) | server transcript events | PRC-01, PRC-02, PRC-05 |
| Early exit requested | Exit or switch trigger | `ActivityExitDialog` for Practice (`Keep going` / `End practice`); switch case names the new mode; equal 2-column grid | Confirm/cancel while busy | Confirm, cancel | Active, or `ending` | — | End write failure (online) keeps active and shows error | none | PRC-06, CRD-24, CRD-42 |
| Ending | Exit confirmed or last answer processed | New input refused; voice stopped; Exit disabled with busy spinner | Composer, Exit | Wait | Ended | End write (`exited` / `completed`); offline queues the write | Online failure returns to active; offline queues and settles to ended, flushed on `online` | none | CRD-14, CRD-24 |
| Ended (summary loading) | End write succeeded (or queued) | `EndedComposer` `practiceEnded` / `studyEnded`; summary card appears when `activity_summary` returns | Composer locked | Wait | Session Summary | `learning_activities` outcome | Summary read failure → no card (stale-data note in open questions) | none | CRD-22, CRD-25 |
| Session Summary | Server `activity_summary` present | `SessionSummaryCard`: set plan, today progress, come-back line (server count), tomorrow, next options, bonus when budget met, Finish for today on top past soft guidance | Controls while busy | Choose next option, bonus, Finish for today, dismiss | New activity `starting`, report decision flow, or idle | Summary considered shown; dismissed cards never return for that activity this load | Next-action start failure shows retry in the grid | `card_action`, `card_dismissed` | CRD-10, CRD-11, CRD-12, CRD-22, CRD-23, CRD-41, INT-10 |
| Activity in progress (same-day reload or second tab) | Same-day open Practice/Study activity hydrated | `ActivityInProgressBanner` with Continue and End | Controls while busy | Continue, End | Active, or ended → summary | Hydrated from `learning_activities` open row | Continue failure stays on banner | none | CRD-14 |
| Interrupted (left open yesterday) | Open row from an earlier account-local day | Closed as `interrupted` at its last activity time; summary offered once if never shown; resume card not offered for Practice/Study | Composer locked | View summary, next option | Summary or idle | `end(..., 'interrupted', { endedAt: last_activity_at })`; `summary_shown_at` | — | none | CRD-25 |

## Rules

- A late answer after end is rejected; ended composer never shows an active input (ADR 0011).
- Bonus set appears only when the server offers it and the budget is met (CRD-11).
- Past soft guidance: `Finish for today` is first and the bonus stays (CRD-12).
- Welcome back after a finished Practice/Study activity is in `04-daily-return.md`.
