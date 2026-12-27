---
id: UI-JOURNEY-01
title: Onboarding and first activity
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: fecf317
features: [F-01, F-04, F-08, F-17, F-19]
adrs: [0007, 0011]
sources:
  - src/App.tsx
  - src/components/onboarding/**
  - src/hooks/useLearningActivity.ts
  - src/utils/cards/cardPolicy.ts
  - src/hooks/useCardCoordinator.ts
scenarios: [ONB-01, ONB-02, ONB-03, ONB-04, AUTH-01, AUTH-03, CRD-16, CRD-19, FST-01, PRC-01]
snapshots: []
supersedes: null
open_questions:
  - "The first-activity report is written with `completeSession(sessionId, { reason: 'activity_started' })` on the first start of the local day only when today's report does not exist. Confirm this belongs to this journey spec and not a separate reporting spec."
  - "No scenario covers a failed onboarding save (`onboarding_status` write error). Add a scenario after the owner confirms the expected recovery copy and control."
---

# Onboarding and first activity

**Entry:** the learner signs in or signs up and `user_settings.onboarding_status` is `not_started` or `in_progress`. `onboarding_status` is the single source of truth; localStorage is not consulted.

| State | Entry condition | Visible UI | Disabled controls | Allowed actions | Next states | Persistence | Error / retry | Analytics event | Scenario |
|---|---|---|---|---|---|---|---|---|---|
| Auth (sign-in / sign-up) | No session | `AuthPage`; sign-up adds full name and state fields | Submit while sending | Sign in, sign up, switch mode | Signed in → Welcome | Session cookie (Supabase Auth) | Inline error, stays on form | none in UI spec | AUTH-01, AUTH-02, AUTH-03 |
| Welcome step | `showWelcomeModal` true (`not_started` or `in_progress`) | Welcome modal, step `welcome` | Back on step 1 | Continue, skip | `goal`, or `skipped` | `onboarding_status` via settings write | **no scenario** | none | ONB-01 |
| Goal step | Step `goal` | Goal options, back available | none | Choose goal, back, continue | `mode` | `onboarding_status = in_progress` | **no scenario** | none | ONB-02 |
| Mode step | Step `mode` | Mode options, back available | Submit while saving | Choose mode, back, finish | `completed` | `onboarding_status = completed` and profile fields in `user_settings` | **no scenario** | none | ONB-02, ONB-03 |
| Onboarding in ar-SA | Locale `ar-SA` | RTL onboarding surfaces, readable options | as step | as step | as step | as step | as step | none | ONB-04 |
| Handoff pending | Finished onboarding, mode start in flight | Composer locked with onboarding hand-off message; no card | Composer, cards withheld | wait | Mode ready | `onboarding_status = completed` | **no scenario** | none | ONB-03 |
| Focus onboarding (Practice/Study) | Mode chosen; `FocusOnboardingCard` shown | Card replaces composer; `focusGatePending` withholds all cards | Composer locked until submit | Choose focus areas, continue | Activity `starting` | Focus selection saved by the existing settings path | Inline error on the card | none | ONB-02, ONB-03 |
| Workspace, no activity | Onboarding terminal, no active activity, `activity.state === 'idle'` | `EndedComposer` situation `chooseStart`; Daily Brief if eligible (e.g. engine off → neutral note + interview call to action) | Text, mic, send, stop | Open cards, change mode, open panels | `starting` on a mode | — | Recommendations failure keeps workspace usable (`RES-02`) | `card_action` per card handler | CRD-16, CRD-19, FST-01 |
| Activity starting | Start request in flight | Composer disabled; Exit hidden | Composer; Exit hidden | wait | active, or back to idle on failure | `learning_activities` row | Start failure returns to idle (toast) | none | **no scenario** |
| First activity active | `activity.state === 'active'` | Composer active, Exit visible; first start of local day writes the facts-only report | Input while starting/ending | Answer, exit, switch mode | Active flow (journeys 02, 03) | `learning_activities`; `daily_progress_reports` row for today | — | none | PRC-01 |

## Notes

- The learning mode picker is in the right panel / Controls and is specified in `../specs/panel-primitives.md` and the Phase 4 responsive contract.
- The Daily Brief is withheld while `onboardingHandoffPending` or `focusGatePending` (see `04-daily-return.md`).
