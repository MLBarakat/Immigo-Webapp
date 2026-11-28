# ImmiGO — Onboarding v2 and the Unified Recommendation Engine

## Implementation plan for a coding agent

| | |
|---|---|
| **Plan ID** | PLAN-REC-01 |
| **Status** | Draft, revision 1.1. Not executable until the owner approval checklist in §0.3 is signed. |
| **Prepared** | 2026-11-28 |
| **Owner / approver** | Mohamed (product owner, sole maintainer) |
| **Base code** | `Immigo-Webapp-dev` iteration 30 (the most recent upload). Every file and line reference in this plan was read from that snapshot. Re-verify line numbers before editing, because they drift. |
| **New feature ID** | **F-17 — Learner profile and unified recommendation engine** |
| **Existing features changed** | F-04, F-06, F-08, F-13, F-14 (all `protected`). Every change is listed as an explicit spec delta in §3. |
| **Visual source of truth** | `onboarding-redesign-v4.zip` (three-step flow, Learning Goal states, icon inventory) and `onboarding-redesign-v2.zip` (font-size and artwork-cropping rules) |
| **Code in this plan** | None. This document specifies behavior, contracts, data, formulas and tests. The coding agent writes all code. |

| Revision | Date | Change |
|---|---|---|
| 1.0 | 2026-11-28 | First draft |
| 1.1 | 2026-11-28 | Question-bank audit AUDIT-BANK-01 resolved D-07 (the missing 65/20 star is Q39) and found official 2025 answers the bank lacks. Added PR-00 as the first PR, made categories per test version (8 for the 128-question list), and added decisions D-14 to D-16. |

---

## 0. How to use this plan

### 0.1 Read first

Before any change, the agent reads, in this order: `AGENTS.md`, `docs/CONSTITUTION.md`, `docs/FEATURES.md` with `docs/features.json` (F-04, F-06, F-08, F-13, F-14), `docs/ARCHITECTURE.md` and `docs/adr/0001`–`0005`, `docs/DATABASE.md`, `docs/MIGRATIONS.md`, `docs/TESTING.md`, `docs/CHANGE_POLICY.md`, then this plan. Where this plan and those documents disagree, the repository documents win, and the agent **stops and asks**.

### 0.2 Working rules that apply to every task

- **One PR per row of the PR sequence in §12.** Never merge two rows into one PR.
- **Red before green.** Every behavior change starts with a test that fails for the right reason.
- **Characterize before moving.** `amplify/functions/transcript/handler.ts` is large and protected. Any edit there needs characterization tests first (PR-02).
- **Additive first, destructive last.** Legacy recommendation code is retired only in Phase 6 (§9), after shadow comparison, with explicit approval. AGENTS.md forbids an agent from performing destructive changes autonomously; every deletion in this plan waits for a recorded approval.
- **No new runtime dependencies.** The engine is plain TypeScript. The readiness math (§5.7) is a small dynamic program, not a statistics library.
- **No hard-coded user-facing English.** Client copy goes through `t()`. Lambda copy goes through the typed catalog `amplify/functions/transcript/turn/server-copy.ts`. Every key ships in all four locales (en-US, es-ES, fr-FR, ar-SA).
- **The LLM never decides.** "AI proposes, code disposes" applies here too. The engine decides every mode, focus, item and number; Bedrock may only phrase what the engine decided (§5.15).
- **Change receipt** on every PR, using the template in `AGENTS.md`.
- **Stop and ask** in every case AGENTS.md lists, and also when an open decision in §13 blocks the task you're on.

### 0.3 Owner approval checklist (sign before work starts)

Protected paths and protected behaviors need explicit human approval. The owner ticks each box, or edits it, before the agent starts the matching PR. The agent must check the box is ticked and quote it in the change receipt.

- [ ] **A-01** Add ADR-0006 "Unified recommendation engine" and feature F-17 to `docs/features.json` (protected file).
- [ ] **A-02** Apply the protected-behavior spec deltas in §3 (F-04, F-06, F-08) in the PR that implements each one.
- [ ] **A-03** New migrations under `supabase/migrations/` (M1–M4, §4), then later contract migration M5 (protected path, schema change).
- [ ] **A-04** New Lambda `recommendation` with route `POST /recommendations`. This edits `amplify/backend.ts`, adds a new `resource.ts`, and changes the F-13 route list. Decision D-01.
- [ ] **A-05** New env var `RECOMMENDATION_ENGINE_MODE` on the `transcript`, `aggregateSession` and `recommendation` functions (edits their `resource.ts`).
- [ ] **A-06** New npm script `eval:recommendation` (edits `package.json`).
- [ ] **A-07** Phase 6 destructive retirement of the legacy code and tests listed in §9 (one approval per retirement PR).
- [ ] **A-08** Privacy Policy and Terms updates for the new learner-profile data (§10). This is a legal review, not an agent task.
- [ ] **A-09** Decisions D-01 to D-16 in §13 are answered.
- [ ] **A-10** PR-00: correct the 128-question bank to USCIS M-1778 (09/25) per AUDIT-BANK-01 (F-05 grading data; benchmark run required).

---

## 1. Summary

ImmiGO gets a three-step first-run onboarding (Welcome → Learning Goal → Learning Mode) and **one** recommendation engine that replaces every piece of recommendation logic that exists today.

The Learning Goal step captures what the engine needs on day zero:
- main motivation;
- interview timeframe;
- self-rated civics knowledge;
- spoken-English comfort;
- optionally, N-400 filing window (which decides the official test version);
- optionally, age and residency exceptions (50/20, 55/15, 65/20).

From then on the engine reads the learner's authoritative evidence: graded answers, mock exams, English reading and writing results, and session history. It keeps a per-question knowledge model with forgetting. It estimates the probability of passing the official test format exactly, paces work against the interview timeframe, and moves the learner through explicit stages. Every output is a single **RecommendationPlan**: one primary next action, up to two secondary actions, a session plan, a focus, an item queue, and machine-readable reasons that every surface renders the same way.

Every surface that today makes its own recommendation consumes that plan instead:
- onboarding;
- the welcome banner;
- the next-step card;
- the right panel;
- Practice, Study and Standard question selection;
- the mock-exam review;
- progress answers;
- the daily report.

Each plan is stored as a snapshot, so the app can show a learner's progress from their first day.

---

## 2. Goals, non-goals and success criteria

### 2.1 Goals

- **G-1** Three-step onboarding that captures the learner profile, exactly as drawn in the v4 visuals.
- **G-2** One engine module that is the only source of recommendations: mode, focus, next question, next action, pacing and readiness.
- **G-3** Retire or absorb every existing recommendation path (§2.4 inventory), with no behavior lost unintentionally.
- **G-4** Decisions are deterministic, explainable and server-authoritative. The same inputs, `now` and engine version always give the same plan.
- **G-5** Progress history from day one: a persisted, versioned snapshot at every meaningful moment.
- **G-6** Correct handling of the official test formats and exceptions, using verified USCIS rules (§5.2).
- **G-7** Full i18n, RTL, accessibility, font-size scaling and artwork rules preserved.

### 2.2 Non-goals

- No machine-learning training, no population models, no new dependencies. Item-difficulty priors from anonymized aggregates are a later phase (§12, Phase 7).
- No change to civics grading or the turn policy (F-05). The engine reads verdicts; it never produces them.
- No push notifications or reminders. The engine exposes data a future reminder feature could use.
- No progress-timeline UI yet. The engine exposes a `history` action for it (§4.6); the screen is a later feature.
- No medical-disability (N-648) handling. Onboarding doesn't ask about it, and the engine treats English as required unless a 50/20, 55/15 or 65/20 exception is answered.

### 2.3 Success criteria (verifiable at merge)

| ID | Criterion | How it's verified |
|---|---|---|
| SC-1 | Exactly one module produces recommendations | Consolidation guard test (§11.6) fails on any recommendation logic outside `amplify/functions/shared/recommendation/` |
| SC-2 | All surfaces agree | Integration test: the onboarding step 3, next-step card, right panel and review modal show the same primary action for one fixture learner |
| SC-3 | Determinism | Same snapshot + `now` + engine version → byte-identical plan JSON, over 100 seeded personas |
| SC-4 | Readiness math is exact | DP result matches brute-force enumeration on small pools (N ≤ 14) to 1e-9 |
| SC-5 | Performance | Engine compute ≤ 50 ms p95 in Node for 5,000 evidence rows and the 128-item pool, including marginal-gain ranking |
| SC-6 | Simulation quality | Simulated learners following the engine reach the ready threshold no later (median days) than the legacy policy, with ≤ 1 unexplained primary-mode flip per 7 simulated days (§11.4) |
| SC-7 | No protected regression | `npm run verify` green; every F-04/F-06/F-08 invariant either still passes or was changed through an approved delta in §3 |
| SC-8 | i18n complete | Key-presence test passes for all new keys in four locales |

### 2.4 Current-state audit: every recommendation path that exists today

Each path gets an ID (L-xx). §9 says what happens to each one.

| ID | What it does today | Where (iteration 30) | Problem | Fate |
|---|---|---|---|---|
| L-01 | Shared rule: accuracy < 60% → Study, else Practice. Never recommends Standard. | `amplify/functions/transcript/turn/mode-onboarding.ts` `recommendLearningMode` (≈ line 132), `recommendationReason` (≈ 142), `RECOMMENDATION_KEYS` | Ignores timeframe, coverage, forgetting, profile and exam format | Replaced by engine policy (§5.12) |
| L-02 | Mock-exam feedback uses L-01 for `recommendedMode`; Bedrock writes free-text `recommendationReason` and `suggestions` | `handler.ts` `createMockExamFeedback` (≈ 1050–1175), `parseMockExamFeedback` (≈ 1015–1036) | The LLM authors the reason and suggestions | Mode, reason and suggestions come from the engine. The LLM keeps `summary` and `strengths` only. The response shape is preserved (§4.5). |
| L-03 | Suggested focus = up to 3 lowest-accuracy categories **from one exam only**, plus a 2008 slug-mapping hack | `handler.ts` (≈ 1095–1130) | Ignores lifetime evidence; duplicates slug normalization | Engine focus selection (§5.12.4); slug normalization moves into the engine's bank adapter |
| L-04 | Standard completion summary is passed `recommendedMode: modeLabel('practice')`, hard-coded | `handler.ts` (≈ 2326 and ≈ 2717); prompt in `turn-interpreter.ts` (≈ 402–431) | Contradicts F-04 invariant 20 (that bubble must have no recommendations); the prompt itself says "Do not recommend" | Remove the field and the prompt line. No recommendation appears in that bubble. |
| L-05 | Mastery definition #1: `MASTERY_MIN_ATTEMPTS = 3`, `MASTERY_ACCURACY = 0.85` in `loadModeProgressStats` | `handler.ts` (≈ 818–870) | Third copy of the same rule; no recency or forgetting | Engine item model (§5.5) |
| L-06 | Mastery definition #2, inline in the exam-history loader | `handler.ts` (≈ 1296–1340) | Duplicate | Engine item model |
| L-07 | Mastery definition #3: DB view `question_mastery`, read by `liveProgressService.fetchQuestionMastery` → `RightPanel.tsx` (≈ 98) | `supabase/migrations/20261101133556_remote_schema.sql` (≈ 468–476) | Duplicate, in SQL | Right panel reads the per-item status from the plan; the view is dropped in contract migration M5 |
| L-08 | Standard Interview selector: 20% mastered review / 80% split new and weak, plus topic diversity | `turn/mock-exam-selector.ts`, `turn/topic-diversity.ts`, `turn/seeded-random.ts` | Recommendation logic outside a single module | Moved under the engine's scheduler with **exact parity** (§5.13). Algorithm unchanged unless D-06 says otherwise. |
| L-09 | Practice selection: seeded lifetime pass constrained by focus | `turn/focus.ts` `selectFocusedPracticeQuestion` (≈ 180); `handler.ts` wrappers (≈ 930–960), `getLifetimeOrderedModeItemIds` (≈ 759) | Never revisits weak or forgotten items until a full pass ends | Engine Practice scheduler: lifetime pass for unseen items **plus** interleaved reviews (D-05) |
| L-10 | Study selection: lifetime bank-order pass | `turn/focus.ts` `selectFocusedStudyQuestion` (≈ 235) | Logic outside the engine | Moved into the engine scheduler with exact parity; ordering unchanged (D-11) |
| L-11 | Legacy random selection `selectNextQuestion`; `getNextSequentialQuestion` has no callers | `turn/bank.ts` (≈ 60, 68); used in `handler.ts` legacy paths (≈ 2169) | Bypasses focus and history; dead code | Retire (Phase 6) |
| L-12 | Welcome banner: Bedrock picks "today's focus" from recently missed question text | `turn-interpreter.ts` `buildWelcomeBannerPrompt` (≈ 322–358); `handler.ts` `getLifetimeStats` (≈ 1751), banner branch (≈ 1969) | The LLM chooses the focus | The engine supplies the next step; the LLM only phrases it, with a validator and a deterministic fallback |
| L-13 | `buildGreetingPrompt` / `generateGreeting`: the LLM suggests 1–2 focus areas | `turn-interpreter.ts` (≈ 226–242, ≈ 525) | **Dead in production**; referenced only by tests | Retire with its tests (Phase 6, approval) |
| L-14 | `buildModeTransitionPrompt` / `generateModeTransition`: the LLM suggests a goal | `turn-interpreter.ts` (≈ 440–460, ≈ 645) | **Dead**: no callers | Retire (Phase 6) |
| L-15 | Legacy free-text mode-goal path: `resolveModeGoalResponse` | `handler.ts` (≈ 2158–2170, "Legacy clients still send free text") | LLM-accepted free-text goals; conflicts with codified focus (F-08) | Log usage in shadow phase; retire after 30 days with zero legacy requests (Phase 6) |
| L-16 | Daily report: Bedrock writes "What to Practice Next" | `aggregateSession/reportFormat.ts` `DAILY_REPORT_SYSTEM_PROMPT` | The LLM recommends | The engine renders that section deterministically; the prompt drops next steps (prompt version bump) |
| L-17 | Progress answers: mode facts (ten-answer milestone, weekly target) phrased by Bedrock | `handler.ts` (≈ 530–660; Practice facts ≈ 567–610); `turn-interpreter.ts` `buildProgressQueryPrompt` (≈ 360) | No next step, and no readiness | Keep the mode facts (F-06 invariant 12); append the engine's deterministic next-step sentence |
| L-18 | Client-held "AI-recommended learning path": `recommendedPathRef`, `setRecommendedPath`, `startRecommendedPath`; captured from exam review in `App.tsx` (≈ 261–270); offered as the welcome `learn` action (`useConversation.ts` ≈ 2770–2795) | `src/hooks/useConversation.ts`, `src/App.tsx` | Client-side state lost on refresh; built from one exam | Replaced by the plan's primary action and the next-step card |
| L-19 | Onboarding defaults: Standard has the "Default" badge; skip and close persist Standard | `WelcomeModal.tsx`; `App.tsx` handlers | Ignores the learner | Step 3 pre-selects the engine's primary mode; skip uses the engine default (D-04) |
| L-20 | Weekly target suggestion fixed at 20 | F-08 invariant 11; `RightPanel.tsx` | Ignores timeframe and workload | Engine proposes a target from pacing (§5.10). Still unset until the user chooses (invariant kept). |
| L-21 | Exam-format constants duplicated: pass marks 6/12 computed in `handler.ts` (≈ 1066, ≈ 2321); `MAX_EXAM_QUESTIONS` in the selector | multiple | Duplicated facts | Single exam-format registry in the engine (§5.2) |

