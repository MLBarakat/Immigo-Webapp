# ImmiGO Workspace Card System — Build Plan v2 (final)

**Feature ID:** F-19 (new; registry entry added in PR-C1) · touches F-04, F-17, F-07, F-10, F-09
**Repository:** `MLBarakat/Immigo-Webapp`, branch `dev`
**Verified against:** iteration 34 source (`Immigo-Webapp-dev_-_iteration_34.zip`). Line numbers below are approximate; re-grep before editing.
**Supersedes:** `ImmiGO_Event_Driven_Card_System_Implementation_Plan.md` (v1)
**Audience:** AI coding agents and human reviewers. This file is the build contract for the card system.

---

## 0. How to use this document

1. Read, in order: `AGENTS.md` → `docs/CONSTITUTION.md` → `docs/FEATURES.md` / `docs/features.json` → this file → the code named in §4.
2. Follow the AGENTS.md workflow for every PR: 5-line plan → red test (or characterization test, see PR-C0) → smallest change → `npm run verify` → registry/docs update → change receipt.
3. **Owner decisions in §3 are defaults.** If the owner has not answered, apply the stated default and say so in the PR description. Do not stop for them unless a *Stop and ask* condition from AGENTS.md also applies.
4. **Stop and ask** (per AGENTS.md) before: changing the `/transcript` or `/recommendations` API contract, adding a dependency, adding a migration, weakening or deleting a protected test, or changing a protected behavior not listed in §3.2.
5. **Never** invent numbers, metrics or UI copy claims. Show only fields that exist in the typed API views (§4, §6).

### Product model (the sentence every agent must keep in mind)

| Layer | Question it answers | Owner in code |
|---|---|---|
| Recommendation engine | **What** should the learner do? | `amplify/functions/shared/recommendation` via `POST /recommendations` (unchanged) |
| Card signals + coordinator | **When** does the learner need guidance, and which one thing is shown? | new: `src/utils/cards/*`, `src/hooks/useCardCoordinator.ts` |
| Cards | **How** is guidance presented and the decision captured? | new: `src/components/cards/*` |
| Conversation engine | Runs the interview and learning turns | `useConversation` + `/transcript` (unchanged) |

Cards capture intent and call existing handlers. They never compute recommendations, never write conversation state directly, and never become chat messages.

---

## 1. Review verdict on v1

v1 had the right philosophy (typed cards, server-owned recommendations, no generic CMS/table/bus) but **was not safe to hand to an agent as written**. It was written without tracing three existing behaviors and it contained four incorrect or risky instructions. v2 corrects them.

### 1.1 Verified corrections

| # | v1 said | Ground truth in the code | Consequence in v2 |
|---|---|---|---|
| 1 | Daily Learning Brief is a new surface; shows in the empty-workspace state | A **daily welcome banner already exists** and does the same job. `useConversation.ts` (≈L2757–2978) fetches `fetchWelcomeBanner` (a Bedrock call), calls `postRecommendationPlan({trigger:'daily_first_open'})`, and dispatches an assistant **chat message** with recommendation or resume/new actions, guarded by `localStorage` key `welcome-banner-shown:{userId}:{accountDate}` (cleared in `AuthContext.tsx` ≈L482). Left as is, v1 would produce two competing daily surfaces. | The Daily Brief **replaces** this banner message (§6.1). The banner effect is split: the onboarding-handoff replay stays in the hook; the daily banner moves to the card. |
| 2 | Brief only when there is no conversation; "never overlay on an active interview" | F-04 invariant: *"The AI welcome appears once per account-local date even when prior conversation history is present."* Current code also bails when `history.length > 0` — the two disagree. | PR-C0 characterizes actual behavior; the card slot does **not** depend on an empty transcript. Eligibility is "no active session", not "no history" (§6.1). Spec delta required (§3.2). |
| 3 | Interview Briefing is a mandatory gate; "every new interview passes through briefing" | Standard Interview already opens with a **server-owned deterministic intro** (`ExamIntro`: kinds `first-time`/`returning`/`resume`, facts, rules, ready prompt) and a **Ready gate** (`transcript/handler.ts` ≈L1420–1480; `confirmReady`). Test version and English simulation are already controls in `RightPanel`. New-interview entry points are many: Controls radio, recommendation actions (`take_mock_interview`, `practice_english`), onboarding `startOnboardingMode`, welcome `exam` actions, report decision `new_interview`. | Briefing is **deferred** to optional PR-C4 and gated on owner confirmation that it adds something the intro + Ready gate does not (§3, D-1; §6.4). |
| 4 | "Trigger `mock_exam_complete` plan refresh at the correct boundary" (Phase 3, task 7) | The **server already persists** the `mock_exam_complete` snapshot at completion (`transcript/handler.ts` ≈L1257). The client never triggers it. Separately, `refreshRecommendationPlan` uses trigger `profile_change`, which **always persists a new snapshot** (`shouldPersist` returns true). | Cards must **never** call a plan trigger. Read-only consumption only. Guardrail G-3 (§5.6). |
| 5 | Daily Brief "verify persistence semantics" | Verified: `daily_first_open` persists **once per account-local day**; later calls that day return the plan with `snapshotId: null` (`persistence.ts` `shouldPersist`). `recordRecommendationEvent` early-returns when `snapshotId` is falsy. So after a reload the plan can be rendered but **events cannot be recorded** unless the first response is cached. | Daily day-state is cached in `localStorage` with the first `snapshotId` and the action views (§5.4). Optional backend follow-up B-1. |
| 6 | Report "trigger: interview completion"; replace modal | The report is **not auto-opened today.** On completion `useConversation` (≈L1608–1611) appends a persisted assistant message `[[MOCK_EXAM_REVIEW:{uuid}]]`, rendered by `ConversationHistory` (≈L153–215) as an in-transcript card with an *Open* button. That marker is also how a report is reopened after reload. v1 never mentions it. | Keep the marker message (F-07 persistence compatibility) but render it as a compact "Report ready · Open" row. The Interview Report card is the *sheet* that opens from it (and auto-opens once on live completion — D-3). |
| 7 | Retire `showFinishCard` etc. "after parity" | The finish card overlay exists **only in the mobile render tree** of `App.tsx` (≈L1126–1155). Desktop has none. `FeedbackModal` is rendered **twice** (mobile ≈L1108, desktop ≈L1329). `continueFinishCard` (≈L472) sets `simulationMode` state then calls `manager.startSession`, which reads a ref updated by an effect (stale-mode race), and bypasses the shared `continueWithGoal`/`startModeWithFocus` path and the server action. Its title reuses `cardTitle` ("Your Interview Report is ready"), which is wrong copy for a post-decision prompt. | Do not port `continueFinishCard`. `finish_for_now` becomes "saved and closed" (D-2). One `CardHost` element, rendered once and passed into both layouts (same pattern as `welcomeModal` in iteration 33). |
| 8 | Daily brief progress from `liveProgressService`; show "metrics" | The client-validated plan view exposes `progress` = coverage (seen/mastered/poolSize), categories, pacing, items. It does **not** expose readiness probability. English Clarity / Response Completeness numeric scores are intentionally hidden (F-06). | Progress block uses only `plan.progress` + optional `fetchWeeklyProgressStats`. No readiness number, no clarity/completeness scores (§6.1). |
| 9 | New files under `components/cards/{hooks,services,types,registry}` (≈14 files) | Repo convention: hooks in `src/hooks`, pure helpers in `src/utils`. v1 also scaffolded empty abstractions. | Smaller structure (§5.1). A registry is a 5-line map inside `CardHost`, not a module. |
| 10 | Surfaces: "add a new surface only via backend change" | `welcome_banner` and `exam_review` are **already whitelisted** (`handler.ts`, `persistence.ts`). Only the client type `'next_step_card' \| 'right_panel'` on `recordRecommendationEvent` / `applyRecommendedAction` is narrower. | No backend change in Release 1. Widen the client union (§6.1, D-4). |

