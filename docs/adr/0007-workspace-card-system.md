# ADR 0007 — Workspace Card System

## Status

Accepted for staged implementation. F-04/F-17/F-19 spec deltas are approved for staged implementation.

## Context

The returning-learner welcome effect in `useConversation` combined onboarding-handoff replay, a coach-note request, unfinished-interview lookup, recommendation-plan loading, and a welcome chat message. That coupled the daily surface to transcript history and made Resume and recommendation actions part of chat content. The UI also needs a shared location for daily and post-interview cards on desktop and mobile.

## Decision

- Add a typed card model, deterministic coordinator, and shared `CardHost` rendered in `CenterPanel` banner and sheet slots.
- Replace the welcome chat message with a Daily Brief banner card and a Resume banner card. Keep onboarding-handoff replay in `useConversation`.
- Request the existing `daily_first_open` recommendation plan once per authenticated user/app load and continue applying it to the existing right-panel state. Do not change `/recommendations` or `/transcript` contracts.
- Fetch the existing coach note only when the Daily Brief is eligible to appear. Resume takes precedence; lookup errors show retry and withhold the Brief.
- Persist Daily Brief day-state under `immigo.cards.daily:{userId}:{accountDate}`. Preserve the first recommendation snapshot and action data across reloads, suppress acted/dismissed/superseded cards for that account-local day, and clear the account's card state on logout.
- Record Daily Brief recommendation events with the existing `welcome_banner` surface and actual snapshot/action identifiers. A missing snapshot produces no event.
- Keep card actions routed through existing application and recommendation handlers. Cards do not add chat messages, initiate recommendation-plan generation, or request microphone access.
- Leave Interview Briefing out of Release 1. The Interview Report card and finish-for-now behavior are staged for PR-C2; F-19 remains `active` in PR-C1 and is promoted in PR-C3.
- Present the Interview Report in the shared sheet slot. A live completion opens it once per exam after assistant audio settles; the persisted marker row remains the manual reopen path after reload. Report decisions stay immutable and use the existing services.
- `finish_for_now` saves the decision and closes the report automatically; there is no inline confirmation or second prompt.

## Owner defaults applied

| Decision | Default |
|---|---|
| D-1 | No Interview Briefing in Release 1. |
| D-2 | `finish_for_now` saves and closes. |
| D-3 | A live completion opens the report once per exam after assistant audio finishes; reload does not auto-open it. |
| D-4 | Daily Brief recommendation events use `welcome_banner`. |
| D-5 | The Daily Brief may appear when earlier messages exist. |
| D-6 | F-19 is `active` in PR-C1 and is promoted to `protected` in PR-C3. |

## Persistence and transition ownership (PR-1 D6)

- `useDailyBrief` owns the persisted Daily Brief record in `dailyBriefState` (localStorage with in-memory fallback). It writes `recommendation-shown:{snapshotId}` only after the `shown` recommendation event resolves.
- The reducer `daily` owns presentation state (`idle` | `presented` | `acted` | `dismissed` | `superseded`) in `cardPolicy.ts`.
- The card coordinator (`useCardCoordinator`) is the only writer of reducer transitions: it dispatches `daily_presented`, `daily_acted`, `banner_dismissed`, `day_changed`, `session_started`, and `user_changed`.
- `useDailyBrief` and the coordinator must not disagree: after present → act → dismiss → day rollover, `state.daily` and `readDailyBriefRecord(...).status` reflect the same status for the current account-local day.

## Unfinished-interview guard (PR-3)

- `startStandardInterview` accepts an `origin` option (`'user'` | `'recommended'` | `'resume'`, default `'user'`).
- A user-chosen new Standard Interview (`origin === 'user'`) is challenged when an unfinished Standard Interview exists: it does not start and signals the Resume card's inline 'start new' confirmation instead.
- Recommended-origin starts (`take_mock_interview`, `practice_english`) are never challenged — the server already considered the unfinished interview. Resume-origin starts are never challenged.
- Every call site of `startStandardInterview` is assigned an origin in the PR description: `applyRecommendedAction` → `'recommended'` for `take_mock_interview`/`practice_english`, `'resume'` for `resume_mock_interview`, `'user'` for `chooseWelcomeAction`/welcome-card callbacks.

The D-2 default was explicitly selected for PR-C2: automatically close after a successful save, with no confirmation prompt. D-3 is applied as stated above.

## Consequences

- Existing history remains unchanged; the Daily Brief and Resume are not conversation messages.
- Existing plan and transcript APIs, database schema, and runtime dependencies remain unchanged.
- Day-state is browser-local and account-scoped; a different device does not share the presentation marker.
- Report presentation and decisions use the shared sheet without changing the card coordinator's API, `/transcript` or `/recommendations` contracts, or database schema.
- Workspace layering uses shared z-index tokens: the floating status island is `z-island` (30) and card sheets are `z-card` (40), so a report sheet stays above the island. Modal dialogs such as microphone consent and application settings remain at z-index 50 or above the card layer by design.

## Alternatives considered

- Keeping the welcome message and adding cards would create competing daily surfaces.
- Fetching the coach note on every app load would spend a Bedrock call on days where Resume wins or the learner starts a session before the Brief is eligible.
- Adding a new backend endpoint or persistence table would expand the API/schema contract without being needed for the staged UI.