**Not recommendations; kept as they are:**
- `liveProgressService.computeLiveStats` (live counters);
- the ten-answer activity card and silent report refresh (F-06 invariants 16–19);
- the immutable mock-exam review decisions (`record_mock_exam_review_decision`, F-04 invariants 24–26). These are user decisions; the engine reads them as evidence (§5.3).

---

## 3. Protected-behavior spec deltas (need approval A-02)

Each delta is applied in the PR named, with a failing test first. Each one also updates `docs/features.json` and `docs/FEATURES.md` in the same PR.

| Feature / invariant (quoted short) | New wording (summary) | PR |
|---|---|---|
| F-04 #1 "Onboarding is exactly two steps … no learning-motivation, confidence, or confirmation step" | Onboarding is exactly three steps: Welcome, Learning Goal and Learning Mode. Learning Goal captures the learner profile in §6.2 (four required questions, two optional). | PR-10 |
| F-04 #4 "Choosing a mode persists … preferred_mode" | Unchanged, plus: Step 3 pre-selects the engine's primary mode and records whether the learner accepted or overrode it (a recommendation event). | PR-11 |
| F-04 #5 "Skipping … persists skipped … and the Standard default" | Skipping persists `skipped` and the **engine's default mode** (D-04). The explicit Start action remains, and nothing auto-starts. | PR-11 |
| F-04 #20 "… no numbers, scores, or recommendations" | Unchanged. The unused `recommendedMode` input is **removed** from the completion-summary facts (L-04). | PR-14 |
| F-04 #39 "20% … review … 80% split between new and weak" | Unchanged algorithm (D-06). Mastered and weak classification comes from the engine item model (D-13). | PR-13 |
| F-04 #45 / F-06 #22 "mastered, practiced-but-not-mastered, not-yet-practiced counts" | Counts come from engine statuses: mastered = `mastered`; practiced-not-mastered = any other seen status; not practiced = `unseen` (D-13). | PR-13 |
| F-04 #50 "Practice and Study advance through every bank item … restarts only after every item has been seen" | Study unchanged. Practice: unseen items still follow the lifetime pass, but every 4th Practice question is a review slot filled by the engine's highest-priority due, lapsed or shaky item. A pass still completes only when every item has been seen (D-05). | PR-13 |
| F-04 #53 / F-06 #23 suggested focus from structured signals | Unchanged principle. The source is the engine's focus selection over lifetime evidence, not one exam. | PR-14 |
| F-04 #55 "recommendLearningMode … 60% …" | Replaced: "The unified recommendation engine (F-17) is the only producer of mode recommendations. Mode labels stay localized via `modeLabel`." | PR-16 |
| F-04 (new) 65/20 | When the learner answers the 65/20 special consideration, every mode draws only from the special-consideration question list. A Standard Interview asks up to 10 questions and passes at 6 correct (D-12). | PR-13 |
| F-04 #56 "at least 7 of the 9 USCIS categories" (2020 bank) | The 128-question list has 8 official categories (M-1778 09/25). Restate the diversity target for 8 (D-14). The 2008 rule is unchanged. | PR-00 |
| F-08 #9/#15 focus categories | Focus options follow the resolved version's official categories: 9 for 2008; 8 for the 128-question list, with no Geography. Stored selections are mapped per D-15. | PR-00 |
| F-06 report sections | Bedrock writes Overall Session Summary and What Went Well only. "What to Practice Next" is rendered by the server from the engine plan. Prompt version becomes `daily-report-qualitative-v2`. | PR-15 |
| F-06 #11/#12 progress answers | Unchanged facts, plus one deterministic next-step sentence from the engine, appended after the generated answer. | PR-14 |
| F-08 #10 "Learning Goals are edited only in the right panel" | Unchanged. The learner profile is also edited there, in a new "Your learning profile" block. | PR-12 |
| F-08 #11 "The suggested weekly target is 20" | The suggested weekly target comes from engine pacing, and is 20 when there's no timeframe. It stays unset until the user chooses one. | PR-12 |
| F-13 routes "remain POST /transcript, /complete-session, /delete-account" | Add `POST /recommendations` (D-01). Existing shapes unchanged; mock-exam feedback gains one **optional** field (§4.5). | PR-09 |
| F-14 | New columns and tables M1–M4; contract migration M5 drops `question_mastery`. | PR-03, 04, 05, 17 |


---

## 4. Target architecture, data and contracts

### 4.1 Shape of the system

```text
                    ┌──────────────────────── Supabase (RLS, user-scoped token) ──────────────────────────┐
                    │ user_settings (+ learner profile M1)   graded_answers (+ evidence M2)   sessions (+M2) │
                    │ mock_exams · mock_exam_answers · mock_exam_english_answers · recommendation_events (M4)│
                    │ learner_progress_snapshots (M3)                                                        │
                    └───────────────▲──────────────────────────────────────────────────────▲────────────────┘
                                    │ reads                                                │ writes snapshots/events
                     ┌──────────────┴───────────────┐                                      │
                     │  Snapshot builder  (I/O)     │  amplify/functions/shared/recommendation/io/
                     └──────────────┬───────────────┘
                                    │ LearnerSnapshot (immutable, plain data)
                     ┌──────────────▼───────────────┐
                     │  ENGINE CORE (pure, no I/O)  │  computePlan(snapshot, context) → RecommendationPlan
                     │  pool → evidence → item model│  selectNextItem(plan, request)   → ItemChoice
                     │  → aggregates → readiness    │
                     │  → pacing → stage → policy   │
                     │  → explanations              │
                     └──────────────┬───────────────┘
        ┌───────────────────────────┼─────────────────────────────────┬──────────────────────────────┐
        ▼                           ▼                                 ▼                              ▼
 recommendation Lambda       transcript Lambda (in-process)     aggregateSession Lambda         (future) reminders
 POST /recommendations       · item scheduling per turn         · "What to Practice Next"
 · plan / event / history    · mock-exam review & focus         · snapshot on session end
        │                    · welcome banner facts
        ▼                    · progress-answer next step
 React client: onboarding step 3 · next-step card · right panel · review modal · mode entry gate
```

### 4.2 Module layout (new code; plain TypeScript, no dependencies)

Root: `amplify/functions/shared/recommendation/`. The existing `amplify/functions/tsconfig.json` (`include: **/*.ts`) and the Vitest include `amplify/functions/**/__tests__/**` already cover this path, so no config change is needed. Lambdas already import across function folders (for example `aggregateSession` imports the transcript banks), so esbuild bundles this folder into each function that imports it.

| File | Responsibility |
|---|---|
| `index.ts` | The only public API: `computePlan`, `selectNextItem`, `ENGINE_VERSION`, exported types. Surfaces may import nothing else. |
| `types.ts` | All contracts in §4.4–§4.6 and §5. |
| `params.ts` | Every tunable constant from Appendix A, in one frozen object tagged with `ENGINE_VERSION`. No magic numbers elsewhere. |
| `examFormats.ts` | The official format registry (§5.2). |
| `bankAdapter.ts` | Reads items through the existing `amplify/functions/transcript/turn/bank.ts`. Owns category-slug normalization (absorbs the L-03 hack) and the 65/20 subset. Never duplicates the bank JSON. |
| `pool.ts` | Resolves the active question pool (§5.4). |
| `evidence.ts` | Normalizes graded answers into weighted evidence (§5.3). |
| `itemModel.ts` | Per-item knowledge and forgetting model (§5.5). |
| `aggregate.ts` | Category, cluster and overall metrics (§5.6). |
| `readiness.ts` | Exact pass-probability DP, band, sufficiency, marginal gain (§5.7). |
| `english.ts` | English requirement and status (§5.8). |
| `pacing.ts` | Timeline, workload, targets, urgency, projection (§5.10). |
| `stages.ts` | Stage machine with hysteresis (§5.11). |
| `policy.ts` | Candidate actions, priorities, cooldowns, choice-respect, primary/secondary selection (§5.12). |
| `onboardingTable.ts` | Day-zero mode decision table (§5.12.2). |
| `scheduler/standard.ts`, `scheduler/practice.ts`, `scheduler/study.ts`, `scheduler/diversity.ts` | Item selection (§5.13). The existing selector, diversity and seeded-random logic move here, preserving behavior. |
| `explain.ts` | Reason codes and evidence chips (§5.14). Emits keys, never text. |
| `io/snapshotBuilder.ts` | Loads a `LearnerSnapshot` with the caller's user-scoped Supabase client. |
| `io/persistence.ts` | Writes snapshots and events, with the dedupe rules in §4.6. |
| `io/render.ts` | Turns reason and action keys into localized strings through `server-copy.ts`, for Lambda-rendered text. |
| `__tests__/…` | Unit, golden, parity and performance tests (§11). |

New Lambda: `amplify/functions/recommendation/handler.ts` and `resource.ts`. It's a raw API Gateway handler like the existing three: no Express, bearer validation first, then 400/401/500 per F-13.

### 4.3 Why a new Lambda (D-01, recommended)

Recommendations are a separate domain, and AGENTS.md says to keep one Lambda per domain. The engine core is a shared library, so the transcript and aggregateSession Lambdas call it in-process with no network hop, and only reads for the UI go through the new route. If the owner rejects D-01, the fallback is a `{ recommendation: … }` flag on `POST /transcript`, following the existing `welcomeBanner` pattern, with the same request and response bodies.

### 4.4 Data model changes (migrations; approval A-03)

All migrations follow `docs/MIGRATIONS.md`: UTC-timestamped file names, expand/contract, a rollback note written before the SQL, an RLS test, regenerated types (`npx supabase gen types typescript --local`), regenerated `docs/DATABASE.md` (`npm run docs:db`), and `npm run db:verify`. Never edit an applied migration.

**M1 — learner profile on `user_settings`** (expand only). These fields are new onboarding answers. They deliberately do **not** reuse `learning_goal`, which already means focus categories.

| Column | Type | Constraint | Meaning |
|---|---|---|---|
| `learning_motivation` | text null | in (`pass_interview`, `learn_civics`, `practice_english`, `build_confidence`) | Q1 main goal |
| `interview_timeframe` | text null | in (`within_1_month`, `one_to_three_months`, `over_3_months`, `awaiting_notice`) | Q2 |
| `self_rated_civics` | text null | in (`almost_none`, `some`, `most`, `nearly_all`) | Q3 |
| `spoken_english_level` | text null | in (`just_starting`, `slow_simple`, `conversational`, `fluent`) | Q4 |
| `n400_filing_window` | text null | in (`before_2025_10_20`, `on_or_after_2025_10_20`, `not_filed`, `unsure`) | Optional Q5 |
| `age_residency_exception` | text null | in (`none`, `exception_50_20`, `exception_55_15`, `special_65_20`) | Optional Q6 |
| `learning_profile_updated_at` | timestamptz null | — | Set on every profile write. Anchors the timeframe countdown. |
| `learning_profile_version` | smallint null | ≥ 1 | Questionnaire version; starts at 1 |

The client writes these through the existing `userSettingsService` path under the existing owner RLS policies, exactly like other settings. The CHECK constraints are the server-side validation. Store **bands only**: no exact age, birth date or green-card date (data minimization, §10).

**M2 — evidence enrichment** (expand only). This makes evidence quality measurable.
- `graded_answers`:
  - add `attempt_number smallint null check (attempt_number >= 1)`;
  - add `input_method text null check in ('voice','text')`;
  - add `reasked boolean null`;
  - start **populating the existing `used_hint`**, which is never written today.
- `sessions`: add `current_item_attempts smallint not null default 0` and `current_item_hint_used boolean not null default false`. Both reset whenever `current_item_id` changes. Lambdas are stateless, so hint use and retries must persist between turns.
- `persistGradedAnswer` (`handler.ts` ≈ 724) writes the four values:
  - `inputMethod` already reaches the handler (request field ≈ 110);
  - `confirmationRetry` (≈ 103) maps to `reasked`;
  - attempts and hint use come from the new session columns, updated by the turn branches that handle `hint` and retry. The agent traces those branches under characterization tests (PR-02).
- Legacy rows keep `null`s. The engine treats a row whose `attempt_number` is null as "assistance unknown" (§5.3).

**M3 — `learner_progress_snapshots`** (new table).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk default `gen_random_uuid()` | |
| `user_id` | uuid not null | FK `auth.users(id)` on delete cascade |
| `engine_version` | text not null | |
| `trigger` | text not null | in (`onboarding`, `daily_first_open`, `session_end`, `mock_exam_complete`, `profile_change`, `backfill_replay`) |
| `test_version` | text not null | `2008` / `2020` |
| `pool_kind` | text not null | `full` / `special_65_20` |
| `stage` | text not null | §5.11 |
| `readiness` | numeric(5,4) null | null when evidence is insufficient |
| `readiness_low`, `readiness_high` | numeric(5,4) null | band |
| `coverage` | numeric(5,4) not null | share of pool items seen |
| `mastered_items`, `pool_size` | integer not null | |
| `primary_action_type` | text not null | |
| `plan` | jsonb not null | the full RecommendationPlan (§4.5), without item text |
| `created_at`, `updated_at` | timestamptz not null default now() | with the repo's on-update trigger (F-14 invariant) |

- Index on `(user_id, created_at desc)`.
- RLS: owner `select` and `insert` only. No update or delete policy, so history is immutable; account deletion cascades.

**M4 — `recommendation_events`** (new table).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `user_id` | uuid not null | FK cascade |
| `snapshot_id` | uuid null | FK `learner_progress_snapshots(id)` on delete set null |
| `action_id` | text not null | stable id from the plan |
| `action_type` | text not null | |
| `event` | text not null | in (`shown`, `accepted`, `dismissed`, `overridden`, `completed`) |
| `surface` | text not null | in (`onboarding`, `next_step_card`, `right_panel`, `exam_review`, `mode_gate`, `welcome_banner`) |
| `created_at`, `updated_at` | timestamptz | trigger |

- Index on `(user_id, created_at desc)`.
- Unique `(user_id, snapshot_id, action_id, event)`. One event of each kind per action per snapshot; the endpoint treats a duplicate as an idempotent success.
- RLS: owner `select` and `insert`.