### 1.2 What v1 got right and v2 keeps
Typed discriminated union; one dominant CTA; cards are not chat messages; server remains recommendation authority; no cards table / generic event bus / CMS; account-timezone day boundary; lookup failure ≠ "no unfinished interview"; no fabricated metrics; migrate-then-delete cleanup discipline; Resume outranks Daily.

---

## 2. Goals and non-goals

**Goals**
- One coordinated guidance surface instead of four unrelated ones (banner message, report modal, finish overlay, ad-hoc resume text).
- Deterministic priority: at most **one banner card and one sheet card** visible at any time; sheet outranks banner.
- Every card has one purpose, one dominant action, a defined empty/loading/error/degraded state, and routes through an existing domain handler.
- Parity between desktop and mobile; keyboard, screen-reader, RTL (Arabic), reduced-motion and large-font support.
- Net code reduction: the work retires `FeedbackModal`, the finish overlay, the banner-as-message path and duplicated App state.

**Non-goals (Release 1)**
No generic cards table, CMS, global event bus, new state library, new dependency, DB migration, change to `/transcript` or `/recommendations` contracts, new recommendation logic, client-side readiness math, push notifications, or milestone/streak cards.

---

## 3. Decisions

### 3.1 Architecture decisions (made; do not reopen without an ADR)

| ID | Decision | Rationale |
|---|---|---|
| A-1 | **Release 1 ships three cards:** Daily Brief, Resume Interview, Interview Report. | They replace existing surfaces. Briefing has no existing surface to replace and overlaps the intro bubble. |
| A-2 | **"Event-driven" = typed in-process signals reduced into coordinator state.** `cardReducer(state, signal)` + pure `resolveCards(context)`. No bus, no pub/sub, no new library. | Matches the product framing without infrastructure. Fully unit-testable. |
| A-3 | **Two slots.** `banner`: pinned above the transcript inside `CenterPanel`, non-blocking (Daily Brief, Resume). `sheet`: in-pane panel covering the `CenterPanel` body below its header (Interview Report). Neither is `aria-modal`. | The report is long and needs its own scroll; the banner must not stop the learner from typing or starting a session. |
| A-4 | **No new persistence.** Authoritative state stays in `mock_exams`, `learner_progress_snapshots`, `user_settings`. UI-only state is in memory; the only browser storage is a small per-user/per-day record for the Daily Brief (§5.4). | A cards table is justified only by a proven cross-device requirement. |
| A-5 | **One `CardHost` element** is created in `AppContent` and passed to both layouts as props to `CenterPanel`. | Removes the mobile/desktop duplication that caused the finish-card parity gap. |
| A-6 | **Rollback = revert the PR.** No runtime flag, no dual code path. | A dual path would keep the dead code this work is meant to remove. |
| A-7 | **Hooks in `src/hooks`, pure policy in `src/utils/cards`, presentation in `src/components/cards`.** | Repo convention. |

### 3.2 Owner decisions (defaults apply if unanswered)

| ID | Question | Default | Protected behavior touched |
|---|---|---|---|
| D-1 | Ship Interview Briefing? | **No** in R1. Build PR-C4 only if the owner names content the intro bubble + Ready gate + Controls do not already cover. | none |
| D-2 | After `finish_for_now`: keep the mobile-only "start recommended path" prompt, or save-and-close? | **Automatically save and close the report**; no inline confirmation or second prompt. The learner can start the recommended path from the Daily Brief or Controls. | F-04 / F-17 report decision UX (spec delta) |
| D-3 | Auto-open the report when a live interview completes? | **Yes**, once per exam, only after assistant audio has finished (`appStatus` leaves `speaking`/`processing`). Reload never auto-opens; the marker row always can. | F-04 (spec delta) |
| D-4 | Daily Brief event surface: keep `next_step_card` (continuity with current analytics) or `welcome_banner` (semantic, already whitelisted)? | **`welcome_banner`.** `[UNKNOWN → needs: any dashboard/SQL grouping recommendation_events by surface]` — owner check; trivial to flip. | F-17 |
| D-5 | Should the Brief appear when earlier messages exist in the transcript? | **Yes** (follow the F-04 invariant); suppressed only by an active session, onboarding, handoff replay, or a sheet. | F-04 (spec delta) |
| D-6 | F-19 status | `active` after PR-C1; promote to `protected` in PR-C3 once E2E is green. | governance |

**Spec deltas this plan requires (to be written in the same PRs, then approved):**
- F-04 invariants: (a) "AI welcome appears once per account-local date…" → rewrite as the Daily Brief card (same cadence, now a card, not a chat message, never spoken); (b) "Returning to an unfinished Standard Interview explicitly offers resume or start new" → satisfied by the Resume card and the existing Controls dialog; (c) add: report presentation and `finish_for_now` outcome (D-2).
- F-17 invariants/entry points: replace `src/components/FeedbackModal.tsx` entry with `src/components/cards/InterviewReportCard.tsx`; add: "cards never trigger plan generation; events use the first persisted snapshot of the day."
- F-19 (new): see §10.

---

## 4. Ground-truth map (verified in iteration 34)

Use this table instead of re-discovering. Re-grep before editing; do not trust line numbers.

