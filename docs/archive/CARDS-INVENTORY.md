# Workspace Card System Inventory

PR-C0 records the existing behavior before the card migration. No production
files are changed in this inventory.

| Existing surface | Current behavior pinned by tests | Decision | Planned treatment |
|---|---|---|---|
| Daily welcome banner message and resume text in `useConversation` | One banner and one `daily_first_open` plan fetch per load under StrictMode; account-local date storage key; onboarding suppression; handoff replay precedence; civics/English resume copy; lookup failure withholds actions; recommendation shown-event dedupe; plan failure applies the off/null response; existing history currently suppresses the banner | Migrate (PR-C1) | Move the banner into Daily Brief and Resume cards. Keep handoff replay and the once-per-load plan fetch. The history suppression result is recorded as legacy behavior; it conflicts with F-04's prior-history invariant and is not carried into the new eligibility policy. |
| Onboarding handoff continuation | Deterministic continuation is replayed rather than the returning-user banner and remains separate from the AI banner | Retain | Keep the persisted continuation and suppress the Daily Brief while handoff replay is pending. |
| Three-step `WelcomeModal` | First-run onboarding and persisted mode handoff | Retain; not a card | Keep as the onboarding flow. |
| Standard Interview intro and Ready gate | Server-owned first-time / returning / resume intro and Ready action | Retain; not a card | Keep unchanged; no required Interview Briefing in Release 1 (D-1). |
| `FocusOnboardingCard` | Blocking Practice/Study focus gate | Retain | Keep; it suppresses banner cards while pending. |
| `[[MOCK_EXAM_REVIEW:id]]` history marker | Persisted assistant message opens the report | Retain data; restyle row (PR-C2) | Preserve persistence and `data-testid="mock-exam-review-card"`; make it the reload path to the report sheet. |
| `FeedbackModal` | Structured report, question outcomes, saved decision, focus selection and continuation | Migrate, then retire (PR-C2) | Move behavior into `useInterviewReport` and `InterviewReportCard`; migrate its tests before deleting the modal. |
| Mobile `showFinishCard` overlay | Follow-up prompt after `finish_for_now`; only present in the mobile tree | Retire (PR-C2) | A successful `finish_for_now` save closes the report automatically; do not show inline confirmation or port its start-path behavior (D-2). |
| App-level exam-review caches and handlers | Cached report/decision/proceeded state; immutable decision save; choice-specific continuation; recommendation event on newly created decisions | Move (PR-C2) | Move behavior into `useInterviewReport` without changing persistence or service contracts. |
| `ProgressActivityCard` | Ephemeral `presentation: 'progress'` activity; silent and not persisted | Retain; out of scope | Keep outside the workspace-card migration. |
| Right-panel recommendation progress | Compact view of validated server-plan facts | Retain | Keep as the supporting view; the Daily Brief becomes the primary daily surface. |
| Right-panel unfinished-interview dialog | Resume, start-new, cancel, and error handling | Retain | Keep the dialog and callbacks; Resume card and Controls share the same App start callbacks. |
| Daily Brief (`daily_brief`) | New surface | Add (PR-C1) | One account-local-day card, driven by the existing plan response, using `welcome_banner` for recommendation events (D-4). It may appear despite earlier conversation history (D-5), but not during an active session, onboarding/handoff, focus gate, or sheet. |
| Resume Interview (`resume_interview`) | New surface | Add (PR-C1) | Use confirmed unfinished-interview data; require explicit confirmation before replacing an unfinished interview; emit no recommendation events. |
| Interview Report (`interview_report`) | New sheet surface | Add (PR-C2) | Auto-open once after live completion and settled assistant audio; after reload, open only from the persisted marker row (D-3). | Updated (Phase 2 PR-4): sticky header, close button, focus management, Escape close, safe-area padding, content reordered (outcome → score → strengths → decision → details). |
| Interview Briefing | Not present | Exclude from Release 1 (D-1) | PR-C4 is conditional on owner approval and distinct content beyond the existing intro, Ready gate, and Controls. | Unchanged (Phase 2 A3). |

## Phase 2 additions (PR-0 through PR-5)