**M5 — contract** (Phase 6, PR-17). Drop view `question_mastery` once no code reads it. Remove the `question_mastery` assertion in `tests/integration/migrations.test.ts` in the same PR, with approval. Rollback: recreate the view from the baseline definition.

### 4.5 API contract: `POST /recommendations`

Every request carries `Authorization: Bearer <supabase jwt>`, validated before any work. Every database access uses the user-scoped client; **never the service role**.

| `action` | Request body | 200 response |
|---|---|---|
| `plan` | `{ action, trigger?, testVersion?, persist? }`. `trigger` is from the M3 list; `persist` defaults to the dedupe rule in §4.6. | `{ plan: RecommendationPlan, snapshotId: string \| null, engineMode: 'off' \| 'shadow' \| 'on' }` |
| `event` | `{ action, snapshotId, actionId, event, surface }` | `{ recorded: true }`. 400 when `actionId` isn't in that snapshot's plan. |
| `history` | `{ action, limit?: 1–365 }` | `{ points: [{ createdAt, stage, readiness, readinessLow, readinessHigh, coverage, masteredItems, poolSize, testVersion, trigger }] }` |

Errors: invalid body → 400, missing or invalid auth → 401, downstream failure → 500 with a typed error code. Never a fabricated plan. On a partial data failure, the engine returns a **degraded** plan (§5.16) with `degraded: true` and still answers 200.

**Mock-exam feedback contract (L-02).** The existing response keeps every current field:
- `recommendedMode` (`'practice' | 'study'`), `recommendationReason` and `suggestions` are now filled from the engine. When the engine's primary action is a Standard Interview, `recommendedMode` carries the engine's best Practice/Study alternative, so the field stays valid;
- one **optional** field is added: `recommendedChoice: 'practice' | 'study' | 'new_interview' | 'finish_for_now'`. The review modal highlights it.

Old clients keep working.

### 4.6 RecommendationPlan contract

Every field is plain data, and every user-facing string is a **key plus params**, never text.

| Field | Type / meaning |
|---|---|
| `engineVersion` | string, for example `reco-1.0.0` |
| `generatedAt` | ISO timestamp (the injected `now`) |
| `degraded` | boolean, plus `degradedReasons: string[]` |
| `profile` | the resolved profile actually used (after defaults), with `profileComplete: boolean` |
| `examFormat` | `{ testVersion, poolKind, poolSize, questionsAsked, passMark, failAtIncorrect, englishRequired }` |
| `stage` | `{ id, enteredAt, overlays: ('final_week' \| 'returning')[] }` |
| `readiness` | `{ sufficient, probability \| null, low \| null, high \| null, label: 'starting' \| 'building' \| 'on_track' \| 'ready', minimumAnswersToEstimate \| null }` |
| `english` | `{ required, exemptReason \| null, reading, writing, speaking }`, each `'exempt' \| 'not_assessed' \| 'needs_work' \| 'on_track' \| 'ready'` |
| `coverage` | `{ seen, mastered, poolSize, byStatus: { unseen, learning, shaky, solid, mastered, lapsed } }` |
| `categories` | `[{ id, coverage, meanKnow, status, dueCount, marginalGain }]` over the resolved version's official categories (9 for the 2008 list; 8 for the 128-question list per M-1778 09/25) |
| `pacing` | `{ timeframe, assumedDaysLeft \| null, urgency: 'relaxed' \| 'on_pace' \| 'behind' \| 'final_week' \| 'unknown', dailyTarget, proposedWeeklyTarget, userWeeklyTarget \| null, projectedReadyInDays \| null }` |
| `primary` | `RecommendedAction` (below) |
| `secondary` | `RecommendedAction[]`, 0–2 items |
| `sessionPlan` | `{ mode, questionCount, mix: { new, weak, review }, focus: { categoryIds, all } }` |
| `itemQueue` | `[{ itemId, bucket: 'new' \| 'weak' \| 'review', priority }]`, at most 40 |
| `items` | `{ [itemId]: { status, pKnow (2 dp), dueAt \| null } }` for the right panel's per-question chip |
| `reasons` | `[{ code, params }]` for the plan as a whole |
| `calibration` | `{ selfRatedPrior, measuredFirstAttemptRate \| null, gap: 'aligned' \| 'self_higher' \| 'self_lower' \| 'unknown' }` |

**RecommendedAction:**
- `id` — a stable hash of type and parameters, so events can reference it;
- `type` — from the Appendix C catalog;
- `params` — for example `{ mode, focusCategoryIds, allFocusAreas, questionCount, includeEnglish, examId, suggestedWeeklyTarget }`;
- `titleKey`, `ctaKey` — i18n keys;
- `reasons` — up to 3 `{ code, params }` objects;
- `priority` — a number;
- `dismissible` — boolean.

**Example** (illustrative values for the v4 persona: interview in 1–3 months, knows some answers, conversational English, 2025 test, no exceptions, day 0):

```json
{
  "engineVersion": "reco-1.0.0",
  "generatedAt": "2026-11-28T15:04:00.000Z",
  "degraded": false,
  "examFormat": { "testVersion": "2020", "poolKind": "full", "poolSize": 128, "questionsAsked": 20, "passMark": 12, "failAtIncorrect": 9, "englishRequired": true },
  "stage": { "id": "profile_only", "enteredAt": "2026-11-28T15:04:00.000Z", "overlays": [] },
  "readiness": { "sufficient": false, "probability": null, "low": null, "high": null, "label": "starting", "minimumAnswersToEstimate": 32 },
  "primary": {
    "id": "start_mode:practice:all",
    "type": "start_mode",
    "params": { "mode": "practice", "allFocusAreas": true, "focusCategoryIds": [], "questionCount": 10 },
    "titleKey": "recommendation.action.start_mode.practice.title",
    "ctaKey": "recommendation.action.start_mode.cta",
    "reasons": [ { "code": "TIMEFRAME_STEADY", "params": { "timeframe": "one_to_three_months" } },
                 { "code": "PROFILE_KNOWS_SOME", "params": {} } ],
    "priority": 600,
    "dismissible": true
  },
  "secondary": [ { "id": "set_location_state", "type": "set_location_state", "params": {}, "titleKey": "recommendation.action.set_location_state.title", "ctaKey": "recommendation.action.set_location_state.cta", "reasons": [ { "code": "STATE_MISSING", "params": { "dependentItems": 4 } } ], "priority": 400, "dismissible": true } ]
}
```

**Snapshot dedupe rule.** Persist a snapshot only for these triggers:
- `onboarding` and `profile_change` — always;
- `mock_exam_complete` — always, one per exam id;
- `session_end` — at most one per session id;
- `daily_first_open` — at most one per account-local date.

Every other `plan` call computes the plan without persisting it.


---

## 5. Engine specification

All constants named in CAPS live in `params.ts` (Appendix A). The engine is a pure function: it reads only the `LearnerSnapshot`, the bank (through `bankAdapter`), `params` and the injected `now`. It never reads the clock, environment or network.

### 5.1 Inputs: `LearnerSnapshot`

| Field | Source (built by `io/snapshotBuilder.ts`) |
|---|---|
| `userId` | auth claims |
| `now` | injected by the caller |
| `accountTimezone`, `localDate` | `user_settings.account_timezone` (default UTC), with the same local-date logic as `handler.ts` ≈ 576–582 |
| `profile` | M1 columns, `learning_profile_updated_at`, `onboarding_status`, `preferred_mode` |
| `settings` | `question_bank_test_version`, `include_english_simulation`, `location_state`, `learning_goal` (focus categories, parsed with the existing focus parser), `weekly_graded_answer_target` |
| `gradedAnswers` | `graded_answers` for this user and the resolved test version, ascending by `created_at`, up to `MAX_EVIDENCE_ROWS` (5,000, the same cap the handler uses today). Columns: `item_id, verdict, simulation_mode, test_version, used_hint, attempt_number, input_method, reasked, session_id, created_at`. |
| `mockExams` | completed and in-progress `mock_exams` for the version: `id, status, correct_count, incorrect_count, question_ids, current_index, include_english_simulation, reading_passed, writing_passed, review_decision, completed_at, created_at` |
| `englishAnswers` | latest `ENGLISH_WINDOW` (6) `mock_exam_english_answers` per section: `section, verdict, created_at` |
| `sessions` | the last 60 `sessions`: `id, local_date, current_mode, started_at, ended_at` (activity days and break detection) |
| `previousSnapshot` | the latest `learner_progress_snapshots` row: `stage`, `created_at`, `plan.primary`, `readiness` (hysteresis and anti-nagging) |
| `recentEvents` | `recommendation_events` from the last 14 days (cooldowns and choice-respect) |

If any read fails, the builder still returns a snapshot. It sets the missing parts to empty and adds a `degradedReasons` entry, and the engine then degrades gracefully (§5.16).

### 5.2 Official exam formats

Verified against primary sources; the URLs are in Appendix F.

| Format id | Pool | Questions asked | Pass | Early stop | English test |
|---|---|---|---|---|---|
| `2008` | 100 (2008 bank) | 10 | 6 correct | 5 incorrect | required unless an exception applies |
| `2020` (user-facing: **"2025 civics test"**, D-03) | 128 | 20 | 12 correct | 9 incorrect | required unless an exception applies |
| `special_65_20` | the asterisk-marked items of the resolved version | 10 | 6 correct | 5 incorrect | exempt |

**Rules.**
- N-400 filed on or after 2025-10-20 → the 128-question test; filed before → the 2008 test. Federal Register notice 90 FR 45047.
- 50/20 and 55/15 → exempt from the English test; civics still required and may be taken in the applicant's language.
- 65/20 → exempt from English; studies only the 20 asterisk questions; asked 10.

**65/20 data (D-07, resolved by AUDIT-BANK-01).** USCIS M-1778 (09/25) stars 20 questions: 2, 7, 12, 20, 30, 36, 38, 39, 44, 52, 61, 66, 74, 78, 86, 94, 113, 115, 121, 126. The repository's 128-question bank lacks the star on **Q39**, and PR-00 fixes it. As defense in depth, the engine still refuses a `special_65_20` pool unless the version's list has exactly 20 items: it falls back to the full pool and emits `SPECIAL_LIST_UNAVAILABLE`.

### 5.3 Evidence normalization

Each graded-answer row becomes evidence `e = { itemId, t, y, w, mode, unassisted, sessionId, legacy }`.

- **Outcome y:** `correct` → 1, `partial` → 0.5, `incorrect` → 0.
- **Assistance:**
  - `legacy` = `attempt_number` is null (the row predates M2);
  - `unassisted` = not legacy AND `attempt_number = 1` AND `used_hint = false` AND `reasked` is not true.
- **Base weight w** (Appendix A, `EVIDENCE_WEIGHT`):

| Mode | Unassisted | Assisted | Legacy (unknown) |
|---|---|---|---|
| standard | 1.00 | 0.70 | 1.00 |
| practice | 0.80 | 0.40 | 0.60 |
| study | 0.30 | 0.20 | 0.30 |

Standard turns never offer hints, so a Standard legacy row is treated as unassisted.

- **Cram dampening.** If the same item had evidence in the same session less than `CRAM_WINDOW_MIN` (15 minutes) earlier, multiply `w` by `CRAM_FACTOR` (0.5).
- **No double counting.** Mock-exam civics answers already exist as `graded_answers` rows with `simulation_mode = 'standard'`. The engine uses `graded_answers` for item evidence, and `mock_exams` only for exam-level facts (results, timing, decisions). PR-02 must prove this with a characterization test; if any Standard answer is **not** written to `graded_answers`, stop and ask.
- **User decisions as evidence.** A saved `review_decision` (`practice`, `study`, `new_interview`, `finish_for_now`) after the engine recommended something counts as `accepted` or `overridden` for the anti-nagging rules (§5.12.5). It never changes knowledge.

### 5.4 Pool resolution

1. **Test version** (first match wins):
   1. `user_settings.question_bank_test_version`, if the learner set it after onboarding (`updated_at` newer than `learning_profile_updated_at`);
   2. `n400_filing_window`: `before_2025_10_20` → `2008`; `on_or_after_2025_10_20` or `not_filed` → `2020`;
   3. the stored setting;
   4. `2020`.

   When the filing answer is `unsure`, keep step 3 and add the secondary action `confirm_test_version`.
