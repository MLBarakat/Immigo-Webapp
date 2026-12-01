# ADR 0006 — Unified Recommendation Engine

- **Status:** Accepted; D-01 deployment shape resolved in PR-F
- **Date:** 2026-11-28
- **Deciders:** ImmiGO product owner (A-01), implementation agent
- **Spec:** `docs/plans/PLAN-REC-01.md` (revision 1.1), feature F-17

## Context

Recommendations are currently produced in several places: mode onboarding, the
mock-exam selector and review response, the focus/prefill path, the next-step
card, the right panel, and the daily report prompt. Each path reads a different
slice of state and applies its own rules, so surfaces can disagree, the rules
are hard to explain, and a change must be repeated in several files.

Growth needs one place that can answer, for a given learner at a given time:
which mode, which focus, which next question, which next action, how much work
is due, and how ready the learner is. Those answers must be reproducible for a
reviewer, auditable after the fact, and consistent with civics grading.

## Decision

There will be one engine module, `amplify/functions/shared/recommendation/`,
as the single producer of recommendations (G-2, SC-1). It returns a
`RecommendationPlan`: plain data with i18n keys plus params for every
user-facing string. The same profile, evidence, injected `now`, and engine
version always produce the same plan (G-4, SC-3).

The engine is server-authoritative:

- It reads graded answers; it never grades. Grading stays with F-05 (ADR 0003).
- It reads owner-scoped Supabase data through the user context; it never uses
  the service role for learner data.
- Every protected endpoint validates the bearer token before doing work (F-13).
- The client may render a plan and send an action event, but may not compute,
  modify, or override a recommendation.

Profile answers are stored as bands, not exact dates or ages (M1). A plan is
persisted as a versioned snapshot so progress history exists from day one
(G-5). Legacy recommendation code is not deleted in the same change: it runs
alongside the engine in `shadow` mode, then is retired only after parity, the
§8 exit criteria, and explicit approval (G-3).

D-01 is **resolved in PR-F**: the deployment shape is a dedicated
`recommendation` Lambda and `POST /recommendations`, following the
one-Lambda-per-domain rule (ADR 0001). The engine core remains a shared,
in-process module invoked by that Lambda and by the privacy-safe shadow hooks
in `transcript` and `aggregateSession`; no service-role client is used for
learner data. `RECOMMENDATION_ENGINE_MODE` (`off` / `shadow` / `on`) gates
user-visible behavior. PR-F deploys in `shadow`: the legacy choice is still
what the learner sees, and the diff log carries only codes plus a hashed user
id. Switching to `on` needs the §8 exit review.

## Consequences

- Adding or changing a recommendation requires a change in one module plus a
  deterministic test and, where user-visible, a spec delta and approval.
- Characterization tests (PR-02) and parity tests protect every legacy path
  before it switches to the engine.
- Snapshot writes must be deduplicated and immutable; events are append-only
  and owner-scoped.
- Reason codes and action types are contracts; renaming them breaks saved
  plans and history.
- A model is not trusted for numeric scores, verdicts, or readiness. It may
  only render qualitative prose under the report and feedback contracts.
- Parity work is additive until the owner moves the mode flag to `on`; old
  clients keep working through the transition.
- Deleting legacy paths needs its own approval (Phase 6), so feature F-17
  stays `active` until PR-18 moves it to `protected`.

## Alternatives considered

- **A flag on `POST /transcript` only.** Rejected when D-01 was resolved: it
  keeps two domains in one Lambda and makes the engine read path depend on a
  turn request. The existing `welcomeBanner` flag remains a precedent for
  additive request flags, not for the engine deployment shape.
- **A client-side engine.** Rejected. It would need learner data in the
  browser, could be manipulated, and could not produce an auditable snapshot
  shared across devices. It also conflicts with ADR 0003 (server-authoritative
  grading) and the RLS boundary (ADR 0002).
- **A model-only recommender.** Rejected. Free-form model output cannot
  satisfy SC-3 determinism or the explainability requirement, and it must not
  decide correctness or numeric readiness.
- **Per-surface rules with a shared helper.** Rejected. This is close to the
  current state and does not give one auditable plan per learner.

## Enforcement

- `tests/governance/recommendation-consolidation.test.ts` (later PR) fails on
  recommendation logic outside the engine module.
- `eval/recommendation/` (later PR) runs determinism, golden and simulation
  checks before any flag change.
- `docs/features.json` and `docs/FEATURES.md` F-17 record the invariants and
  the test map. F-17 is registered as `active` in PR-01; PR-02 adds the
  characterization baseline and later PRs extend it.

## Amendment (2026-11-30): legacy retired, engine on by default

The owner directed that the legacy recommendation code be deleted and the engine be the only
path, so the staged rollout described in the Decision section was not run. What changed:

- `shadow` mode and its diff logging are removed. `RECOMMENDATION_ENGINE_MODE` now has two
  values: unset or `on` (default) and `off`, a kill switch that returns an empty plan, persists
  nothing and hides the recommendation surfaces. It never re-enables a legacy recommender.
- The legacy free-text goal path, the client-held recommended path and the `question_mastery`
  view (dropped by migration M5) are deleted. The first-run flow is a single three-step wizard
  with no capability branch.
- Residual risk: no production soak data exists. The kill switch and the neutral fallbacks are
  the mitigation; the original shadow exit criteria were not met and are intentionally waived.