| Concern | Where | Notes |
|---|---|---|
| App orchestration | `src/App.tsx` | `useConversation(...)` ≈L119; exam-review state ≈L134–144 (`activeExamReviewId`, `examReviewCache`, `examReviewDecisionCache`, `examReviewProceededCache`, loading/error/saving, `showFinishCard`, `finishCardExamId`); `openExamReview` ≈L250; `startStandardInterview` ≈L294; `continueWithGoal` ≈L308; `saveExamReviewDecision` ≈L337; `continueWithReviewDecision` ≈L404; `continueFinishCard` ≈L472; mobile tree `!isDesktop` ≈L922–1160; desktop tree after |
| Welcome modal / onboarding | `src/components/WelcomeModal.tsx`, `App.tsx` ≈L514–800 | `showWelcomeModal`, `welcomeBannerSuppressed`, handoff via `manager.beginOnboardingHandoff` |
| Daily banner effect | `src/hooks/useConversation.ts` ≈L2757–2978 | contains **three** responsibilities: (1) onboarding-handoff replay (stays), (2) AI banner fetch + resume text + actions (moves to card), (3) the `daily_first_open` plan fetch feeding `applyRecommendationResponse` for RightPanel (stays, once per load) |
| Recommendation plumbing | `useConversation.ts` ≈L2707–2750 (`recordRecommendationEvent`, `applyRecommendationResponse`, `refreshRecommendationPlan`), ≈L3455–3510 (`applyRecommendedAction`, `dismissRecommendedAction`) | `applyRecommendedAction(action, messageId?, surface)` is the one place a plan action becomes behavior |
| Plan → UI mapping | `src/utils/recommendationActions.ts` | `buildRecommendedActions`, `toRecommendationMessageAction`, `recommendationTitleKey/CtaKey`, `uiIntentForRecommendedAction`, `buildRecommendationPanel` |
| Plan wire types | `src/services/apiClient.ts` ≈L97–200 | `RecommendationPlanView`, `RecommendationProgressView`, `RecommendationActionView` (with `reasons[{code,params}]`), `RecommendationPlanResponse {plan, snapshotId, engineMode}` |
| Server | `amplify/functions/recommendation/handler.ts`, `shared/recommendation/io/persistence.ts` | triggers: onboarding, daily_first_open, session_end, mock_exam_complete, profile_change, backfill_replay; surfaces whitelisted: onboarding, next_step_card, right_panel, exam_review, mode_gate, welcome_banner; events: shown, accepted, dismissed, overridden, completed |
| Unfinished-interview lookup | `useConversation.ts` ≈L193–278 | `hasUnfinishedStandardInterview`, `isCheckingStandardInterview`, `standardInterviewLookupFailed`, `refreshStandardInterviewLookup`; `MockExamService.getLatestInProgress` only returns rows with real progress |
| Resume data | `src/services/mockExamService.ts` `InProgressMockExam` | `id, test_version, current_index, question_ids, correct_count, incorrect_count, include_english_simulation, english_stage` |
| Start/resume | `useConversation.ts` ≈L2551 `startStandardInterview(action)`, App wrapper ≈L294 | the **only** start implementation |
| Report data/decisions | `MockExamService.getReviewDecision`, `recordReviewDecision` (RPC `record_mock_exam_review_decision`), `hasUserProceededAfterExam`, `recordRecommendationEventForDecision` (surface `exam_review`); `apiClient.getMockExamFeedback(examId, lang)` | types: `MockExamReview {report, feedback, scorecard, questionOutcomes, suggestedFocus}` |
| Report UI today | `src/components/FeedbackModal.tsx` (624 lines) + `__tests__/FeedbackModal.test.tsx` | focus trap, choices list, focus-area combobox, expandable question outcomes |
| Report marker | `useConversation.ts` ≈L1608 (`[[MOCK_EXAM_REVIEW:id]]`), `ConversationHistory.tsx` ≈L153–215 (`data-testid="mock-exam-review-card"`) | persisted assistant message |
| Center panel | `src/components/CenterPanel.tsx` | renders `ConversationHistory` when messages or interim transcript, else empty state; `FocusOnboardingCard` replaces the composer while a Practice/Study focus gate is pending |
| Right panel | `src/components/RightPanel.tsx` | Standard radio + unfinished-interview dialog ≈L254–265, L664–700; recommendation panel |
| Ephemeral progress card | `ConversationHistory.tsx` `ProgressActivityCard`; produced `useConversation.ts` ≈L1368 (`presentation:'progress'`) | silent, never persisted — **retain, out of scope** |
| Day boundary | `ChatPersistenceService.getSessionDate(timeZone)`; `localSessionDateRef` in the hook; `userSettings.account_timezone \|\| 'UTC'` | the only day key to use |
| Analytics | `import { analytics } from '../analytics'` (used in `useConversation`) | metadata only |
| i18n | `src/i18n/locales/{en-US,es-ES,fr-FR,ar-SA}/conversation.json` (`workspace.*`, `recommendation.{banner,itemStatus,reason,action}`) | existing reason-code and action keys must be reused |
| Governance | `docs/features.json`, `docs/FEATURES.md`, `scripts/check-feature-coverage.mjs`, `docs/TESTING.md`, `docs/adr/` | |

---

## 5. Architecture

### 5.1 File plan (create / modify / delete)

```text
CREATE
  src/utils/cards/cardTypes.ts            // CardType, CardSlot, CardSignal, CardState, ResolvedCard, payload types
  src/utils/cards/cardPolicy.ts           // pure: cardReducer, resolveCards, eligibility predicates
  src/utils/cards/dailyBriefState.ts      // pure + storage: per-user/day record (read/write/clear, try/catch)
  src/hooks/useCardCoordinator.ts         // useReducer(cardReducer) + signal emitters wired to App state
  src/hooks/useDailyBrief.ts              // coach-note fetch, cached plan, events, actions
  src/hooks/useInterviewReport.ts         // moved from App: caches, load, save decision, continue
  src/components/cards/CardHost.tsx       // slot rendering + type→component map (static, typed)
  src/components/cards/CardFrame.tsx      // shared frame: eyebrow, title, status, body, actions, footer
  src/components/cards/DailyBriefCard.tsx
  src/components/cards/ResumeInterviewCard.tsx
  src/components/cards/InterviewReportCard.tsx
  src/components/cards/report/            // sections extracted from FeedbackModal:
                                          //   ReportSummary, ReportScorecard, ReportOutcomes,
                                          //   ReportStrengths, ReportDecision
  (+ __tests__ for each; see §9)

MODIFY
  src/App.tsx                             // remove exam-review state/handlers, finish card, both FeedbackModal renders;
                                          // create one cardHost element; wire signals
  src/components/CenterPanel.tsx          // props: bannerCard?: ReactNode, sheetCard?: ReactNode; render both slots
  src/components/ConversationHistory.tsx  // marker row restyle only (same data-testid, same persisted content)
  src/hooks/useConversation.ts            // split banner effect (§6.1.4); expose dailyPlanResponse; widen surface union;
                                          // expose isOnboardingHandoffPending
  src/i18n/locales/*/conversation.json    // add workspace.cards.*; retire keys (§8)
  docs/features.json, docs/FEATURES.md, docs/ARCHITECTURE.md, docs/TESTING.md
  docs/adr/0007-workspace-cards.md        // new ADR

DELETE (in PR-C2/C3, after parity tests pass)
  src/components/FeedbackModal.tsx
  src/components/__tests__/FeedbackModal.test.tsx   // content MIGRATED into InterviewReportCard tests, not dropped
```

Do not create a file until the PR that needs it.

### 5.2 Types (authoritative shape; refine names, keep the structure)

```ts
// src/utils/cards/cardTypes.ts
export type CardType = 'daily_brief' | 'resume_interview' | 'interview_report';
// 'interview_briefing' is added only if PR-C4 is approved (D-1).
export type CardSlot = 'banner' | 'sheet';

export const CARD_SLOT: Record<CardType, CardSlot> = {
  daily_brief: 'banner',
  resume_interview: 'banner',
  interview_report: 'sheet',
};

/** Facts the coordinator may read. Built from existing hook/App state; never fetched here. */
export interface CardContext {
  userId: string | null;
  accountDate: string;                       // ChatPersistenceService.getSessionDate(account tz)
  authReady: boolean;
  onboardingTerminal: boolean;               // status in {completed, skipped} and modal not rendered
  onboardingHandoffPending: boolean;         // hook: handoff marker for today exists and is unconsumed
  isSessionActive: boolean;
  isAssistantBusy: boolean;                  // appStatus in {speaking, processing}
  focusGatePending: boolean;                 // manager.focusOnboarding !== null
  lookup: 'checking' | 'ready' | 'error';    // unfinished-interview lookup
  unfinished: ResumePayload | null;
  engineMode: 'on' | 'off' | 'unknown';
  dailyPlan: DailyPlanSnapshot | null;       // from the single daily_first_open response (or cached record)
}

export type CardSignal =
  | { kind: 'user_changed'; userId: string | null }
  | { kind: 'day_changed'; accountDate: string }
  | { kind: 'exam_completed'; examId: string }
  | { kind: 'report_requested'; examId: string }       // marker row clicked
  | { kind: 'report_closed'; examId: string }
  | { kind: 'banner_dismissed'; card: 'daily_brief' | 'resume_interview' }
  | { kind: 'daily_acted' }                            // primary/secondary action applied
  | { kind: 'session_started' };                       // any session start path

export interface CardState {
  ownerUserId: string | null;
  accountDate: string;
  daily: 'idle' | 'presented' | 'acted' | 'dismissed' | 'superseded';
  resumeDismissedThisLoad: boolean;
  pendingAutoReportExamId: string | null;    // armed by exam_completed, fires when !isAssistantBusy
  activeReportExamId: string | null;
  autoOpenedExamIds: readonly string[];      // once per exam per page load
}

export type ResolvedCard =
  | { type: 'daily_brief'; id: string; payload: DailyBriefPayload }
  | { type: 'resume_interview'; id: string; payload: ResumePayload | ResumeErrorPayload }
  | { type: 'interview_report'; id: string; payload: { examId: string } };

export interface ResolvedCards { sheet: ResolvedCard | null; banner: ResolvedCard | null; }
```