2. **Pool kind:** `special_65_20` if `age_residency_exception = special_65_20` and the version's asterisk list is valid (§5.2); otherwise `full`.
3. **Focus:** the parsed `learning_goal` constrains Practice and Study (existing F-08 behavior). Standard ignores focus (F-04 #37).
4. **Jurisdiction-dependent items** (`jurisdictionDependent` in the 2020 bank): count those in the pool. If `location_state` is null and that count is > 0, add `set_location_state`, ranked higher when any such item is in the current item queue.

### 5.5 Per-item knowledge model

For each pool item, process its evidence in chronological order. **All formulas below are the specification; implement them exactly.**

**Prior (unseen knowledge).**
- Self-rated prior mean `m_self` (`PRIOR_MEAN`): `almost_none` 0.10, `some` 0.35, `most` 0.60, `nearly_all` 0.80, missing 0.30.
- Measured first-attempt rate `m_obs` = the mean of `y` over each seen item's **first** evidence. First attempts measure what the learner knew before ImmiGO taught it.
- Blend:
  - `λ = min(1, distinctItemsSeen / PRIOR_BLEND_ITEMS)`, with `PRIOR_BLEND_ITEMS` = 30;
  - `m = (1 − λ)·m_self + λ·m_obs` (use `m_self` when nothing is seen);
  - `α₀ = m·PRIOR_STRENGTH`, `β₀ = (1 − m)·PRIOR_STRENGTH`, with `PRIOR_STRENGTH` = 2.

**Evidence posterior, with recency by position.**
- Number the item's evidence `k = 0` (most recent) to `K` (oldest). Effective weight `w′ = w·RECENCY_DECAY^k`, with `RECENCY_DECAY` = 0.85.
- `α = α₀ + Σ w′·y`
- `β = β₀ + Σ w′·(1 − y)`
- `μ = α / (α + β)`
- `n_eff = α + β`
- `σ = sqrt(μ(1 − μ) / (n_eff + 1))`

**Memory half-life h (days)**, updated in order. A "success" is evidence with `y = 1`; partial evidence leaves `h` unchanged.
- First success: `h = H_FIRST` (2).
- Later success, gap `g` (days since the previous success):
  - if `g ≥ SPACED_RATIO·h` (0.5): `h = min(H_MAX, h·(1 + SPACED_GAIN·w))`, with `SPACED_GAIN` = 1.2 and `H_MAX` = 180;
  - otherwise: `h = min(H_MAX, h·(1 + MASSED_GAIN·w))`, with `MASSED_GAIN` = 0.2.
- Failure (`y = 0`): `h = max(H_MIN, h·LAPSE_FACTOR)`, with `H_MIN` = 0.5 and `LAPSE_FACTOR` = 0.35.

**Current knowledge.**
- `Δt` = days from the last success to `now`.
- `recall = 2^(−Δt / h)` (1 if there has been no success).
- `pKnow = clamp(μ·(RECALL_FLOOR + (1 − RECALL_FLOOR)·recall), P_MIN, P_MAX)`, with `RECALL_FLOOR` = 0.40, `P_MIN` = 0.02 and `P_MAX` = 0.98.
- An unseen item uses `pKnow = m`.

**Due date.**
- `dueAt = lastSuccessAt + h·log2(1 / RETENTION_TARGET)`, with `RETENTION_TARGET` = 0.85.
- Overdue ratio = `(now − dueAt) / (h·log2(1/RETENTION_TARGET))`, floored at 0.

**Status** (first match wins):
1. **unseen** — no evidence.
2. **lapsed** — `wasMastered` (status ever reached `mastered` during the chronological pass) and `pKnow < LAPSE_THRESHOLD` (0.60).
3. **mastered** — `pKnow ≥ MASTERED_P` (0.85) AND at least `MASTERED_UNASSISTED` (2) unassisted or legacy-standard successes AND successes on at least 2 distinct local dates.
4. **solid** — `pKnow ≥ SOLID_P` (0.70).
5. **shaky** — `pKnow ≥ SHAKY_P` (0.40).
6. **learning** — otherwise.

**Calibration signal.** Computed once `distinctItemsSeen ≥ CALIBRATION_MIN_ITEMS` (20):
- `gap = m_self − m_obs`;
- `self_higher` if gap > 0.25, `self_lower` if gap < −0.25, `aligned` otherwise; `unknown` below the item minimum.

### 5.6 Aggregates

- **Per official category** (the resolved version's categories: 9 for 2008, 8 for the 128-question list; slug normalization in `bankAdapter`):
  - coverage = seen / items in pool;
  - `meanKnow` = mean `pKnow`;
  - `dueCount` = items with overdue ratio > 0;
  - status counts;
  - `marginalGain` = the sum of the category's top-3 item gains from §5.7.
  - Category status: `new` if coverage < 0.2; `weak` if `meanKnow` < 0.55; `strong` if `meanKnow` ≥ 0.80; `developing` otherwise.
- **Overall:** coverage, `byStatus`, `distinctItemsSeen`, `lastActivityAt`, `activeDaysLast14`, `answersSinceLastMock`, `daysSinceLastMock`, and the last two completed mock results (`thresholdReached`).

### 5.7 Readiness: exact pass probability for the official format

Let the pool have N items with `p_i = pKnow_i`. Let `n` be the questions asked and `k` the pass mark (§5.2). The interview draws a uniformly random n-subset; early stopping at k correct or (n − k + 1) incorrect doesn't change the pass event, which is "at least k of the n are correct".

**Exact DP.**
- Keep a table `F[j][c]` for j = 0..n and c = 0..n. Start with `F[0][0] = 1` and everything else 0.
- For each pool item i, update j and c in **descending** order:
  - `F[j+1][c+1] += F[j][c]·p_i`
  - `F[j+1][c] += F[j][c]·(1 − p_i)`
- Then `P(pass) = Σ_{c≥k} F[n][c] / C(N, n)`.
- Cost is N·n² (51,200 multiply-adds for the 128-question test).
- `C(128,20) ≈ 1.3×10²³` fits in a double without overflow. A test must also assert `Σ_c F[n][c] = C(N,n)` to within relative 1e-9.

**Band.** Re-run the DP with `p_i^low = clamp(pKnow_i − Z·σ_i·r_i)` and `p_i^high = clamp(pKnow_i + Z·σ_i·r_i)`, where `r_i` is the item's recall multiplier and `Z` = 1.0.

**Sufficiency.** Readiness is reported only when:
- `distinctItemsSeen ≥ max(READY_MIN_ITEMS, ceil(READY_MIN_SHARE·N))` (15 and 0.25), or
- at least one completed mock exam has ≥ n answers;
- for `special_65_20`: `distinctItemsSeen ≥ 10`.

Otherwise the probability is null and `minimumAnswersToEstimate` = the remaining distinct items.

**Labels.**
- `ready` ≥ 0.90; `on_track` ≥ 0.70; `building` ≥ 0.40; `starting` otherwise.
- Insufficient evidence → `starting`.

**Marginal gain per item.**
- `gain_i = P(pass | p_i := max(p_i, GAIN_TARGET)) − P(pass)`, with `GAIN_TARGET` = 0.90.
- Compute it for every seen item that isn't mastered, plus the top 40 unseen items by bank order. That's at most 128 DP runs, about 6.5 million operations, within the SC-5 budget.
- Ties break by lower `pKnow`, then higher overdue ratio, then bank number, then id.

**Honesty rules.**
- The probability is a *practice estimate*, never an official prediction.
- It is shown only with its band and the existing educational disclaimer.
- It is **never** passed to Bedrock and **never** spoken (D-02).

### 5.8 English

- `required = false` with `exemptReason` when the profile exception is `exception_50_20`, `exception_55_15` or `special_65_20`. Otherwise `true`.
- **Reading and writing**, from the last `ENGLISH_WINDOW` attempts per section in `mock_exam_english_answers`:
  - `not_assessed` if there are 0 attempts;
  - `ready` if the last 2 passed and pass rate ≥ 0.75;
  - `on_track` if pass rate ≥ 0.5;
  - `needs_work` otherwise.
- **Speaking** uses self-report only: `just_starting` → `needs_work`, `slow_simple` → `needs_work`, `conversational` → `on_track`, `fluent` → `ready`. It's raised one level when the last 50 voice answers have a re-ask rate < 0.1 and ≥ 30 voice answers exist.
  - Transcripts cannot establish pronunciation (F-06), so the engine never labels pronunciation. The re-ask rate is called "voice friction" internally and is never shown as a skill score.
- **Effect on settings:** when `required = false`, the plan recommends `include_english_simulation = false`. The client applies it only with the learner's confirmation in the settings flow; the engine never writes settings.

### 5.9 Activity signals

All dates are account-local (`localDate` from §5.1).

| Signal | Definition |
|---|---|
| `lastActivityAt` | `created_at` of the latest graded answer, in any mode |
| `daysSinceLastActivity` | whole local days from `lastActivityAt` to `now` (null if never active) |
| `activeDaysLast14` | distinct local dates with ≥ 1 graded answer in the last 14 days |
| `trailingPace` | graded answers in the last 14 days ÷ 14, minimum 1 (used by §5.10 when no weekly target is set) |
| `answersSinceLastMock` | graded answers created after the latest completed mock's `completed_at` (all answers if there's no completed mock) |
| `daysSinceLastMock` | local days since the latest completed mock (null if none) |
| `activeDaysSinceLastMock` | distinct active local dates since the latest completed mock (rule P-60's "last 3 active days") |
| `lastModeChosen` | `current_mode` of the most recent session, plus whether it differed from the primary mode of the snapshot shown just before it (choice respect, §5.12.5) |

Break detection (`returning` overlay) uses `daysSinceLastActivity ≥ BREAK_DAYS`.

### 5.10 Pacing and timeline

**Assumed days left when answered** (`TIMEFRAME_DAYS`, D-08):

| Timeframe | Days |
|---|---|
| `within_1_month` | 21 |
| `one_to_three_months` | 60 |
| `over_3_months` | 120 |
| `awaiting_notice` | 90 (low certainty) |
| missing | unknown |

**Derived values.**
- `assumedDaysLeft = TIMEFRAME_DAYS − days since learning_profile_updated_at`.
  - At ≤ 0: urgency `unknown`, and the secondary action `update_interview_timeframe` is added.
- **Workload, in answers:**
  - `workload = NEW_ITEM_ANSWERS·#unseen + WEAK_ITEM_ANSWERS·#(learning + shaky + lapsed) + #due`;
  - `NEW_ITEM_ANSWERS` = 3.0 and `WEAK_ITEM_ANSWERS` = 2.0.
- **Study days:** `studyDays = max(1, floor(assumedDaysLeft·STUDY_DAYS_PER_WEEK/7))`, with `STUDY_DAYS_PER_WEEK` = 5.
- **Targets:**
  - `dailyTarget = clamp(ceil(workload/studyDays), DAILY_MIN, DAILY_MAX)`, with 5 and 40;
  - `proposedWeeklyTarget` = `dailyTarget·5`, rounded to the nearest 5. It's 20 when the timeframe is unknown, which keeps F-08's default.
- **Projection:** `pace = userWeeklyTarget/7` if the learner set a weekly target, else the trailing-14-day average answers/day (minimum 1). `projectedReadyInDays = ceil(workload/pace)`.

**Urgency.**
- `final_week` — `assumedDaysLeft ≤ 7`.
- `behind` — `projectedReadyInDays > assumedDaysLeft − BUFFER_DAYS` (7).
- `relaxed` — `projectedReadyInDays < assumedDaysLeft/2`.
- `on_pace` — otherwise.
- `unknown` — no timeframe.

### 5.11 Stages, with hysteresis

R = readiness probability. Rows are listed in evaluation order.

| Stage | Entry | Stay while | Base primary mode |
|---|---|---|---|
| `profile_only` | no graded answers for the resolved version | — | day-zero table (§5.12.2) |
| `foundation` | coverage < 0.40, or readiness insufficient | — | Study or Practice (rule P-40) |
| `building` | sufficient and R < 0.60 | — | Practice |
| `rehearsing` | R ≥ 0.60 (≥ 0.50 when motivation = `build_confidence`) | R ≥ 0.50 | alternate mock / Practice |
| `ready` | R ≥ 0.90 AND the last completed mock reached threshold within 14 days | R ≥ 0.82 AND not 2 consecutive mocks below threshold | maintenance |

**Stage order** for comparisons such as "stage ≥ building": `profile_only` < `foundation` < `building` < `rehearsing` < `ready`.

**Overlays** (combine with any stage):
- `final_week` — assumed days left ≤ 7;
- `returning` — ≥ `BREAK_DAYS` (7) since the last graded answer.

**Hysteresis.**
- A **move up** applies only if the previous snapshot already met the new stage's entry criteria, or a mock exam completed since the previous snapshot. Otherwise the stage stays.
- A **move down** applies immediately when "stay while" fails.
- `stage.enteredAt` carries over while the stage is unchanged.

### 5.12 Policy: what to recommend

#### 5.12.1 Candidate rules

Each rule can emit candidate actions with a base priority. Higher wins; ties go by rule number.

| Rule | Condition | Candidate (priority) | Reason codes |
|---|---|---|---|
| P-10 | An in-progress Standard Interview exists and was updated within 14 days | `resume_mock_interview` (900) | `MOCK_IN_PROGRESS` |
| P-20 | Overlay `final_week` | No mock in 24 h → `take_mock_interview` (850); else `review_due` with Practice, due and lapsed items, 15 questions (840) | `FINAL_WEEK` |
| P-30 | Overlay `returning` | `review_due` with Practice, 10 questions, due items first (820) | `BREAK_RETURN` |
| P-35 | Stage `profile_only` | `start_mode` from the §5.12.2 table (700) | table reasons |
| P-40 | Stage `foundation` | Motivation `learn_civics` or self-rating `almost_none`, and urgency ≠ `behind` → `start_mode` Study on the lowest-coverage categories (650); else Practice on the lowest-coverage categories (650) | `COVERAGE_LOW`, `CATEGORY_NEW` |
| P-50 | Stage `building` | `start_mode` Practice, focus = top 3 categories by `marginalGain` (600) | `READINESS_BUILDING`, `CATEGORY_WEAK` |
| P-60 | Stage `rehearsing` | `activeDaysSinceLastMock ≥ 3`, or `answersSinceLastMock ≥ 40`, or no completed mock yet → `take_mock_interview` (620); else Practice on top-gain categories (600) | `MOCK_DUE` / `READINESS_ON_TRACK` |
| P-70 | Stage `ready` | Last mock > 7 days ago → `take_mock_interview` (560); else `review_due` with 10 questions (540) | `READINESS_READY` |
| P-80 | English required and reading or writing is `not_assessed` or `needs_work`, and (stage ≥ `building` or motivation = `practice_english`) | `practice_english` (480), which means a mock with English simulation enabled | `ENGLISH_*` |
| P-85 | Speaking `needs_work` and motivation = `practice_english` | `start_mode` Practice by voice (470) | `ENGLISH_SPEAKING_PRACTICE` |
| P-90 | `location_state` missing and jurisdiction-dependent items in the pool | `set_location_state` (450; raised to 750 when stage ≠ `profile_only` and such an item is among the next 3 queued items) | `STATE_MISSING` |
| P-91 | Filing window `unsure` | `confirm_test_version` (440) | `TEST_VERSION_UNSURE` |
| P-92 | Assumed days left ≤ 0 | `update_interview_timeframe` (430) | `TIMEFRAME_PASSED` |
| P-93 | Weekly target unset, stage ≠ `profile_only` | `set_weekly_target` with the proposed value (300) | `PACE_SUGGESTION` |
| P-94 | Profile incomplete (onboarding Step 2 skipped) | `complete_learning_profile` (420) | `PROFILE_INCOMPLETE` |
| P-95 | 65/20 answered but the list is unavailable (§5.2) | informational `special_list_unavailable` (410, not dismissible) | `SPECIAL_LIST_UNAVAILABLE` |

**Urgency multiplier** on learning actions (`start_mode`, `review_due`, `take_mock_interview`):
- `behind` ×1.15; `final_week` ×1.25; `relaxed` ×0.95.
- When `behind`, a Study candidate is converted to Practice, because Practice covers more items per minute (`BEHIND_SCHEDULE`).

**Motivation overlays.**
- `build_confidence`: `rehearsing` entry at R ≥ 0.50; P-60 uses `answersSinceLastMock ≥ 30` and `activeDaysSinceLastMock ≥ 2`.
- `learn_civics`: P-40 prefers Study.
- `practice_english`: P-80 and P-85 enabled from `foundation`.
- `pass_interview`: no change. Ordering is by marginal gain everywhere.

**Selection.** The highest priority becomes `primary`. The next two of **different types** become `secondary`. An action suppressed by §5.12.5 is skipped.

#### 5.12.2 Day-zero mode table (`profile_only`)

The first matching row wins. Focus is all areas, or the 65/20 list when it applies.

| # | Condition | Mode | Reasons |
|---|---|---|---|
| 1 | exception = `special_65_20`, list valid, and self ∈ {`most`, `nearly_all`} | standard | `SPECIAL_CONSIDERATION_65_20`, `PROFILE_KNOWS_MOST` |
| 2 | self = `nearly_all` | standard | `PROFILE_KNOWS_NEARLY_ALL` |
| 3 | self = `most` and (motivation = `build_confidence` or timeframe = `within_1_month`) | standard | `PROFILE_KNOWS_MOST`, `GOAL_CALM` / `TIMEFRAME_URGENT` |
| 4 | self = `most` | practice | `PROFILE_KNOWS_MOST` |
| 5 | self = `some` and motivation = `learn_civics` | study | `PROFILE_KNOWS_SOME`, `GOAL_LEARN` |
| 6 | self = `some` | practice | `PROFILE_KNOWS_SOME` |
| 7 | self = `almost_none` and timeframe = `within_1_month` | practice | `PROFILE_NEW_TO_CIVICS`, `TIMEFRAME_URGENT` |
| 8 | self = `almost_none` | study | `PROFILE_NEW_TO_CIVICS` |
| 9 | profile missing (Step 2 skipped) | practice (D-04) | `PROFILE_INCOMPLETE` |

**Post-modifier.** If the result is `standard`, spoken English = `just_starting`, and no English exception applies → change to `practice` (`ENGLISH_SUPPORT`). The Standard Interview runs in English with no hints.

**Timeframe reasons.** Add `TIMEFRAME_URGENT` (within a month), `TIMEFRAME_STEADY` (1–3 months), `TIMEFRAME_RELAXED` (over 3 months) or `TIMEFRAME_AWAITING_NOTICE` as context.

#### 5.12.3 Session plan

| Situation | Questions | Mix (new / weak / review) |
|---|---|---|
| `foundation` | 10 | 0.70 / 0.20 / 0.10 |
| `building` | 15 | 0.40 / 0.40 / 0.20 |
| `rehearsing` (Practice) | 15 | 0.20 / 0.50 / 0.30 |
| `ready` | 10 | 0.10 / 0.30 / 0.60 |
| `returning` / `final_week` review | 10–15 | 0.00 / 0.40 / 0.60 |

Standard sessions always use the official length (§5.2).

#### 5.12.4 Focus selection

For `start_mode` with Practice or Study, choose 1–3 official categories:
- Study and `foundation`: the lowest coverage first;
- otherwise: the highest `marginalGain`, skipping categories with status `strong`;
- if every category is `strong`: `allFocusAreas = true`.

The **learner's saved focus wins** when it's set and the learner chose it within the last 7 days. The engine then keeps it and adds the reason `USER_FOCUS_RESPECTED`. This also absorbs L-03: exam-review focus is this same function, run on the snapshot computed after the exam.

#### 5.12.5 Cooldowns, choice respect and anti-nagging

- **Cooldown.** A `dismissed` event suppresses that action type for `COOLDOWN_HOURS` (72), unless urgency rose or the stage changed since the dismissal.
- **Choice respect.** If the learner `overrode` a mode recommendation, or started a different mode within the last 3 days, the primary action stays "continue in your chosen mode", with the engine's focus and reason `USER_CHOICE_RESPECTED`. This lasts until the stage changes, urgency becomes `behind` or `final_week`, or a mock exam completes.
- **No flip-flop.** If the previous snapshot's primary mode differs from the new one and none of the triggers above happened, keep the previous primary mode. This is measured by the SC-6 simulation.
- **Not dismissible:** `resume_mock_interview` and `special_list_unavailable`.

### 5.13 Item scheduling: what to ask next

API: `selectNextItem({ plan, mode, focus, askedThisSessionIds, currentItemId, seed, examState })` returns `{ itemId, bucket, reasonCode, cycleRestarted }`.

- **Standard (parity, D-06).** Keep the current behavior exactly: the 20% / 80% mix, the 10-of-20 cap, topic diversity with its relaxation ladder, and seeding by exam id. Move the code from `turn/mock-exam-selector.ts` and `turn/topic-diversity.ts` into `scheduler/standard.ts` and `scheduler/diversity.ts`.
  - The one deliberate change, gated by D-13: the `mastered` and `weak` classification comes from §5.5.
  - PR-13 ships a **parity test**: with the classification fed from the legacy rule, the new scheduler returns the same item sequence as the old selector for 200 seeded histories.
  - For `special_65_20`: same algorithm, pool = the list, length 10.
- **Practice (D-05).**
  - Unseen items follow the existing seeded lifetime pass (the parity behavior of `selectFocusedPracticeQuestion`).
  - Every `REVIEW_SLOT_EVERY`-th (4th) question in a session is a review slot. It takes the highest-priority item among due, lapsed and shaky items in focus: first by `marginalGain`, then by overdue ratio. An item already asked this session is excluded, except for the turn policy's own retry.
  - With no review candidate, the slot falls back to the pass.
  - Topic diversity applies as today.
  - `cycleRestarted` keeps the current semantics: the pass restarts only after every focus item has been seen.
- **Study (parity, D-11).** Bank-order lifetime pass within focus, moved verbatim from `selectFocusedStudyQuestion`. No diversity (F-04 #56).
- **Session-start fallbacks** that call `selectNextQuestion` today (`handler.ts` ≈ 2169 and the legacy goal path) call `selectNextItem` instead.

### 5.14 Explanations and i18n

- The engine emits **reason codes with params** and **action key ids** only. The full catalog is in Appendices B and C.
- Keys live in `src/i18n/locales/{en-US,es-ES,fr-FR,ar-SA}/conversation.json` under a new `recommendation` section, so the client (`t()`) and the Lambda catalog (`server-copy.ts`, which already imports `conversation.json`) share them. `server-copy.ts` gains typed accessors for the new keys.
- Rendering rules:
  - at most 3 reasons per action;
  - parameters are formatted with the locale's number and date formatting;
  - no percentages in any spoken or LLM-bound text.

### 5.15 LLM boundary

| Surface | The LLM may | The LLM may not | Guard |
|---|---|---|---|
| Welcome banner (L-12) | Phrase a warm 3–5 sentence welcome around the supplied `nextStep` title and one reason sentence | Choose or mention any other mode, focus or goal, or any number | The prompt receives the localized next-step strings as quoted data. The validator requires the localized mode label (or action title) to appear in the output; otherwise use the deterministic `recommendation.banner.fallback` template. |
| Mock-exam review (L-02) | Write `summary` and `strengths` | Write `recommendedMode`, `recommendationReason` or `suggestions` | Those keys are removed from the prompt's JSON schema; the server fills them from the plan |
| Daily report (L-16) | Write Overall Session Summary and What Went Well | Write next steps | Prompt v2 forbids them. The server appends the rendered "What to Practice Next" section; any LLM text under that heading is stripped. |
| Progress answers (L-17) | Phrase the mode facts (unchanged) | Recommend | The server appends the engine's next-step sentence after the generated text |
| Completion summary (L-04) | Unchanged qualitative sentence | Recommend (F-04 #20) | The `recommendedMode` input is removed |

Every prompt change bumps a prompt-version constant and passes `npm run eval:reports` and `npm run eval:feedback`. Update their goldens only through the approved deltas.

### 5.16 Determinism, versioning and degradation

- **Determinism.** No `Date.now()` or `Math.random()` inside the engine. Seeds come from the existing `seeded-random.ts`, keyed by exam id, session id, or `userId + localDate` as the current code does. Every sort has a total-order tie-break: priority, then numeric bank number, then id.
- **Versioning.** `ENGINE_VERSION` is semver with a `reco-` prefix:
  - parameter-only change → minor bump;
  - formula or policy change → major bump.

  Golden persona outputs (§11.3) are pinned per version.
- **Degradation.** On missing reads (`degradedReasons`: `graded_answers_unavailable`, `exams_unavailable`, `profile_unavailable`):
  - the engine still returns a plan from what it has;
  - with no evidence it uses the day-zero table;
  - readiness becomes insufficient;
  - the primary falls back to "continue in current mode".

  It never throws to the caller. A thrown internal error is caught at the Lambda boundary, logged, and returned as a 500 typed error. Surfaces show their existing non-recommendation UI.


---

## 6. Onboarding v2 (three steps)

The visual source of truth is `onboarding-redesign-v4.zip`:
- `1-onboarding-flow.png` — the three screens;
- `2-learning-goal-states.png` — the Learning Goal states;
- `3-icon-inventory.png` — every icon.

Layout, font-size and cropping rules come from `onboarding-redesign-v2.zip` (`2-font-size-setting.png`, `3-art-cropping.png`).

Copy these PNGs into `docs/plans/assets/PLAN-REC-01/` in PR-01, so the agent and reviewers can reference them from the repository. The HTML in `source/` of both zips is a **visual reference only**. Do not copy its markup or styles into the app; rebuild it with the app's React, Tailwind tokens and i18n.

### 6.1 Flow and state

| Step | Header | Primary | Secondary | Escape key |
|---|---|---|---|---|
| 1 Welcome | none (logo lockup) | "Let's get started" → Step 2; sets `onboarding_status = in_progress` | none | skip (same as Step 3 "Skip for now") |
| 2 Learning Goal | back arrow · "Learning Goal" · pill "Step 2 of 3" | "Continue" (enabled when the 4 required answers exist) → Step 3 | "Skip for now" → Step 3 with no profile | Back to Step 1 |
| 3 Learning Mode | back arrow · "Choose Your Learning Mode" · "Step 3 of 3" | "Continue" → commits the selected mode | "Skip for now" | Back to Step 2 |

**Committing on Step 3 "Continue":**
- persist `completed`, `onboarding_completed_at` and `preferred_mode` (F-04 #4);
- record a recommendation event: `accepted` if the choice equals `plan.primary.params.mode`, else `overridden`;
- start the mode through the existing hand-off (`src/utils/onboardingHandoff.ts`), with the plan's focus.

**Skip on Step 3 (or Escape on Step 1):**
- persist `skipped`, `onboarding_skipped_at` and `preferred_mode` = the engine's mode, or Practice when the plan can't be loaded (D-04);
- post the existing deterministic continuation and explicit Start action, and never auto-start (F-04 #5 as amended).

The mic consent is **not** part of onboarding. It stays the existing modal at the first mic tap.

### 6.2 Learning Goal screen

**Intro and progress.**
- Intro sentence, then a 4-segment progress meter labelled "N of 4 answered".
- Required questions are shown **one at a time, open**. An answered question collapses into a summary row (its option icon, the question's short label, the chosen answer, and "Change"). Unanswered questions show as dashed pending rows numbered 1–4.
- Selecting an option collapses that question and opens the next unanswered one.
- "Change" reopens a question and collapses the others.

**Required questions** (single-select tiles in a 2×2 grid):

| # | Stored column | Option → stored value (icon id) |
|---|---|---|
| 1 What's your main goal? | `learning_motivation` | Pass my upcoming interview → `pass_interview` (`calcheck`) · Learn the civics questions → `learn_civics` (`capitol`) · Practice my English for the interview → `practice_english` (`mic`) · Feel calm and confident → `build_confidence` (`heart`) |
| 2 When is your interview? | `interview_timeframe` | Within a month → `within_1_month` (`alarm`) · In 1–3 months → `one_to_three_months` (`hourglass`) · More than 3 months away → `over_3_months` (`summit`) · Waiting for my interview notice → `awaiting_notice` (`envelope`) |
| 3 How many civics answers do you know? | `self_rated_civics` | Almost none yet → `almost_none` (`seed`) · Some of them → `some` (`sprout`) · Most of them → `most` (`potplant`) · Nearly all of them → `nearly_all` (`tree`) |
| 4 How comfortable is your spoken English? | `spoken_english_level` | I'm just starting → `just_starting` (`abc`) · I understand slow, simple English → `slow_simple` (`ear`) · I can hold a conversation → `conversational` (`bubbles`) · I'm fluent → `fluent` (`globe`) |

**Optional block** ("Make sure you study the right questions"). Each item is a single-select list row with a radio; each opens on its own.

| Item | Column | Options → value (icon) | Inline insight after selection |
|---|---|---|---|
| When did you file your N-400? | `n400_filing_window` | Before Oct 20, 2025 → `before_2025_10_20` (`folder`) · On or after Oct 20, 2025 → `on_or_after_2025_10_20` (`newdoc`) · I haven't filed yet → `not_filed` (`pencil`) · I'm not sure → `unsure` (`help`) | Before: 2008 civics test, 10 questions asked from 100, 6 correct to pass. On/after and not filed: 2025 civics test, 20 asked from 128, 12 correct to pass. Not sure: check the received date on your receipt notice (Form I-797C); until then the app prepares you for the 2025 test. |
| Do any of these apply to you? (hint: "Your age, and years as a green card holder, when you filed.") | `age_residency_exception` | 50 or older, green card for 20+ years → `exception_50_20` (badge "50/20") · 55 or older, green card for 15+ years → `exception_55_15` (badge "55/15") · 65 or older, green card for 20+ years → `special_65_20` (badge "65/20") · None of these → `none` (`none`) | 50/20 and 55/15: no English test needed; civics can be taken in your language. 65/20: only 20 civics questions to study; the test can be taken in your language. Until PR-00 merges, the 65/20 insight adds that the app is still preparing that list. |

**Insight copy is regulated content.** Each insight string carries a source reference in the locale file's adjacent `_source` key (non-rendered), and needs owner legal sign-off (A-08). The facts were verified on 2026-11-28 against the sources in Appendix F.

**Behavior rules.**
- Every answer is saved **immediately** (debounced 400 ms) to `user_settings` with `learning_profile_updated_at` and `learning_profile_version = 1`, so a refresh resumes where the learner left off.
- A failed save shows the existing inline auto-save error pattern (F-08 #4) and keeps the selection.
- Choosing the filing window also sets `question_bank_test_version` (§5.4), and the right panel reflects it.
- Choosing an exception that waives English shows, on Step 3, a dismissible note offering to turn off English practice. It never changes the setting silently.

### 6.3 Learning Mode step (Step 3)

**Loading.**
- On entry, the client calls `POST /recommendations { action: 'plan', trigger: 'onboarding' }`.
- While loading, show the three cards with a skeleton reason box. Continue is disabled up to 1.5 s.
- On error or timeout, show the cards with **no pre-selection and no reason box**, Practice focused (D-04), and enable Continue. Never invent a reason on the client.

**Reason box.**
- One sentence from `plan.primary.reasons` (rendered with `t()`), plus "Based on your answers" chips, one per answered profile item, worded from the profile values, never numbers.
- The box has no icon that appears elsewhere: it uses the `bulb` icon.

**Cards.**
- Standard (`users`), Practice (`gradcap`), Study (`book`). The engine's mode is pre-selected and carries a "Recommended for you" pill. No other tags (owner instruction).
- The button label is "Continue" (no mode name).
- Learners can pick any card; choosing a non-recommended card is recorded as `overridden`.

### 6.4 Layout, artwork, font size and accessibility rules

- **Artwork.**
  - The hero (Step 1 only) uses the trimmed, background-free flag-and-Capitol artwork over a pale sky gradient, with curved white top and bottom edges.
  - The wave art sits at the bottom of **all three** screens, behind the pinned footer.
  - Ship WebP at 780 and 1170 px wide (about 33/50 KB for the hero and 5/8 KB for the wave, measured); preload the hero.
  - Replace and later delete the JPEG-in-SVG files `src/assets/immigo_welcome_background_top.svg` and `…_bottom.svg`, which only `WelcomeModal` uses.
  - Asset handoff: use the processed PNGs in `onboarding-redesign-v4.zip` `source/art/`. If WebP conversion isn't available in the repo's tooling, ship the PNGs and log a follow-up. **Do not add an image dependency.**
- **Hero cropping.**
  - Height `clamp(110px, 26vh, 230px)`, capped at `100vw / 2.2`.
  - `object-fit: cover`, `object-position: 72% 30%` (anchored toward the Capitol; sideways crop at most about 16%).
  - Fixed 200 px inside the ≥ 768 px card.
  - Hero and wave hidden when the viewport height is < 480 px.
- **Structure.** Scrolling body plus pinned footer on all steps; a 14 px fade mask at the body's bottom edge.
  - ≥ 768 px: the screen is a centered 500 px card, `height: min(780px, 100vh − 32px)`.
  - < 768 px: full screen with safe-area insets.
- **Font size.**
  - All sizes in rem, so the app's `<html>` percentages (80/90/100/112.5/125%) scale everything.
  - Header titles wrap (`text-wrap: balance`), and the step pill drops to its own row when it doesn't fit.
  - Touch targets: buttons at least `max(3.4rem, 48px)`; back arrow and secondary at least 44 px.
  - When the viewport height is ≤ 640 px, the secondary button becomes an underlined text button and the footer padding compacts.
- **Accessibility.**
  - Keep the existing dialog semantics, focus trap, Escape handling and body scroll lock.
  - Each question is a `radiogroup` with a roving tab index and arrow keys. Collapsed summaries are buttons ("Change main goal").
  - The progress meter has a text equivalent.
  - The Step 3 cards keep the existing `radiogroup` semantics.
  - Visible focus everywhere; reduced-motion disables the collapse animation.
- **RTL.** Mirror the layout and arrows; the badges "50/20", "55/15" and "65/20" remain LTR numerals inside an `dir="ltr"` span.
- **Contrast.** The step pill uses green-700 (#15803D, 5.02:1 with white text). The design's #34A853 fails AA at 3.06:1.

### 6.5 Icons

- 31 option icons, as local React SVG components under `src/components/onboarding/icons/`. No new dependency.
- The ids and drawings follow `3-icon-inventory.png`:
  - Welcome: `footsteps`, `sparkles`, `trend`;
  - questions 1–4, the filing date and the exceptions as listed in §6.2;
  - Learning Mode: `users`, `gradcap`, `book`, `bulb`.
- **Invariant:** no icon id is used by two options anywhere in onboarding. A unit test builds the option→icon map from the same config the components render, and asserts uniqueness. Never re-implement that list in the test (CONSTITUTION §3).

### 6.6 Copy keys

New keys under `common.json` → `onboarding.*` (screens) and `conversation.json` → `recommendation.*` (engine text the server also renders). All four locales.

Key groups:
- `onboarding.welcome.{title, lead, benefits.pace|feedback|progress, start, footnote}`
- `onboarding.goal.{header, intro, progress, questions.{goal|timing|civics|english}.{text, short, options.*}, optional.{badge, title, subtitle}, filing.{text, short, options.*, insight.*}, exception.{text, hint, short, options.*, insight.*}, change, continue, skip}`
- `onboarding.mode.{header, recommendedPill, basedOn, chips.*, englishNote, continue, skip, loadError}`
- the step pill text `onboarding.step` with params `{current, total}`.

Remove the old `welcome.*` keys that are no longer rendered **only in the retirement PR** (§9).

### 6.7 Files

| File | Change |
|---|---|
| `src/components/WelcomeModal.tsx` | Three steps; Step 2 as a child component; keep the parent-owned step contract |
| `src/components/onboarding/LearningGoalStep.tsx` (new) | Accordion questions, optional block, insights |
| `src/components/onboarding/LearningModeStep.tsx` (new) | Plan loading, reason box, cards |
| `src/components/onboarding/icons/*` (new) | Icons plus the shared option config |
| `src/App.tsx` | Onboarding handlers: step transitions, skip semantics, plan fetch, events |
| `src/services/userSettingsService.ts`, `src/types/settings.ts` | M1 fields, mapping, defaults (null) |
| `src/services/apiClient.ts` | `getRecommendationPlan`, `recordRecommendationEvent`, `getRecommendationHistory` (typed to §4.5–4.6) |
| `src/assets/onboarding/*` (new) | Processed artwork |
| `src/i18n/locales/*/common.json`, `conversation.json` | Keys (§6.6) |

### 6.8 Onboarding tests

- Update `src/components/__tests__/WelcomeModal.test.tsx` per the deltas. Its 6 known pre-existing failures (an accessible-name mismatch, seen in iteration 22) must be understood and either fixed under a bug ID or documented. **Do not delete them.**
- New tests:
  - one question open at a time, collapsing, and "Change";
  - immediate save with the debounce, and the failure path;
  - required-four gating;
  - insight text per option;
  - Step 3 pre-selection from a mocked plan, and the error path with no pre-selection;
  - accepted versus overridden events;
  - skip persistence with the engine default;
  - icon uniqueness;
  - RTL badge rendering;
  - font-size 125% layout smoke test.
- Playwright: a hermetic E2E for the full three-step flow at 390×844 and 1280×800, plus 320×568 at 125% font. It asserts that Continue is reachable without scrolling the footer away.

---

## 7. Surface integrations

Each surface consumes **only** `plan` (or `selectNextItem`) and renders keys. Each row is its own PR (§12).

| ID | Surface | Change | Files | Retires |
|---|---|---|---|---|
| S-01 | Onboarding Step 3 | §6.3 | §6.7 | L-19 |
| S-02 | Next-step card (chat welcome actions) | Replace the `learn` action built from `recommendedPathRef` with `plan.primary`, plus at most one secondary as a secondary button. Fetch the plan on app open (`trigger: daily_first_open`). Record `shown` once per snapshot, `accepted` on click, `dismissed` on close. Applying an action goes through one new hook function, `applyRecommendedAction(action)`, which reuses the existing mode-start and focus-submit paths (`startRecommendedPath` internals move here). | `useConversation.ts`, `App.tsx`, `conversationContextTypes.ts`, `chatPersistenceService.ts` (action kind mapping) | L-18 |
| S-03 | Right panel | A new "Your progress" block: readiness label (with probability and band only when sufficient, and the disclaimer), coverage, mastered count, one bar per official category, the pacing line ("At your pace you'll cover the bank in about N days"), and a next-step button. The per-question mastery chip reads `plan.items[currentItemId]` instead of `fetchQuestionMastery`. Weekly target: the suggested value is `plan.pacing.proposedWeeklyTarget`, still unset until chosen. A new "Your learning profile" block reuses `LearningGoalStep` in edit mode; saving triggers `profile_change`. Standard still hides Learning Goals (F-04 #37 / F-08 #17); the progress block is shown in all modes. | `RightPanel.tsx`, `liveProgressService.ts` | L-07 (client), L-20 |
| S-04 | Practice and Study entry gate (focus card) | The focus card pre-selects `plan.sessionPlan.focus` with a "Suggested for you" label. The learner must still confirm, and nothing persists before that (F-04 #46). Returning-onboarding counts come from engine statuses. | `FocusOnboardingCard.tsx`, `handler.ts` `buildModeOnboardingGate` / `loadModeProgressStats` | L-05 |
| S-05 | Question selection (all modes) | Every selection call in `handler.ts` (`selectPracticeQuestion`, `selectStudyQuestion`, `selectNextMockExamSelection` callers, session-start fallbacks) goes through `selectNextItem`. The handler builds the snapshot once per request (it already loads graded answers for these paths). | `handler.ts`, engine scheduler | L-06, L-08, L-09, L-10, L-11 |
| S-06 | Mock-exam review | After a completed exam, the transcript Lambda persists a `mock_exam_complete` snapshot. `createMockExamFeedback` fills `recommendedMode`, `recommendationReason`, `suggestions` and the new `recommendedChoice` from it, and `suggestedFocus` from `plan.sessionPlan.focus`. `FeedbackModal` highlights the recommended choice card with the "Recommended for you" pill and pre-fills focus only on "Use this focus" (F-04 #53). Saving a decision records `accepted` or `overridden`. | `handler.ts` (≈ 979–1175), `FeedbackModal.tsx`, `App.tsx` | L-01, L-02, L-03 |
| S-07 | Standard completion summary | Remove `recommendedMode` from `CompletionSummaryFacts` and the prompt line "Recommended next step". No recommendation in that bubble (F-04 #20). | `turn-interpreter.ts`, `handler.ts` | L-04 |
| S-08 | Welcome banner | The prompt receives `nextStep` (localized title and one reason sentence) as quoted data. It drops "recently missed questions (for suggesting today's focus)". Validator and fallback per §5.15. | `turn-interpreter.ts` `buildWelcomeBannerPrompt`, `handler.ts` banner branch, `types.ts` `WelcomeBannerContext` | L-12 |
| S-09 | Progress answers | Append the rendered next-step sentence after `answerProgressQuery` text, and include it in the Polly text. | `handler.ts` (≈ 530–660) | L-17 (augment) |
| S-10 | Daily report | Prompt v2 (no next steps). After generation, the server appends the "What to Practice Next" section rendered from the plan via `io/render.ts`: mode, focus category names, number of due items, and English practice when relevant. No readiness numbers. That Lambda persists a `session_end` snapshot. | `aggregateSession/reportFormat.ts`, `aggregateSession/handler.ts` | L-16 |

---

## 8. Shadow mode and rollout control

Env var `RECOMMENDATION_ENGINE_MODE` on the `transcript`, `aggregateSession` and `recommendation` functions (A-05):

| Value | Behavior |
|---|---|
| `off` | Legacy paths only. `/recommendations` returns `engineMode: 'off'` with a minimal plan, and the client hides engine surfaces. |
| `shadow` (first deployment) | Legacy behavior stays user-visible. In-process, the engine computes alongside every legacy decision and logs a **diff record**: `{engineVersion, surface, legacyChoice, engineChoice, agree}` with codes only, no ids beyond a hashed user id, no text. `/recommendations` works, but the client renders S-02, S-03 and S-06 engine UI only when `engineMode === 'on'`. |
| `on` | Engine paths are user-visible; legacy paths are not called. |

**Exit criteria from shadow to on**, reviewed by the owner:
- at least 7 days of shadow data;
- Standard and Study scheduling agreement = 100% under parity classification;
- no engine exceptions;
- p95 compute within SC-5;
- disagreements on the mode recommendation reviewed and explained.

**Rollback:** set `off`. No data migration is needed to roll back, because M1–M4 are additive.

---

## 9. Retirement and consolidation (Phase 6, destructive, approval A-07 per PR)

Only after the engine has run `on` in production for at least 14 days without rollback.

| PR | Removes | Precondition | Tests removed or changed (with approval) |
|---|---|---|---|
| PR-16a | L-01 `recommendLearningMode`, `recommendationReason`, `RECOMMENDATION_KEYS` and its `server-copy` keys; L-02 LLM keys in the feedback schema; L-03 inline focus computation and slug hack; L-05 and L-06 inline mastery code; L-21 duplicated format constants | S-04, S-05 and S-06 are live | `mode-onboarding.test.ts` cases for the 60% rule are replaced by engine policy tests |
| PR-16b | L-11 `selectNextQuestion`, `getNextSequentialQuestion`; old selector files (now thin re-exports) `turn/mock-exam-selector.ts`, `turn/topic-diversity.ts`, the selection parts of `turn/focus.ts` | S-05 live; parity tests green | `bank.test.ts` selection cases move to scheduler tests |
| PR-16c | L-13 `buildGreetingPrompt` / `generateGreeting`; L-14 `buildModeTransitionPrompt` / `generateModeTransition` (all dead) | none | the prompt tests for those functions in `turn-interpreter.prompts.test.ts` and `turn-interpreter.test.ts` |
| PR-16d | L-15 legacy free-text goal path (`resolveModeGoalResponse`, its prompt, the `else` branch in `handler.ts` ≈ 2158) | **30 consecutive days with zero `legacy_goal_path` log events** (logging added in PR-09) | related handler tests |
| PR-16e | L-18 client path state (`recommendedPathRef`, `setRecommendedPath`, `startRecommendedPath` wrapper), old welcome `learn` action builder; L-19 "Default" badge logic; unused `welcome.*` copy keys; old JPEG-in-SVG assets | S-01 and S-02 live | `useConversation.test.tsx` and `WelcomeModal.test.tsx` cases rewritten to the plan-based behavior |
| PR-17 | M5: drop view `question_mastery`; remove `fetchQuestionMastery` | S-03 live | `migrations.test.ts` view assertion (approval) |

**Consolidation guard** (lands in PR-16a, §11.6). From then on, CI fails if recommendation logic appears outside the engine folder.


---

## 10. Security, privacy and legal

- **Data minimization.** The profile stores **bands only** (§4.4): no exact age, dates of birth, green-card dates or interview dates.
  - The two most sensitive questions (filing window, age and residency) sit in the **optional** block, with a purpose line ("Make sure you study the right questions").
  - The profile editor (S-03) lets the learner change any answer or clear it (stored as null).
- **Boundaries.**
  - RLS is owner-only on every new table and column; snapshots are insert-only.
  - Account deletion cascades through the FKs; extend the existing `deleteAccount` tests to assert the new tables are emptied.
  - Every database call uses the user-scoped client, never the service role.
- **No profile data to the LLM.** Profile values and readiness numbers are never placed in Bedrock prompts. The LLM receives only localized next-step strings (§5.15).
- **Logging.** Log the engine version, trigger, duration, stage id, primary action type, the degraded flag and a hashed user id. Never log profile values, plan JSON, item text or transcripts (CONSTITUTION §1.6).
- **No legal advice.** The insight copy restates published USCIS rules, links to uscis.gov, and ends with "Check your USCIS notices for your situation". The existing educational disclaimer is shown wherever readiness appears.
- **Owner legal step (A-08).** Update the Privacy Policy module (new data categories: learning profile, filing window band, age and residency exception band; purpose: personalization; retention: until the learner clears it or deletes the account). Review the onboarding and insight copy. This needs a human; it is not an agent task.
- **Integrity.**
  - Events are validated against the referenced snapshot's action ids, and the unique index in M4 deduplicates them.
  - Snapshots are written only by server code paths.
  - The client can never post a plan.

---

## 11. Testing and evaluation

All tests run under `npm run verify`. Coverage thresholds in `vite.config.ts` are a ratchet: never lower them.

### 11.1 Unit tests (engine, `amplify/functions/shared/recommendation/__tests__/`)

| Module | Must prove |
|---|---|
| `examFormats` | the three formats in §5.2; `special_65_20` rejected when the asterisk count ≠ 20 |
| `pool` | the version-resolution order; focus filtering; jurisdiction counting |
| `evidence` | weight table cells; legacy detection; cram dampening; partial outcome |
| `itemModel` | prior blend at λ = 0, 0.5 and 1; posterior with positional recency; the half-life update for success (spaced and massed) and failure; recall decay at Δt = h (exactly 0.5); every status boundary; `lapsed` only after `mastered` |
| `readiness` | DP equals brute-force enumeration for random pools with N ≤ 14 (tolerance 1e-9); the mass identity `Σ F[n][c] = C(N,n)`; monotonicity (raising any p_i never lowers P); band ordering low ≤ P ≤ high; sufficiency rules; label thresholds; marginal gain ≥ 0 |
| `english` | exemptions; section statuses; speaking raise rule |
| `pacing` | each timeframe; countdown; workload; daily and weekly targets and clamps; every urgency state |
| `stages` | every entry and stay rule; upward moves need confirmation; downward moves are immediate; overlays |
| `policy` | every P-rule fires on its condition; priority ordering; urgency multipliers; Study→Practice conversion when behind; cooldown suppression and its escalation exceptions; choice respect; no-flip-flop |
| `onboardingTable` | every row and the post-modifier, as a table-driven test that **reads the production table**, never a copy |
| `explain` | every emitted code exists in all four locales |
| determinism | 100 seeded snapshots → identical JSON across two runs |

### 11.2 Parity tests (PR-08a)

- For 200 seeded learner histories, the new `scheduler/standard.ts` (fed the legacy classification) and `scheduler/study.ts` return exactly the item sequences of the current `selectNextMockExamSelection` and `selectFocusedStudyQuestion`.
- Practice parity holds for every non-review slot.
- These tests call the **legacy production functions**, which still exist until Phase 6. After retirement, the recorded sequences become frozen fixtures.

### 11.3 Golden personas

- Fixtures live in `__tests__/fixtures/personas/`: each is a snapshot JSON plus the expected `{ stage, primary.type, primary.params.mode, focus, top reason codes }` (Appendix D).
- They are pinned to `ENGINE_VERSION`. A version bump must update the goldens in the same PR, with an explanation in the change receipt.

### 11.4 Simulation eval (`eval/recommendation/`, script `npm run eval:recommendation`, A-06)

**Synthetic learners.** 200 learners × 60 simulated days, seeded. Each has:
- a hidden true knowledge per item;
- a learning gain per exposure that depends on mode (Study > Practice > Standard);
- true forgetting;
- a compliance probability (0.8) of following the primary action;
- daily availability.

**Policies compared:**
- **(a) Engine.**
- **(b) Legacy baseline.** It calls the legacy production selection and the 60% rule while they still exist. After retirement it's a frozen metrics file.

**Metrics:**
- median days until the true pass probability ≥ 0.90 (SC-6: engine ≤ baseline);
- unexplained primary-mode flips per 7 days (≤ 1);
- actions re-shown inside the cooldown (= 0);
- readiness Brier score against the true pass probability (target ≤ 0.08 in simulation; an assumption, validated in Phase 7);
- the share of learners stuck in one stage for more than 21 days with an active pace (report only).

The simulator lives in `eval/` and is not production code. It must not re-implement engine logic; it only calls `computePlan` and `selectNextItem`.

### 11.5 Contract, RLS, migration, integration and E2E

- **Contract.** `POST /recommendations`: 401 without or with a bad token; 400 for a bad action or unknown `actionId`; 200 shapes per §4.5; idempotent duplicate events; `history` limits. Follow the existing pattern in `amplify/functions/*/__tests__/handler.test.ts`.
- **Mock-exam feedback.** Old fields still present; `recommendedChoice` optional (update `apiClient.test.ts` and `mock-exam-routing.test.ts`).
- **RLS** (`tests/integration/`): a user can't read or insert another user's snapshot or event, can't update or delete snapshots, and can't write another user's M1 profile.
- **Migrations.** Extend `tests/integration/migrations.test.ts` for M1–M4 (constraints, cascades, trigger, RLS on) and later M5.
- **`gradedAnswers.roundtrip.test.ts`.** The new evidence columns are written for voice, text, hint, retry and re-ask turns.
- **E2E.** Onboarding (§6.8); next-step card apply and dismiss; right-panel progress block; mock-exam review highlight. All hermetic with network mocks.

### 11.6 Consolidation guard (`tests/governance/recommendation-consolidation.test.ts`)

Scan `src/**` and `amplify/functions/**`, excluding `amplify/functions/shared/recommendation/**` and all test folders. Fail on:
- the identifiers `recommendLearningMode`, `recommendedPathRef`, `setRecommendedPath`, `question_mastery`, `MASTERY_MIN_ATTEMPTS`, `selectNextQuestion`;
- the pattern of an inline attempts-and-accuracy mastery rule (`attempts >= 3 &&`, `> 0.85`);
- prompt text instructing a model to "suggest" a focus, goal, mode or next step.

Each pattern carries a one-line reason. New exceptions need owner approval.

### 11.7 Performance

A Node benchmark test asserts p95 ≤ 50 ms for `computePlan` with 5,000 evidence rows on the 128-item pool, including marginal gains, over 50 runs. It's marked as a perf test and runs in CI.

### 11.8 Post-launch calibration (Phase 7)

- From the snapshots, compare the readiness probability recorded **before** each completed mock exam with that exam's outcome.
- Report the Brier score and a 5-bin reliability table, monthly.
- Retune parameters (minor version) only from this evidence.

---

## 12. Delivery plan

Every PR carries the F-17 feature ID (plus the changed feature IDs), a red→green test, `npm run verify`, the change receipt, and docs updates. **Sizes:** S ≤ 300 changed lines, M ≤ 800, L ≤ 1,500 (split anything larger).

| Phase | PR | Scope | Approvals | Exit criteria |
|---|---|---|---|---|
| 0 Governance | PR-00 | Bank conformance to USCIS M-1778 (09/25) per AUDIT-BANK-01: add the missing official answers (Q41, Q48, Q63, Q126); star Q39; update the Q97 wording; official category ids; move changeable officials (Q30/38/39/57) to dynamic answers with an "as of" date; 8-category focus list for that version; conformance test against an official-list fixture; `npm run eval:civics`. | A-10, A-02 | conformance test and civics benchmark green |
| | PR-01 | ADR-0006 (context, decision, consequences, alternatives: transcript flag; client engine rejected for server authority). F-17 entry in `features.json` and `FEATURES.md` (status `active`). Commit this plan to `docs/plans/PLAN-REC-01.md`. | A-01 | governance check green |
| | PR-02 | Characterization tests pinning L-01…L-21 (selection sequences, mastery counts, feedback fields, banner prompt inputs, report sections). Proves Standard answers are in `graded_answers`. Pins the star counts after PR-00 (2008 = 20, 128-question = 20). | — | tests green on the unchanged code |
| 1 Data | PR-03 | M1 + types + `userSettingsService` mapping + RLS test | A-03 | `db:verify`, `docs:db:check` green |
| | PR-04 | M2 + evidence capture in `persistGradedAnswer` + session attempt and hint tracking | A-03 | round-trip test proves all four values |
| | PR-05 | M3 + M4 + RLS tests + `deleteAccount` cascade test | A-03 | RLS tests green |
| 2 Engine | PR-06 | Core A: `types`, `params`, `examFormats`, `bankAdapter`, `pool`, `evidence`, `itemModel`, `aggregate`, activity signals | — | §11.1 rows green |
| | PR-07 | Core B: `readiness`, `english`, `pacing`, `stages`, `policy`, `onboardingTable`, `explain`, goldens, perf | — | §11.1, 11.3, 11.7 green |
| | PR-08a | Schedulers + parity tests (no callers switched) | — | §11.2 green |
| | PR-08b | Simulation eval + `eval:recommendation` script | A-06 | SC-6 met, or a report explaining the gap → stop and ask |
| 3 Service | PR-09 | `io/*`, `recommendation` Lambda, route, env var, shadow diff logging in the transcript and aggregateSession Lambdas, `legacy_goal_path` logging, client API methods | A-04, A-05 | contract tests green; deploy with `shadow` |
| 4 Onboarding | PR-10 | Steps 1–2 UI, icons, artwork, copy (4 locales), a11y, the profile write path | A-02 (F-04 #1) | §6.8 tests and E2E green |
| | PR-11 | Step 3 + skip semantics + events | A-02 (F-04 #4, #5) | E2E green |
| 5 Surfaces | PR-12a | S-02 next-step card | A-02 | integration test SC-2 (partial) |
| | PR-12b | S-03 right panel progress + profile editor + weekly target suggestion | A-02 (F-08) | tests green |
| | PR-13 | S-05 scheduling switch + S-04 counts + 65/20 pool + Practice review slots | A-02, D-05, D-06, D-12, D-13 | parity and goldens green; F-04 invariants updated |
| | PR-14a | S-06 review modal + S-07 completion summary | A-02 | `eval:feedback` green |
| | PR-14b | S-08 welcome banner + S-09 progress answers + S-04 focus pre-fill | A-02 | prompt tests + fallback tests |
| | PR-15 | S-10 daily report (prompt v2) | A-02 (F-06) | `eval:reports` green |
| — | Ops | Owner switches `RECOMMENDATION_ENGINE_MODE` to `on` after the §8 exit criteria | owner | 14 days stable |
| 6 Retirement | PR-16a…e | §9 | A-07 each | consolidation guard green |
| | PR-17 | M5 contract migration | A-03, A-07 | migration tests green |
| | PR-18 | Docs (`ARCHITECTURE.md` new Lambda and engine; `TESTING.md` new eval; `FEATURES.md`); F-17 → `protected` | A-01 | `verify` green |
| 7 After launch | — | Calibration report (§11.8); parameter tuning (minor versions); optional `backfill_replay` job that replays `graded_answers` to create historical snapshots for existing learners; progress-timeline UI on `history` (separate feature); item-difficulty priors (separate ADR) | per item | — |

---

## 13. Decisions needed (owner)

When a decision is unanswered, the agent **stops** at the first PR that depends on it.

| ID | Question | Recommendation | Blocks |
|---|---|---|---|
| D-01 | New `recommendation` Lambda and route, or a flag on `/transcript`? | New Lambda (§4.3) | PR-09 |
| D-02 | Show readiness percentages to learners? | Yes, in the right panel only: label always; probability with band only when sufficient; disclaimer; never spoken or sent to the LLM | PR-12b |
| D-03 | Rename the user-facing "2020 · 128 questions" to "2025 civics test · 128 questions"? Internal ids stay `2020`. | Yes. It matches the official name since 2025-10-20. | PR-10 |
| D-04 | Mode when onboarding Step 2 is skipped or the plan can't load | Practice (hints and retries, gentlest default) | PR-11 |
| D-05 | Practice: interleave a review every 4th question (changes F-04 #50) or keep the strict lifetime pass? | Interleave | PR-13 |
| D-06 | Standard selection: keep the adaptive 20/80 mix, or use uniform random like the real test? | Keep 20/80 (practice value). Readiness uses the item model, so it isn't biased by the mix. | PR-13 |
| D-07 | ~~65/20 list mismatch~~ **Resolved (AUDIT-BANK-01):** the missing star is Q39. A human confirms against the uscis.gov original and checks the test-updates page (AUD-12). | Fix in PR-00 | PR-00 |
| D-08 | Timeframe day assumptions (21/60/120/90), or add an exact interview-date question later? | Keep the bands now; consider the date in a later questionnaire version | PR-07 |
| D-09 | Snapshot retention | Keep all (bounded by the dedupe rule; account deletion removes them) | PR-05 |
| D-10 | Legal review of the new questions, insight copy and Privacy Policy | Required before PR-10 merges | PR-10 |
| D-11 | Study ordering | Keep the bank order (parity) | PR-13 |
| D-12 | 65/20 Standard Interview: 10 questions, pass at 6 | Yes (USCIS format) | PR-13 |
| D-13 | Switch "mastered" to the engine definition (changes the counts learners see) | Yes, with release-note copy explaining the stricter definition | PR-13 |
| D-14 | Topic-diversity target for the 8 official categories of the 128-question list (today: at least 7 of 9) | At least 6 of 8; caps unchanged (no category more than 3 times, never more than 2 in a row) | PR-00 |
| D-15 | How to map stored focus selections that include "Geography" for the 128-question version | Map to both Symbols and Recent History (the two official homes of Q117–120), and show a one-time notice | PR-00 |
| D-16 | Keep lenient answers the 2025 list no longer prints (Q20 "Approves the federal budget"; shorter Q68 variants)? | Keep for grading; study screens show only official wording | PR-00 |

### 13.1 Owner answers (2026-11-28)

The owner answered all decisions and approved A-02 through A-10 (A-03 explicitly, for the migrations). A-01 remains scoped to PR-01; PR-18 needs its own approval. Recorded choices, including deviations from the recommendation above:

| ID | Owner answer |
|---|---|
| D-01 | New `recommendation` Lambda and `POST /recommendations`; engine core shared in-process. A-04 and A-05 approved. |
| D-02 | **No readiness display at all.** The right panel shows no readiness label, probability or band. The engine may still compute readiness internally for recommendations. |
| D-03 | Yes — user-facing "2025 civics test · 128 questions"; internal id stays `2020`. |
| D-04 | **Always Standard** when onboarding is skipped or the plan cannot load. Overrides the engine-mode/Practice fallback above. |
| D-05 | **Keep the strict lifetime pass**; no interleaved Practice review slots. F-04 #50 stays unchanged. |
| D-06 | Keep the adaptive 20% mastered-review / 80% new-and-weak Standard mix with topic diversity and exam-id seeding. |
| D-07 | Already resolved by AUDIT-BANK-01 (Q39); AUD-12 human verification remains open. |
| D-08 | Keep the 21 / 60 / 120 / 90 day bands; consider an exact interview-date question in a later questionnaire version. |
| D-09 | Keep all snapshots, bounded by the dedupe rule; account deletion removes them. |
| D-10 | **Defer legal review until after PR-10 merges.** Overrides the "required before PR-10" gate; the human review (A-08) is still outstanding. |
| D-11 | Keep bank order for Study (exact parity). |
| D-12 | Yes — 65/20 Standard Interview asks 10 questions and passes at 6. |
| D-13 | Yes — switch "mastered" to the engine definition, with release-note copy explaining the stricter definition. |
| D-14 | Done (at least 6 of 8; caps unchanged). |
| D-15 | Done (Geography maps to Symbols and Recent History with a one-time notice). |
| D-16 | Done (keep lenient answers for grading; official wording only on study screens). |

Deviations that change protected behavior or prompts must be applied in the PR that owns them: D-02 in PR-12b, D-04 in PR-11, D-05 in PR-13, D-10 before PR-10 merges. The registry/spec deltas in §3 must be amended in those PRs to match these answers.

---

## 14. Risks and mitigations

| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| Unintended change to protected behavior | Medium / high | Characterization tests (PR-02), parity tests, shadow mode, approvals per delta |
| Learners over-trust the readiness % | Medium / high | Thresholds, bands, disclaimer, never spoken, the "practice estimate" wording |
| Wrong question-bank data | **Confirmed** / high (official answers graded wrong) | PR-00 corrects it; a conformance test prevents regressions; the engine refuses an invalid 65/20 list |
| Legal exposure from the exception copy | Low / high | Verified sources, general-rules wording, legal review (A-08, D-10) |
| `handler.ts` regressions | Medium / high | Additive edits, characterization tests, one surface per PR |
| LLM drifts back into recommending | Medium / medium | Prompt rules, validators, deterministic fallbacks, consolidation guard |
| Nagging or flip-flopping | Medium / medium | Cooldowns, choice respect, hysteresis, the SC-6 simulation metric |
| Parameters are wrong | High at first / medium | Single `params.ts`, simulation eval, post-launch calibration with minor-version retunes |
| Performance at scale | Low / medium | O(N·n²) DP, the 5,000-row cap, perf test, one snapshot build per request |
| Missing translations | Medium / medium | Key-presence test, the four-locale rule, native review |

---

## Appendix A — Parameters (`params.ts`, `reco-1.0.0`)

Every value is an **initial assumption**, to be validated by the simulation eval (§11.4) and post-launch calibration (§11.8).

| Name | Value | Purpose |
|---|---|---|
| `EVIDENCE_WEIGHT` | table in §5.3 | strength of each kind of evidence |
| `CRAM_WINDOW_MIN` / `CRAM_FACTOR` | 15 / 0.5 | dampen repeated same-session attempts |
| `PRIOR_MEAN` | 0.10 / 0.35 / 0.60 / 0.80 / missing 0.30 | self-rating → prior knowledge |
| `PRIOR_STRENGTH` | 2 | prior counts as about two observations |
| `PRIOR_BLEND_ITEMS` | 30 | items seen before measured priors fully replace self-report |
| `RECENCY_DECAY` | 0.85 | newer evidence counts more |
| `H_FIRST` / `H_MIN` / `H_MAX` | 2 / 0.5 / 180 days | memory half-life bounds |
| `SPACED_RATIO` / `SPACED_GAIN` / `MASSED_GAIN` | 0.5 / 1.2 / 0.2 | spaced versus massed reinforcement |
| `LAPSE_FACTOR` | 0.35 | half-life cut on a miss |
| `RECALL_FLOOR` | 0.40 | knowledge never fully decays |
| `P_MIN` / `P_MAX` | 0.02 / 0.98 | probability clamps |
| `RETENTION_TARGET` | 0.85 | due-date threshold |
| `MASTERED_P` / `MASTERED_UNASSISTED` / distinct days | 0.85 / 2 / 2 | mastered |
| `SOLID_P` / `SHAKY_P` / `LAPSE_THRESHOLD` | 0.70 / 0.40 / 0.60 | statuses |
| `CALIBRATION_MIN_ITEMS` / `CALIBRATION_GAP` | 20 / 0.25 | self-rating alignment |
| `Z` | 1.0 | readiness band width |
| `READY_MIN_ITEMS` / `READY_MIN_SHARE` / 65/20 minimum | 15 / 0.25 / 10 | readiness sufficiency |
| readiness labels | 0.90 / 0.70 / 0.40 | ready / on track / building |
| `GAIN_TARGET` / unseen gain candidates | 0.90 / 40 | marginal gain |
| `ENGLISH_WINDOW` | 6 | English attempts considered |
| voice friction | window 50, minimum 30, rate < 0.10 | speaking raise |
| `TIMEFRAME_DAYS` | 21 / 60 / 120 / 90 | timeline assumptions (D-08) |
| `NEW_ITEM_ANSWERS` / `WEAK_ITEM_ANSWERS` | 3.0 / 2.0 | workload |
| `STUDY_DAYS_PER_WEEK` | 5 | pacing |
| `DAILY_MIN` / `DAILY_MAX` | 5 / 40 | daily target clamps |
| `DEFAULT_WEEKLY_TARGET` | 20 | when there's no timeframe (F-08) |
| `BUFFER_DAYS` | 7 | behind-schedule buffer |
| stage thresholds | coverage 0.40; rehearsing 0.60 (0.50 for build_confidence) stay 0.50; ready 0.90 stay 0.82; mock recency 14 days | §5.11 |
| `BREAK_DAYS` / final week | 7 / 7 | overlays |
| P-10 staleness / P-60 / P-70 | 14 days / 3 active days or 40 answers (confidence: 2 / 30) / 7 days | policy |
| urgency multipliers | behind 1.15, final week 1.25, relaxed 0.95 | priority |
| `COOLDOWN_HOURS` / choice respect / user-focus recency | 72 / 3 days / 7 days | anti-nagging |
| `REVIEW_SLOT_EVERY` | 4 | Practice review interleave |
| `MAX_EVIDENCE_ROWS` / item queue maximum | 5,000 / 40 | bounds |
| session plan | table in §5.12.3 | question counts and mixes |

## Appendix B — Reason codes

Keys: `recommendation.reason.<CODE>`.

| Code | Meaning (en copy owner-written) | Params |
|---|---|---|
| `PROFILE_NEW_TO_CIVICS` / `PROFILE_KNOWS_SOME` / `PROFILE_KNOWS_MOST` / `PROFILE_KNOWS_NEARLY_ALL` | day-zero knowledge | — |
| `PROFILE_INCOMPLETE` | Step 2 skipped | — |
| `GOAL_LEARN` / `GOAL_CALM` / `GOAL_ENGLISH` / `GOAL_INTERVIEW` | motivation context | — |
| `TIMEFRAME_URGENT` / `TIMEFRAME_STEADY` / `TIMEFRAME_RELAXED` / `TIMEFRAME_AWAITING_NOTICE` / `TIMEFRAME_PASSED` | timeline | `timeframe` |
| `COVERAGE_LOW` | few questions seen yet | `seen`, `poolSize` |
| `CATEGORY_NEW` / `CATEGORY_WEAK` | focus reason | `categoryIds` |
| `ITEMS_DUE` / `ITEMS_LAPSED` | review reason | `count` |
| `READINESS_BUILDING` / `READINESS_ON_TRACK` / `READINESS_READY` | stage context (no numbers) | — |
| `MOCK_DUE` / `MOCK_IN_PROGRESS` / `MOCK_PASSED_RECENTLY` / `MOCK_BELOW_THRESHOLD_RECENTLY` | mock context | — |
| `BREAK_RETURN` / `FINAL_WEEK` / `BEHIND_SCHEDULE` / `PACE_SUGGESTION` | pacing | `days`, `suggestedWeeklyTarget` |
| `ENGLISH_EXEMPT` / `ENGLISH_NOT_ASSESSED` / `ENGLISH_NEEDS_WORK` / `ENGLISH_SPEAKING_PRACTICE` / `ENGLISH_SUPPORT` | English | `section` |
| `SPECIAL_CONSIDERATION_65_20` / `SPECIAL_LIST_UNAVAILABLE` | 65/20 | — |
| `STATE_MISSING` / `TEST_VERSION_UNSURE` | data gaps | `dependentItems` |
| `SELF_RATING_HIGHER` / `SELF_RATING_LOWER` | calibration (gentle wording) | — |
| `USER_CHOICE_RESPECTED` / `USER_FOCUS_RESPECTED` | anti-nagging | `mode` |

## Appendix C — Action catalog

Keys: `recommendation.action.<type>.{title,cta}`.

| Type | Params | What the CTA does | Dismissible |
|---|---|---|---|
| `start_mode` | `mode`, `focusCategoryIds`, `allFocusAreas`, `questionCount` | `applyRecommendedAction`: switch mode, then submit the focus (Practice/Study gate still asks for confirmation) | yes |
| `review_due` | `mode: practice`, `questionCount` | starts Practice with a review-first queue | yes |
| `take_mock_interview` | `includeEnglish` | starts a new Standard Interview | yes |
| `resume_mock_interview` | `examId` | resumes the interview | no |
| `practice_english` | `section` | starts a Standard Interview with English simulation enabled (asks to enable it if off) | yes |
| `set_location_state` | — | opens the state setting | yes |
| `confirm_test_version` | — | opens the Question Bank version setting with the filing-date helper | yes |
| `set_weekly_target` | `suggestedWeeklyTarget` | opens Learning Goals with the value pre-filled (unsaved) | yes |
| `update_interview_timeframe` | — | opens the profile editor at question 2 | yes |
| `complete_learning_profile` | — | opens the profile editor | yes |
| `special_list_unavailable` | — | informational | no |

## Appendix D — Golden personas

Each persona's evidence is synthetic and seeded. "Day 0" means no graded answers.

| ID | Profile (motivation · timeframe · civics · English · filing · exception) | Evidence | Expected primary | Key reasons |
|---|---|---|---|---|
| PX-01 | pass · 1–3 mo · some · conversational · on/after · none | day 0, state missing | `start_mode` practice, all areas; secondary `set_location_state` | `PROFILE_KNOWS_SOME`, `TIMEFRAME_STEADY` |
| PX-02 | pass · within 1 mo · almost none · slow/simple · on/after · none | day 0 | `start_mode` practice | `PROFILE_NEW_TO_CIVICS`, `TIMEFRAME_URGENT` |
| PX-03 | learn · over 3 mo · some · fluent · not filed · none | day 0 | `start_mode` study | `PROFILE_KNOWS_SOME`, `GOAL_LEARN` |
| PX-04 | confidence · 1–3 mo · most · conversational · on/after · none | day 0 | `start_mode` standard | `PROFILE_KNOWS_MOST`, `GOAL_CALM` |
| PX-05 | pass · 1–3 mo · nearly all · just starting · on/after · none | day 0 | `start_mode` practice (post-modifier) | `PROFILE_KNOWS_NEARLY_ALL`, `ENGLISH_SUPPORT` |
| PX-06a | pass · 1–3 mo · most · conversational · before · 65/20 | day 0 (2008 list valid) | `start_mode` standard; format `special_65_20` (10 / 6) | `SPECIAL_CONSIDERATION_65_20` |
| PX-06b | same, filing on/after | day 0 (2020 list invalid) | `start_mode` practice; secondary `special_list_unavailable` | `SPECIAL_LIST_UNAVAILABLE` |
| PX-07 | skipped Step 2 | day 0 | `start_mode` practice; secondary `complete_learning_profile` | `PROFILE_INCOMPLETE` |
| PX-08 | pass · 1–3 mo · some · conversational · unsure · none | day 0 | `start_mode` practice; secondary `confirm_test_version` | `TEST_VERSION_UNSURE` |
| PX-09 | PX-01 profile | 120 answers, last activity 21 days ago | `review_due` (10) | `BREAK_RETURN`, `ITEMS_DUE` |
| PX-10 | self nearly all | 40 first attempts at 35% correct | `start_mode` practice, top-gain focus | `SELF_RATING_HIGHER`, `CATEGORY_WEAK` |
| PX-11 | PX-01 profile | R ≥ 0.90, mock passed 3 days ago | `review_due` (maintenance) | `READINESS_READY`, `MOCK_PASSED_RECENTLY` |
| PX-12 | within 1 mo, answered 16 days ago | building; no mock in 24 h | `take_mock_interview` | `FINAL_WEEK` |
| PX-13 | any | Standard Interview in progress | `resume_mock_interview` | `MOCK_IN_PROGRESS` |
| PX-14 | PX-01 profile, English required | building; reading `needs_work` | `start_mode` practice; secondary `practice_english` | `READINESS_BUILDING`, `ENGLISH_NEEDS_WORK` |

## Appendix E — Files touched (index)

- **New:**
  - `amplify/functions/shared/recommendation/**`
  - `amplify/functions/recommendation/{handler.ts, resource.ts, __tests__/}`
  - `src/components/onboarding/**`
  - `src/assets/onboarding/**`
  - `eval/recommendation/**`
  - `tests/governance/recommendation-consolidation.test.ts`
  - four migrations M1–M4, later M5
  - `docs/adr/0006-unified-recommendation-engine.md`
  - `docs/plans/PLAN-REC-01.md`, `docs/plans/AUDIT-BANK-01.md`
- **Changed:**
  - backend: `amplify/backend.ts`; `amplify/functions/{transcript,aggregateSession}/resource.ts`; `amplify/functions/transcript/handler.ts`; `turn/{turn-interpreter.ts, server-copy.ts, mode-onboarding.ts, focus.ts, bank.ts, types.ts}`; `aggregateSession/{handler.ts, reportFormat.ts}`
  - client: `src/components/{WelcomeModal, RightPanel, FeedbackModal, FocusOnboardingCard}.tsx`; `src/hooks/useConversation.ts`; `src/App.tsx`; `src/context/conversationContextTypes.ts`; `src/services/{apiClient, userSettingsService, liveProgressService, chatPersistenceService}.ts`; `src/types/settings.ts`; `src/i18n/locales/*/{common,conversation}.json`
  - governance and docs: `docs/{features.json, FEATURES.md, ARCHITECTURE.md, TESTING.md}`; `package.json` (script)
- **Removed (Phase 6):** listed in §9.

## Appendix F — Sources for the official rules (verified 2026-11-28)

- Federal Register, *Notice of Implementation of 2025 Naturalization Civics Test*, 90 FR 45047 (2025-09-18): the 2025 test applies to applications filed on or after 2025-10-20. https://www.federalregister.gov/documents/2025/09/18/2025-18050/notice-of-implementation-of-2025-naturalization-civics-test
- USCIS Policy Alert PA-2025-24 (2025-10-20): administers the 2025 test for filings on or after 2025-10-20 and retains the 60% passing score. https://assets.aila.org/files/ab17cc26-aba7-4739-b133-399c882761bc/25102104.pdf
- USCIS, *Exceptions & Accommodations*: 50/20 and 55/15 English exceptions; civics still required, in the native language. https://uscis.gov/us-citizenship/citizenship-through-naturalization/exceptions-and-accommodations
- USCIS, *Civics Questions and Answers for the 65/20 Special Consideration* (2020 version): study the 20 asterisk questions; asked 10; exempt from English; test in the language of choice. https://uscis.gov/citizenship-resource-center/civics-test-2020-version/civics-questions-and-answers-for-the-6520-special-consideration
- Test formats (2008: 10 of 100, 6 to pass; 2025: 20 of 128, 12 to pass) also match F-04 invariant 32 in this repository.

Re-verify these sources before release (D-10). Immigration rules change.

## Appendix G — Glossary

| Term | Meaning |
|---|---|
| **Item** | One civics question in a bank |
| **Pool** | The items that can appear in the learner's official test (full bank or 65/20 list) |
| **Evidence** | One weighted graded answer |
| **pKnow** | The engine's current probability that the learner would answer the item correctly unaided |
| **Readiness** | The exact probability of passing the official format, given each item's pKnow |
| **Stage** | The learner's phase (§5.11) |
| **Action** | One recommended thing to do (Appendix C) |
| **Plan** | The full engine output (§4.6) |
| **Snapshot** | A persisted plan, used for progress history |
| **Shadow mode** | The engine computes and logs alongside legacy behavior without being user-visible |
