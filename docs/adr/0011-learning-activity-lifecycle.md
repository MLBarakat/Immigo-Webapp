# ADR 0011 — Learning activity lifecycle

- Status: Accepted
- Date: 2026-12-11
- Feature IDs: F-03, F-04, F-06, F-07, F-19

## Context

PR-2 introduces a full activity lifecycle: `idle → starting → active → ending → ended` with shared `CardActionGrid`, Exit dialogs, ended composer lines, Session Summary, Welcome back, Daily Brief with Yesterday strip, Interview paused notice, and report timing via `completeSession` reasons. The lifecycle is owned by `useLearningActivity` + `learningActivityService`; `useConversation` only gates and drops late responses. Server owns all numbers/verdicts; missing evidence reads "Not measured yet".

## Decision

### 2.1 States (client)
- **idle:** no activity today, or previous one ended; input disabled
- **starting:** start request in flight; input disabled; Exit hidden
- **active:** input enabled; Exit visible and enabled
- **ending:** Exit confirmed (or completion received); new input refused; voice stopped; in-flight requests aborted; activity end being saved; Exit disabled
- **ended:** input area replaced by ended line; next-step card shows

### 2.2 Ownership
- **`useLearningActivity`** (new hook) owns: state, activity id, start/end/interrupt calls, same-day banner, next-step card selection signals
- **`learningActivityService`** (new service) handles Supabase reads/writes for `learning_activities` (owner RLS)
- **`useConversation`** receives `activityGate: { isActive: boolean; activityId: string | null }`; refuses `sendTextMessage`, voice start and English-stage actions unless `isActive`; drops any assistant response whose request started before the activity ended; passes `activityId` in transcript requests so server writes `graded_answers.activity_id`
- **`App.tsx`** wires the coordinator to `CenterPanel`, `VoiceHub`, `RightPanel`, `CardHost` and existing start paths

### 2.3 `completeSession` contract change (`reason` optional)
- Old callers default to `activity_ended`; new callers pass `activity_started` on first start of local day, `activity_ended` on every activity end (including Exit of unfinished interview), and `viewed` on on-demand report refresh
- Documented in the API contract; versioned in the reporting ADR so `parseReportFacts` can tolerate the new optional field

### 2.4 Report timing (I-2)
- Delete the 10-answer milestone block and `showProgressCard` from `useConversation`; remove its locale key
- On first activity start of local day: `completeSession(sessionId, { reason: 'activity_started' })`
- On every activity end (all outcomes, all modes, including Exit of unfinished interview): `completeSession(sessionId, { reason: 'activity_ended' })`
- On-demand report refresh while `active`: show "Updating your report…", call `completeSession(..., { reason: 'viewed' })`, regenerate only if newest `graded_answers.created_at` for session > `daily_progress_reports.updated_at`, else return stored report with "Couldn't update — showing the last saved version."
- Facts-only report at first start with no Bedrock call; unfinished interview adds `simulationInProgress: { answered, testVersion }` and markdown "Interview Simulation in progress — {n} answered" (never pass/fail, excluded from `simulations`)

### 2.5 Summary island
- Unchanged labels/visuals/behaviour; wrapper gets `aria-live="polite"` and `aria-atomic="true"` (replaces withdrawn D-4 label change)

### 2.6 RTL & accessibility
- Logical CSS only (`ps-`/`pe-`/`start`/`end`); never `window.innerWidth`
- RTL composer layout; 320 px width screen-reader names for Exit icon
- Red `CircleStop` at inline start, 44×44, names/tooltips "Exit Interview"/"Exit Practice"/"Exit Study", visible only while active, RTL correct

## Consequences

- One new table `learning_activities` with partial unique open-per-user index, owner RLS (select/insert/update, no delete), `graded_answers.activity_id` FK `ON DELETE SET NULL`, updated_at trigger
- Server Lambda `transcript` handler: `activitySummary` branch + `buildActivitySummary` (owner-scoped, counts, firstTry, focus areas, dueCount, duration, recommendation; 400 invalid id, 404 missing)
- Server Lambda `aggregateSession`: accept `reason`; zero graded answers → deterministic facts-only report (no Bedrock); unfinished interview adds `simulationInProgress`; on-demand refresh with `viewed` reason
- `completeSession` reason is optional; old callers default to `activity_ended`
- New shared `CardActionGrid` used by every card, dialog and the report's saved state
- Exit dialogs use `CardActionGrid` (equal-size buttons); focus returns to stop icon on Escape
- Ended input per mode: navy/lock line with mode-specific text
- Cards per §3.12 order: Resume Interview, Interview Report, Activity in progress, Session Summary, Welcome back, Daily Brief
- Welcome back card: new `welcome_back` type, eligibility in `cardPolicy.ts`, payload from weekly stats
- Daily Brief Yesterday strip: extend `DailyBriefPayload` with `yesterday: { kind: 'interview_completed'|'interview_paused'|'practice'|'study'; … } | null`
- Interview paused notice after Pause and switch: navy pill + persistent system line, `role="status"`
- Session Summary card: extend transcript Lambda with `activity_summary` read
- Previously green tests may change only where behavior changed; each change explained in receipt