Payloads reference existing types (`InProgressMockExam`, `RecommendationActionView`, `RecommendationProgressView`, `MockExamReview`); do **not** redefine API shapes.

Stable logical ids: daily `daily_brief:{userId}:{accountDate}`; resume `resume:{examId}`; report `report:{examId}`.

### 5.3 Coordinator policy (pure, deterministic)

`resolveCards(state, context): ResolvedCards`

1. **Sheet** — `interview_report` iff `state.activeReportExamId !== null` and `userId` matches owner.
2. **Banner** — null if any of: sheet active, `!authReady`, `!onboardingTerminal`, `onboardingHandoffPending`, `isSessionActive`, `focusGatePending`, `lookup === 'checking'` (render nothing while checking; no flicker, no "no interview" assumption).
3. Otherwise, in order:
   a. `resume_interview` when `lookup === 'ready' && unfinished && !resumeDismissedThisLoad`.
   b. `resume_interview` (error variant, Retry) when `lookup === 'error' && !resumeDismissedThisLoad`. **A failed lookup is never treated as "no unfinished interview"**, and the Brief is *not* shown in its place (matches current banner behavior that withholds the CTA on lookup failure).
   c. `daily_brief` when `state.daily ∈ {idle, presented}` and day-state not acted/dismissed/superseded (§5.4) and (`dailyPlan` present or `engineMode` is `off`/degraded → see §6.1.3).
4. Else `null`.

Reducer rules (all unit-tested):
- `user_changed` or owner mismatch → reset to initial state.
- `day_changed` (account-local date differs) → `daily: 'idle'`, clear resume dismissal; ignored while `isSessionActive` (applied on the next idle check).
- `exam_completed(examId)` → arm `pendingAutoReportExamId` unless `examId ∈ autoOpenedExamIds`.
- Auto-open: coordinator hook effect — when `pendingAutoReportExamId` and `!isAssistantBusy` → `activeReportExamId = id`, push to `autoOpenedExamIds`, clear pending.
- `report_requested` → `activeReportExamId = examId` (always allowed).
- `report_closed` → `activeReportExamId = null` (does not clear `autoOpenedExamIds`).
- `daily_acted` → `daily: 'acted'`; `banner_dismissed(daily_brief)` → `'dismissed'`; `session_started` while `daily === 'presented'` → `'superseded'` (started some other way; do not re-present today).
- `banner_dismissed(resume_interview)` → `resumeDismissedThisLoad = true` (nothing is deleted; Controls still offers resume).

`useCardCoordinator` builds `CardContext` from existing state, runs the reducer, emits `day_changed` on `visibilitychange`/`focus` when `getSessionDate(tz)` differs from `state.accountDate`, and emits `exam_completed` when `manager.postExamId` becomes non-null and differs from the previous value (not on initial hydration; `postExamId` is only set on live completion).

### 5.4 Daily Brief day-state record

Key: `immigo.cards.daily:{userId}:{accountDate}` (distinct from the legacy `welcome-banner-shown:*` key; PR-C1 deletes the legacy writes and the `AuthContext` cleanup lines **and** adds cleanup of the new key on logout).

```ts
interface DailyBriefRecord {
  v: 1;
  status: 'presented' | 'acted' | 'dismissed' | 'superseded';
  snapshotId: string | null;      // first non-null snapshotId seen today
  actions: RecommendationActionView[]; // primary (+ at most one secondary) from that response
  coverage?: RecommendationProgressView['coverage'];
  coachNote?: string;             // text from fetchWelcomeBanner, if fetched
}
```

Rules:
- Every read/write is wrapped in `try/catch`; storage failure degrades to in-memory only (no throw).
- Reload the same day: if `status === 'presented'`, re-present from the record (using the cached `snapshotId` for events); if `acted|dismissed|superseded`, do not present. Never re-fetch the coach note when one is cached.
- A response with `snapshotId === null` never overwrites a record that already has one.
- Multi-tab/second device: the plan still renders from the fresh response; with no snapshot id, events are skipped and a `logger.info` (no PII) is emitted. This is the accepted R1 degradation. Optional backend follow-up B-1 (§12) removes it.
- Size: store action views and `coverage` only — **not** the full plan (the plan carries a per-question items map).

### 5.5 Data flow

```text
auth/onboarding/lookup state ─┐
useConversation (isSessionActive, appStatus, postExamId, focusOnboarding,   │  CardContext
                 standardInterviewLookup, dailyPlanResponse, handoff flag) ─┤──────────┐
account tz → accountDate ────────────────────────────────────────────────────┘          ▼
                                                                  useCardCoordinator
 signals ──► cardReducer ──► CardState ──► resolveCards(state, ctx) ──► {banner, sheet}
 (exam_completed, report_requested, daily_acted, …)                           │
                                                                              ▼
                                  AppContent builds ONE <CardHost cards=… handlers=…/>
                                                                              │ passed as props
                                                                              ▼
                                  CenterPanel: bannerCard above ConversationHistory,
                                               sheetCard over the panel body
 Card UI ──user intent──► handlers owned by App/hooks:
   startStandardInterview('resume'|'new')   manager.applyRecommendedAction(action, undefined, 'welcome_banner')
   useInterviewReport.saveDecision / continue    manager.refreshStandardInterviewLookup()
```

### 5.6 Guardrails (enforced by tests and review)

- **G-1** A card component imports no Supabase client, no `apiClient`, no `MockExamService`; it receives data and callbacks.
- **G-2** Only `useDailyBrief` and `useInterviewReport` perform I/O for cards; both use existing services.
- **G-3** No card code calls `postRecommendationPlan`, `refreshRecommendationPlan`, or any plan trigger. (`profile_change` always writes a snapshot.) Add a lint-style unit test that greps `src/components/cards` and `src/utils/cards` for those identifiers.
- **G-4** A card never dispatches `ADD_ASSISTANT_MESSAGE` or any conversation action. Test: rendering/acting on a card leaves `conversationHistory` unchanged.
- **G-5** Rendering a card never requests microphone access. Test with a `getUserMedia` spy.
- **G-6** Server strings are data: only i18n keys in the `recommendation.action.` / `recommendation.reason.` namespaces are looked up (reuse `safeKey` behavior); the coach note is rendered as plain text, never HTML.
- **G-7** Logs and analytics contain card type, slot, action type and opaque ids only — never the coach note, report narrative, answers or profile values.
- **G-8** All day keys come from `ChatPersistenceService.getSessionDate(account_timezone || 'UTC')`; never `getUtcDayBounds()` or `toISOString().slice(0,10)`.

---

## 6. Card specifications

### 6.1 Daily Brief (`daily_brief`, slot `banner`)

**Purpose.** Orient the returning learner and make the single next useful activity obvious.

**6.1.1 Eligibility** — all of: authenticated; onboarding terminal; no onboarding-handoff replay pending for today; no active session; no sheet; no focus gate; unfinished-interview lookup settled **and** empty (else Resume applies); day-state not acted/dismissed/superseded; `engineMode` known.