| Surface | Change | PR | Notes |
|---|---|---|---|
| `useDailyBrief` | `recommendation-shown:{snapshotId}` written only after `shown` event resolves | PR-1 D1 | Retry-safe event recording |
| `applyRecommendedAction` | `accepted` recorded only after start resolves | PR-1 D2 | Failure surfaces `cards.applyFailed` |
| `useInterviewReport.load` | Monotonic request id; stale results ignored | PR-1 D3 | Prevents stale overwrite |
| `cardReducer` | `report_requested` clears `pendingAutoReportExamId`; replaces active report | PR-1 D4 | Deterministic report replacement |
| `DailyBriefCard` | `Intl.DateTimeFormat` per locale; ar-SA `numberingSystem: 'latn'`; local date parse | PR-1 D5 | No raw ISO, no timezone shift |
| ADR-0007 | Ownership model documented (useDailyBrief owns record; reducer owns presentation; coordinator writes transitions) | PR-1 D6 | |
| `useDirection` | Returns `'rtl'` only for `ar-SA` | PR-1 D7 | Used by all card components |
| `CardFrame` | New props: `tone`, `icon`, `dismiss`, `compact` | PR-2 | Brief: art-blue; Resume: accent-cyan; Report: art-blue-700/neutral |
| `CardActions` | New component: primary → secondary → dismiss; stacked mobile / row sm+ | PR-2 | 44px touch targets, logical utilities |
| `CardSkeleton` | New component: pulse placeholder | PR-2 | Same min-height as loaded card |
| `ReasonChips` | New component: renders `recommendation.reason.<code>` chips only when i18n key exists | PR-2 | Unknown codes omitted |
| `DailyBriefCard` | Redesign: CardFrame tone=brief, ReasonChips, CardActions, formatted date | PR-2 | Compact at mobile, expanded at sm+ |
| `startStandardInterview` | `{ origin }` option; user-origin challenged when unfinished interview exists | PR-3 | Recommended/resume origins never challenged |
| `ResumeInterviewCard` | CardFrame tone=resume; `resumeSummary` prominent | PR-4 | Continue primary, Start new secondary |
| `InterviewReportCard` | Sticky header, close button, focus management, Escape close, safe-area padding, overscroll-contain | PR-4 | Content reordered: outcome → score → strengths → decision → details |
| E2E spec | E19–E24 added; project matrix for 390×844 and 1280×800; ar-SA run | PR-5 | |

## PR-C0 characterization map

The existing hook tests cover onboarding suppression and handoff replay,
history suppression, unfinished-interview copy/actions, lookup failure and
retry, recommendation shown-event dedupe, and plan-failure fallback. PR-C0
strengthens the StrictMode case to assert the `daily_first_open` fetch count,
and adds direct RightPanel dialog tests for cancel, resume, start-new, and
failure behavior.

| Behavior | Executable test |
|---|---|
| StrictMode one-shot banner and plan fetch; local-day storage key | `src/hooks/__tests__/useConversation.test.tsx` — “fetches the welcome banner only once when StrictMode double-mounts the effect” |
| Prior history suppresses the legacy banner (known F-04 discrepancy) | `src/hooks/__tests__/useConversation.test.tsx` — “does not fetch or show the welcome banner when conversation history already exists (F1 guard)” |
| Onboarding pending and handoff replay precedence | `src/hooks/__tests__/useConversation.test.tsx` — onboarding suppression and persisted-handoff tests |
| Resume copy and actions; lookup failure/retry | `src/hooks/__tests__/useConversation.test.tsx` — unfinished Standard Interview banner and lookup-failure tests |
| RightPanel cancel/resume/start-new/error choices | `src/components/__tests__/RightPanel.test.tsx` — PR-C0 unfinished-interview dialog tests |
| Structured report UI and decision controls | `src/components/cards/__tests__/InterviewReportCard.test.tsx`, `src/hooks/__tests__/useInterviewReport.test.tsx` |

## Owner defaults applied for PR-C0

- D-1: No Interview Briefing in Release 1.
- D-2: `finish_for_now` will save and close.
- D-3: The report will auto-open once after live completion and after assistant
  audio finishes.
- D-4: Daily Brief recommendation events use `welcome_banner`.
- D-5: The Daily Brief can appear when earlier messages exist.
- D-6: F-19 remains `active` after PR-C1 and is promoted to `protected` in
  PR-C3 after E2E passes.