**6.1.2 Data sources**
- Plan: the **single** `daily_first_open` response already requested once per app open by the hook (do not request again). Expose it from `useConversation` as `dailyPlanResponse` (state set next to `applyRecommendationResponse`).
- Actions: `buildRecommendedActions(response, t)` → primary + at most one secondary. Server order is authoritative.
- "Why this" lines: map `action.reasons[].code` through existing `recommendation.reason.*` keys, params passed through. Show at most the first two reasons. Unknown code → omit the line (never show the raw code).
- Progress: `plan.progress.coverage` (seen / mastered / poolSize) and, when `userSettings.weekly_graded_answer_target` is set, `fetchWeeklyProgressStats` (existing; wrapped in try/catch; failure hides the line). Missing data is **unavailable, not zero**.
- Coach note: `apiClient.fetchWelcomeBanner({localDate})` — **only when the card is about to be presented** and no cached note exists (saves a Bedrock call on days when Resume wins or the learner starts immediately). Failure is non-fatal; the card renders without a note.

**6.1.3 States**
| State | Behavior |
|---|---|
| Plan pending | Do not render (no skeleton for the banner; avoid layout shift). Plan failure or timeout: render nothing. |
| `engineMode === 'off'` | Render a **neutral** card only if a coach note exists: note + a single generic "Start a Standard Interview" action using the same handler the current banner fallback uses. No recommendation copy, no reasons, no `shown` event. |
| `plan.degraded === true` | Render normally; add a quiet "based on limited data" line (reuse the existing `recommendation.banner` degraded key if present, else add one). |
| Normal | Eyebrow (date), title (primary action title key), reasons (≤2), progress, primary button, optional secondary, quiet "Not now". |
| Applying | Both buttons disabled, `aria-busy`, spinner on the pressed button. Double-click cannot double-start (guard with a ref). |
| Apply failed | Inline `role="alert"` message; card stays; buttons re-enabled; no `accepted` rollback (it was already recorded on click, as today). |

**6.1.4 Hook split (the risky refactor — characterize first, PR-C0).** In `useConversation`:
1. Keep, unchanged: onboarding-handoff replay branch (message + `clearOnboardingHandoff`), the user-change reset, and the once-per-load `daily_first_open` plan fetch with `applyRecommendationResponse`.
2. Remove: the banner fetch, resume-text composition (`workspace.welcome.resumeCivics/resumeEnglish`), the `ADD_ASSISTANT_MESSAGE` of the banner, the `recommendation-shown:*` write, and the legacy `welcome-banner-shown:*` key writes.
3. Add: `dailyPlanResponse` state, `isOnboardingHandoffPending` (ref-derived boolean state), and widen the `surface` parameter type of `recordRecommendationEvent`/`applyRecommendedAction` to include `'welcome_banner'` and `'exam_review'`.
4. `shown` is recorded by `useDailyBrief` when the card actually becomes visible, deduped by the existing `recommendation-shown:{snapshotId}` key (memory + localStorage) — move that helper into `useDailyBrief`, keep the key format so users mid-day are not double-counted.

**6.1.5 Actions**
- Primary / secondary → `manager.applyRecommendedAction(action, undefined, 'welcome_banner')` (records `accepted`, routes to `startModeWithFocus`, `startStandardInterview`, or a UI intent). On `true` → signal `daily_acted`.
- "Not now" → record `dismissed` for the **primary** action (if it has a snapshot) → signal `banner_dismissed`. Do not call `dismissRecommendedAction` (it dispatches `RESOLVE_MESSAGE_ACTIONS`, a message concern).
- UI-intent actions (`set_location_state`, `confirm_test_version`, …) open existing settings UI; the card then collapses (treated as acted).
- A secondary action must be the server's `secondary[0]`; never invent one.

**6.1.6 Events.** `shown` (surface `welcome_banner`) once per snapshot when first visible; `accepted` per action click; `dismissed` on "Not now". All use the real `snapshotId`/`actionId` or are skipped (never fabricated).

**6.1.7 Acceptance**
- Exactly one Brief per user per account-local day, including across reloads and StrictMode double-mount.
- Reload before acting re-presents it; after acting/dismissing it does not.
- No `welcome-banner` chat message is created anywhere.
- Engine off: no recommendation copy. Degraded: marked. Plan failure: no card, app fully usable.
- Resume outranks Brief; Brief's coach-note fetch does not happen on those days.
- A learner who starts a session some other way does not see the Brief appear afterwards that day.
- Day rollover while the app is open and idle presents the next day's Brief (via `day_changed`), but never interrupts an active session.

### 6.2 Resume Interview (`resume_interview`, slot `banner`)

**Purpose.** Restore continuity; prevent accidental loss of an unfinished Standard Interview.

**Data (confirmed only).** From `InProgressMockExam`: `test_version`; answered = `current_index`; remaining = `max(0, question_ids.length − current_index)`; `correct_count`/`incorrect_count`; `english_stage` (`reading`/`writing` show the English-stage wording). Reuse the existing `workspace.welcome.resumeCivics` / `resumeEnglish` copy semantics. Show no timestamps unless the lookup returns them (it does not today).

**Variants**
1. Ready: summary + **Resume** (primary) + **Start new** (secondary) + "Not now".
2. Lookup error: "We couldn't check for an unfinished interview" + **Try again** (`manager.refreshStandardInterviewLookup()`); no Start-new, no Brief.
3. (Lookup checking → nothing rendered.)

**Actions**
- Resume → `startStandardInterview('resume')` (App wrapper). Bypasses any briefing. On `true` the session becomes active and the card disappears via policy; on `false` show the inline error and stay.
- Start new → **inline confirm step inside the same card** ("This ends the unfinished interview without a report. Start new / Cancel"), then `startStandardInterview('new')`. Never one-click replace. The copy must match the existing F-04 invariant (starting new closes prior unfinished interviews without a report).
- Not now → `banner_dismissed` (this page load only; the session is untouched; Controls → Standard still shows the existing dialog).

**RightPanel.** Keep its dialog and handlers (different intent: the learner chose Standard in Controls). Both paths call the same two App callbacks; add a shared presentational `UnfinishedInterviewChoice` only if duplication is observed during PR-C1 (P3, not required).

**Events.** No recommendation events (this is not a recommendation). Analytics: `card_shown`/`card_action`/`card_dismissed` (§7).

**Acceptance.** Positive lookup → Resume card (and no chat message with resume text); error → retry variant; Resume calls `startStandardInterview('resume')` exactly once; Start new needs explicit confirmation; dismiss deletes nothing; Resume wins over Brief; lookup pending never flashes either card.

### 6.3 Interview Report (`interview_report`, slot `sheet`)

**Purpose.** One place for completion, report, question review and the next-step decision. Replaces `FeedbackModal`, the second-modal sequence, and the finish overlay.

**6.3.1 Triggers**
- Live completion → `exam_completed(examId)` → auto-open once per exam after assistant audio settles (D-3).
- Marker row (`[[MOCK_EXAM_REVIEW:{id}]]`) click → `report_requested(examId)`; also the only path after reload.
- Close → `report_closed`. Closing never records a decision.

**6.3.2 Data and behavior moved verbatim into `useInterviewReport(examId)`** (characterization-tested in PR-C0; behavior must not change):
- Caches: review, decision, "proceeded" flag, per `examId`.
- Load: skip the network when review is cached **and** decision is known **and** (a decision exists or proceeded is true); otherwise `Promise.all([getMockExamFeedback(examId, lang) | cached, getReviewDecision | cached, hasUserProceededAfterExam | false-if-decided])`.
- `showNextStep` = no decision saved ⇒ show choices unless the learner already continued in chat (`proceeded`); if a decision exists, show it.
- Save: `MockExamService.recordReviewDecision(userId, examId, choice, note)`; on `wasCreated` call `recordRecommendationEventForDecision(userId, choice, review.feedback.recommendedChoice)` (surface `exam_review`) **once**; if an existing decision differs from the request show `alreadyDecided`; Practice/Study notes also `updateUserSettings({learning_goal: note})` with the existing `goalRefreshFailed` handling. Saved decisions are immutable and authoritative; a failed continuation never erases a saved choice and is retryable.
- Continue: Practice/Study → `continueWithGoal(note, mode)`; `new_interview` → `startStandardInterview('new')`; `finish_for_now`/`review_answers` → no session start.
- The hook takes `{ userId, language, apiClient, onContinueWithGoal, onStartNewInterview, onGoalRefresh }` so App-level handlers stay in App.

**6.3.3 Sections (all from `MockExamReview`; nothing else)**
1. Header: "Interview Report", test version, practice-simulation label.
2. Summary: `feedback.summary` (existing field; fall back to `report` per current modal behavior — read `FeedbackModal` before extracting).
3. Civics scorecard from `scorecard.civics` (correct, incorrect, total, accuracy, `passAt`, `thresholdReached`).
4. English: only when `scorecard.english.included`; reading/writing shown as passed / needs review / not recorded (existing wording).
5. Strengths and suggestions (`feedback.strengths`, `suggestions`).
6. Question-by-question (collapsed by default; `questionOutcomes`, accepted answers when present). Long lists must stay responsive — no per-row heavy components.
7. Next step: `feedback.recommendedChoice` highlighted when present (engine-owned), choices Practice / Study / New interview / Finish for now, focus selection via the existing `FocusAreaCombobox` for Practice/Study, saved-decision state, error/retry.
8. Footer: the existing "practice measurements, not an official USCIS result" disclaimer. **Never** display English Clarity / Response Completeness numeric scores (F-06).

**6.3.4 States.** Loading (skeleton + live region), load error with Retry (message says the report is still in the chat), saved decision (read-only with "Continue" only if a continuation is still pending), saving (disabled controls, `aria-busy`), continuation failed (saved choice kept, retry button).

**6.3.5 `finish_for_now` (D-2).** After a successful save, close the report sheet automatically. Do not show an inline confirmation, finish overlay, or second prompt. The learner can start the recommended path from the Daily Brief or Controls. Remove `showFinishCard`, `finishCardExamId`, `continueFinishCard` and the keys listed in §8.

**6.3.6 Placement and focus.** Renders in the `sheet` slot of `CenterPanel` over the panel body (header and status pill stay). On open: move focus to the card heading (`tabIndex={-1}`); on close: restore focus to the triggering marker button if it still exists, else the composer/start control. `Escape` closes unless saving. Not `aria-modal`; the rest of the app stays reachable.

**6.3.7 Marker row.** Keep `data-testid="mock-exam-review-card"`, persisted content, and `onOpenExamReview`; restyle to a compact one-line row ("Interview Report ready · Open"). Reuse `cardTitle`/`cardDescription`/`openReview` keys (they stay).

**6.3.8 Acceptance.** One report experience; no modal and no second prompt; desktop = mobile; decisions persist exactly as before (RPC idempotency, `alreadyDecided`); a save that succeeds followed by a failed continuation keeps the saved decision and offers retry; reload + marker click shows the saved decision; `recordRecommendationEventForDecision` fires once per created decision; the report does not auto-open on reload or twice for the same exam.

### 6.4 Interview Briefing (OPTIONAL — PR-C4, only if D-1 is approved)

Not part of Release 1. If approved, the owner must first state what it adds beyond the server intro bubble, the Ready gate and Controls. Constraints if built:
- Appears only for `new` starts initiated by the learner from Controls, the Resume card's *Start new*, or the report's *New interview*. **Not** for recommendation-accepted starts, onboarding handoff, or resume (those already represent a decision).
- Content: test version and English-simulation setting (read from existing state; changing them calls existing handlers `handleTestVersionChange`, `handleIncludeEnglishSimulationChange`), one-line "practice, not an official interview" note. No microphone request on render (G-5). Cancel starts nothing; Begin calls `startStandardInterview('new')` once.
- Slot `banner`; lowest priority except it outranks Brief while the intent is pending.

---

## 7. Analytics and success measures

Use the existing `analytics.track`; locate its event/property typing in `src/analytics` first and extend it there if events are typed. Events: `card_shown {card_type, slot}`, `card_action {card_type, action}`, `card_dismissed {card_type}`, `card_error {card_type, stage}`. Metadata only (G-7).

| Card | Measure | Guardrail |
|---|---|---|
| Daily Brief | accept rate; time from open to first learning action | duplicate `shown` per snapshot = 0 |
| Resume | resume rate; Start-new confirm rate | accidental replacement reports |
| Report | decision completion; continuation success; question-expand rate | duplicate decisions = 0; load error rate |

Targets are **not** set here. `[ASSUMPTION → validate via: two weeks of baseline from recommendation_events + analytics before choosing targets]`.

---

## 8. i18n, accessibility, visual rules

**i18n.** Add under `workspace.cards.*` in `conversation.json` for `en-US`, `es-ES`, `fr-FR`, `ar-SA` (same key set in all four; run `src/i18n/__tests__/i18n.test.tsx` and, if it does not already assert key parity, add a parity assertion for `workspace.cards.*` to the card tests). New copy in es/fr/ar needs native review before release — flag in the PR. Reuse existing keys wherever they exist (`recommendation.*`, `workspace.examReview.*`, `workspace.welcome.resume*`, `workspace.right.*`).

**Keys to retire in PR-C3 (only after repo-wide search shows no references in code, tests, docs, all four locales):** `workspace.examReview.finishCardDescription`, `workspace.examReview.startRecommendedPath`, `workspace.examReview.maybeLater`, and `workspace.welcome.*` keys used only by the removed banner composition (`resumeCivics`/`resumeEnglish`/`continueExam`/`startNewExam`/`startMockExam` — keep any still used by the card or by `handleWelcomeAction`). `cardTitle`, `cardDescription`, `openReview` stay (marker row).

**Accessibility (must pass in tests and manual review)**
- Banner cards: `<section role="region" aria-labelledby>`; heading level consistent with the page; one primary button; visible focus rings from the existing Tailwind tokens; touch targets ≥ 44 px (the app uses `min-h-10/11`).
- Sheet: same region semantics, focus management per §6.3.6, `aria-busy` while loading/saving, async results announced through a polite live region (`role="status"`), errors through `role="alert"`.
- No motion beyond `motion-safe:` transitions.
- Layout in rem units so the existing A−/A+ font scaling works; no fixed pixel heights that clip at large font.
- RTL: follow the existing pattern (`dir={isArabic ? 'rtl' : 'ltr'}` on the card root, flex direction mirrored); numbers/dates stay LTR where the app already does so.
- Dark mode: use existing `dark:` token pairs; no new colors outside the Tailwind theme.

**Visual direction.** Brief: warm, concise, recommendation is the focal point, no dashboard clutter. Resume: continuity-focused, confirmed numbers only. Report: scannable, summary first, no celebratory treatment. All three share `CardFrame`: radius, border, spacing, header (eyebrow + title + optional status), body, actions, optional footer. Do not introduce a design system.

---

## 9. Pull requests

Each PR is independently reviewable and revertible. Every PR: feature ID in the title, 5-line plan, change receipt, `npm run verify` green, no new `any` / `eslint-disable` / skipped tests, coverage thresholds not lowered.

### PR-C0 — Characterization & inventory (tests + one doc; no production change)

**Why first:** the banner effect and the report flow are protected behavior being refactored.

Add tests that **pass on current code** and fail if behavior changes (prove each with a deliberate local mutation and attach the failing output as the "red" evidence):
- `useConversation` banner: one `fetchWelcomeBanner` + one `daily_first_open` plan per load under StrictMode; once per account-local date via the storage key; suppressed while onboarding pending; handoff replay wins over the AI banner; resume text composed from `InProgressMockExam` (civics vs English stage); lookup failure withholds CTAs; `recommendation-shown` dedupe; plan failure still applies `applyRecommendationResponse(null)`; behavior when `conversationHistory.length > 0` (record the **actual** result and flag the F-04 discrepancy in the PR).
- App-level report flow (extract with a thin harness or test through `App`): `openExamReview` cache short-circuit rules; `saveExamReviewDecision` created vs existing vs different-existing (`alreadyDecided`); recommendation event fired once; `continueWithReviewDecision` per choice; `showNextStep` from `proceeded`; finish card appears **only** in the mobile tree.
- `RightPanel` unfinished-interview dialog (resume/new/cancel/error).
- Deliverable doc: `docs/plans/CARDS-INVENTORY.md` — table of every card-like surface with a retain/migrate/retire decision (use §11) and the exact behaviors the tests pin.

Acceptance: no production file changes; all new tests green on `dev`.

### PR-C1 — Foundation + banner replacement (Daily Brief + Resume)

One atomic PR because Resume and Brief together replace the banner message; shipping either alone duplicates it.

Order of work (commit per step):
1. `cardTypes.ts`, `cardPolicy.ts`, `dailyBriefState.ts` + unit tests (red first).
2. `CardFrame`, `DailyBriefCard`, `ResumeInterviewCard`, `CardHost` + component tests.
3. `useCardCoordinator`, `useDailyBrief`; `useConversation` split (§6.1.4); `AuthContext` key cleanup swap.
4. `CenterPanel` slots; `App.tsx` single `cardHost` wired into both layouts.
5. Remove banner message path and its now-dead tests/helpers; update PR-C0 banner tests to assert the *new* location of each behavior (same assertions, new surface) — do not delete them.
6. Registry: add **F-19** (`active`), update F-04/F-17 invariants, ADR-0007, `ARCHITECTURE.md`.

Acceptance: §6.1.7 and §6.2 acceptance lists; E2E scenarios E1–E8 (§10); no chat message is created by the Brief or Resume cards (G-4); verify green.
Rollback: revert PR (restores the banner message path).

### PR-C2 — Interview Report card (migrate, then retire)

1. Extract report sections from `FeedbackModal` into `components/cards/report/*` **without behavior change**; keep `FeedbackModal` rendering them; tests still green.
2. Create `useInterviewReport`; move caches/handlers out of `App.tsx` (PR-C0 tests now point at the hook).
3. Build `InterviewReportCard` + `sheet` slot; marker row restyle; auto-open signal (D-3); `report_requested`/`report_closed` wiring.
4. Port every `FeedbackModal.test.tsx` assertion to `InterviewReportCard` tests (same expectations; the file is **migrated, not deleted-to-pass**).
5. Remove both `FeedbackModal` renders, the finish overlay, `showFinishCard`, `finishCardExamId`, `continueFinishCard`, and obsolete imports in `App.tsx`; delete `FeedbackModal.tsx`.
6. Registry/spec updates for D-2, D-3; ADR-0007 addendum.

Acceptance: §6.3.8; E2E scenarios E9–E16; desktop and mobile identical; `grep -R "FeedbackModal\|showFinishCard\|finishCardExamId\|continueFinishCard" src docs tests` returns only historical docs/ADRs.
Rollback: revert PR.

### PR-C3 — Hardening, cleanup, promotion

- Repo-wide search from §11 for leftovers (code, tests, locales ×4, docs, `features.json` entry points/tests). Remove dead keys, imports, styles, helper exports.
- Visual regression (`@percy/playwright` where configured) for each card × desktop/mobile × light/dark × en/ar × large font; loading/error/degraded variants.
- Manual passes: keyboard-only, screen reader (VoiceOver/NVDA), reduced motion, RTL, 200% zoom.
- `npm run verify` against a migrated local Supabase, `npm run test:perf`, `npm run test:e2e`.
- Promote F-19 to `protected`; update `docs/TESTING.md` map; final change receipt listing deleted files and net line delta.

### PR-C4 — Interview Briefing (OPTIONAL; D-1)
Only on owner approval; scope per §6.4; adds `interview_briefing` to `CardType`/`CARD_SLOT`, policy rule, tests, E2E.

---

## 10. Test plan

### 10.1 Unit (Vitest, no DOM)
- `cardPolicy`: every reducer transition in §5.3; priority matrix (sheet > resume > brief; each suppression condition individually); owner mismatch reset; `day_changed` ignored during active session then applied; `exam_completed` arms, fires only when `!isAssistantBusy`, never twice; `report_closed` keeps auto-open memory; lookup `checking` → no banner; lookup `error` → resume-error and **no** Brief; engine `off`/degraded variants.
- `dailyBriefState`: read/write/clear; corrupt JSON ignored; storage throws → in-memory; null `snapshotId` never overwrites; day change uses a different key; DST/timezone cases via injected `Date` and `getSessionDate` (e.g., America/New_York spring-forward, Pacific/Auckland date ahead of UTC).
- Guardrail tests: G-3 (no plan-trigger identifiers in cards code), G-4 (history unchanged), G-5 (no `getUserMedia`), G-6 (unknown reason code omitted; coach note rendered as text).
- Type tests: `Record<CardType, CardSlot>` exhaustive; registry map is exhaustive (compile-time `satisfies`).

### 10.2 Component (Testing Library)
Per card: accessible name/heading; primary/secondary behavior; disabled + `aria-busy` while pending; double-click safety; error + retry; dismiss; keyboard order and visible focus; focus move on open / restore on close (report); live-region announcements; Arabic RTL snapshot of structure; long-string and large-font render without clipped CTA. Report: scorecard mapping, English only when included, outcome verdict variants, empty outcomes, saved decision, failed continuation keeps saved choice, 100+ outcomes render responsively.

### 10.3 Integration
`useDailyBrief` with a fake `apiClient`: first open presents + records `shown` once; reload re-presents from the record using the cached snapshot id; `acted` suppresses; coach-note failure still presents; plan failure presents nothing; second tab (null snapshot) renders without events. `useInterviewReport` with fake services: all load/save/continue paths from §6.3.2. `App`-level: both layouts mount exactly one `CardHost`; marker click opens the sheet; start/resume handlers called once.

### 10.4 E2E (Playwright, hermetic per `tests/e2e/README.md`; mock `/transcript`, `/recommendations`, Supabase REST)
E1 returning learner sees one Brief · E2 reload same day: still presented (not acted) / not presented (acted) · E3 account-local midnight presents next day's Brief (clock control) · E4 engine off → neutral or no card · E5 unfinished interview → Resume card, no Brief, no chat message · E6 Resume restores the session · E7 Start new requires confirm · E8 lookup failure → retry variant, Brief withheld · E9 complete interview → report auto-opens after audio settles; marker row present · E10 reload → no auto-open; marker opens saved report · E11 expand outcomes · E12 each decision (Practice with focus, Study, New interview, Finish for now) · E13 report API failure → retry → success · E14 decision saved, continuation fails → saved choice kept, retry works · E15 desktop and mobile parity (finish prompt gone on both) · E16 Arabic RTL and keyboard-only traversal of all three cards · E17 no horizontal overflow at 320 px and 200% font.

### 10.5 Security / isolation
Cards render only when authenticated; user switch resets state and keys; storage keys include `userId`; no service-role usage; Supabase reads remain user-scoped (no new queries beyond existing service methods); invalid recommendation ids remain rejected server-side (not re-implemented).

### 10.6 Performance / resilience
Card state updates do not re-render `ConversationHistory` (memoize slot nodes; assert render counts in a test); StrictMode does not duplicate plan/banner/event calls; unmount during in-flight requests is safe; retry cannot duplicate a decision or a session start.

### 10.7 Release gate
```bash
npm run verify:governance
npm run db:verify
npm run docs:db:check
npm run lint
npm run typecheck:test
npm run test:coverage
npm run test:perf
npm run build
npm run test:e2e
```
`npm run verify` runs the first eight against a migrated local Supabase (`npx supabase start`); run E2E separately. If the local database is unavailable, say so in the change receipt — do not claim `verify` passed.

---

## 11. Legacy inventory and cleanup policy

| Surface | Decision | Action |
|---|---|---|
| Daily banner chat message + resume text composition (`useConversation`) | **Retire** (PR-C1) | Replaced by Daily Brief / Resume cards; keep handoff replay + plan fetch |
| `welcome-banner-shown:*` storage key + `AuthContext` cleanup | **Retire** (PR-C1) | Replace with `immigo.cards.daily:*` |
| Onboarding handoff continuation message | **Retain** | F-04 invariants; suppresses the Brief via `onboardingHandoffPending` |
| `WelcomeModal` (3-step onboarding) | **Retain** | Not a card |
| Standard Interview intro bubble + Ready gate | **Retain** | Server-owned; this is why Briefing is deferred |
| Mode onboarding bubble / `FocusOnboardingCard` | **Retain** | Blocking focus gate; policy suppresses banner while pending |
| `[[MOCK_EXAM_REVIEW:id]]` marker message | **Retain data, restyle row** (PR-C2) | Persisted history compatibility; opens the sheet |
| `FeedbackModal` + two renders | **Migrate then delete** (PR-C2) | Sections extracted; tests migrated |
| `showFinishCard`, `finishCardExamId`, `continueFinishCard` + overlay | **Retire** (PR-C2) | D-2; do not port the stale-mode path |
| App exam-review state/handlers | **Move** to `useInterviewReport` (PR-C2) | Behavior identical |
| `ProgressActivityCard` (ephemeral, silent, `presentation:'progress'`) | **Retain, out of scope** | Transcript-adjacent activity, never persisted |
| `RightPanel` recommendation panel | **Retain** | Compact supporting view; Brief is the primary daily surface |
| `RightPanel` unfinished-interview dialog | **Retain** | Same callbacks as the Resume card |
| `refreshRecommendationPlan` (`profile_change`) | **Retain, restricted** | Only for real profile changes (G-3) |

**Search before any deletion** (code, tests, all four locale files, docs, `features.json`): `showFinishCard`, `finishCardExamId`, `continueFinishCard`, `FeedbackModal`, `MOCK_EXAM_REVIEW`, `mock-exam-review-card`, `workspace.examReview`, `finishCardDescription`, `startRecommendedPath`, `maybeLater`, `welcome-banner-shown`, `recommendation-shown`, `fetchWelcomeBanner`, `workspace.welcome`, `resumeCivics`, `resumeEnglish`, `daily_first_open`, `mock_exam_complete`, `next_step_card`, `welcome_banner`, `exam_review`. Review every hit by hand; no keyword mass-deletes. Do not delete domain service methods (`MockExamService.*`, `apiClient.fetchWelcomeBanner` stays — it is still used by the Brief). Never edit applied migrations; there are none in this work.

---

## 12. Risks and open items

| Risk | Mitigation |
|---|---|
| Banner effect split regresses protected F-04 behavior | PR-C0 characterization first; PR-C1 keeps handoff replay and plan fetch code untouched; mutation-check the tests |
| Two daily surfaces ship at once | PR-C1 is atomic: remove the message path in the same PR |
| Same-day events impossible after reload | Day-state record caches first `snapshotId` (§5.4); accepted degradation on second device; **B-1 (optional backend):** on `daily_first_open` when not persisting, return the latest same-day snapshot id and its stored plan so ids stay consistent — needs owner approval (API behavior change, F-13) |
| Auto-opening the report covers closing audio | Fire only when `!isAssistantBusy`; marker row remains |
| `profile_change` snapshot spam | G-3 test |
| Report sections drift during extraction | Extract first with `FeedbackModal` still rendering them; port tests 1:1 |
| Analytics continuity if the Brief changes surface | D-4; flip is one line; `[UNKNOWN → needs: dashboards grouping by surface]` |
| es/fr/ar copy quality | Native review before release (flag in PR) |
| `localStorage` unavailable/private mode | try/catch, in-memory fallback, tested |
| Scope creep to Briefing/milestones/streaks | Non-goals §2; PR-C4 owner-gated |
| Override of server policy by the report | The report highlights the engine's `recommendedChoice` and lists all choices; it never reorders or hides engine output; only `suggestedFocus` from the server is pre-selected |

Known unknowns the implementing agent must resolve by reading code, not guessing:
- `[UNKNOWN → verify: whether plan action ids are stable across two plan computations on the same day]` — only matters if the cached `snapshotId` is ever paired with a *fresh* action; v2 avoids this by caching the action views alongside the id. Keep it that way.
- `[UNKNOWN → verify: why the current banner effect returns when history is non-empty while F-04 says it shows even with prior history]` — answer in PR-C0 and record the real behavior before changing it.
- `[UNKNOWN → verify: analytics event typing in src/analytics]`.

---

## 13. Definition of done

- [ ] Three cards (Daily Brief, Resume, Interview Report) render through one `CardHost`, one banner slot and one sheet slot; policy is a pure, tested function.
- [ ] No banner chat message exists; no `FeedbackModal`; no finish overlay; no duplicated App exam-review state.
- [ ] Daily Brief: once per account-local day, survives reload until acted/dismissed, correct events with real ids, engine-off/degraded/failed states safe.
- [ ] Resume outranks Brief; lookup failure is never "no unfinished interview"; Start new needs confirmation; nothing is silently overwritten.
- [ ] Report: one experience; saved decisions immutable and retryable; auto-open once per live completion; reload-safe via the marker row; desktop = mobile.
- [ ] Cards never trigger plan generation, never add messages, never request the microphone, never fabricate metrics.
- [ ] i18n ×4, RTL, keyboard, screen-reader, reduced-motion, large-font, dark mode verified; native review requested for es/fr/ar.
- [ ] F-04/F-17 spec deltas approved and recorded; F-19 registered and promoted to `protected`; ADR-0007, ARCHITECTURE and TESTING docs updated.
- [ ] `npm run verify` (with local Supabase) and `npm run test:e2e` pass, or the receipt states exactly what could not be run.
- [ ] Obsolete code, styles, imports, locale keys and tests removed after repo-wide search; change receipt lists deleted files and net line delta.

## 14. Execution order

PR-C0 (characterize) → PR-C1 (foundation + Daily Brief + Resume) → PR-C2 (Interview Report, retire modal/finish card) → PR-C3 (harden, clean, promote) → PR-C4 only if the owner approves D-1.

---

## Appendix A — Change receipt template
```text
Feature ID: F-19 (and F-04 / F-17 deltas)
Behavior change:
Files changed / created / deleted:
Tests added / updated / migrated:
Red evidence (or mutation evidence for characterization tests):
Green evidence (commands + results):
Coverage delta:
Owner decisions applied (D-1…D-6) and defaults used:
Risk / rollback (revert PR-C#):
Docs updated:
Not run / could not verify:
```

## Appendix B — Message to paste to the implementing agent
> Read `AGENTS.md`, `docs/CONSTITUTION.md`, and `docs/FEATURES.md`, then `ImmiGO_Event_Driven_Card_System_Build_Plan_v2.md`. Start with **PR-C0** only. Post the 5-line plan, add the characterization tests, prove them with a deliberate mutation, and open the PR. Do not begin PR-C1 until PR-C0 is merged and I confirm the owner defaults in §3.2. Do not change the `/transcript` or `/recommendations` contracts, add dependencies, or add migrations. If the code and this document disagree, stop and ask.
