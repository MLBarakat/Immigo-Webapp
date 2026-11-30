# PLAN-REC-01: PR sequence, revision 1.2 (re-cut)

Prepared 2026-11-28. **Replaces section 12 (delivery plan) of PLAN-REC-01 rev 1.1.** Everything else in the plan is unchanged: scope, engine specification, data model, approvals (section 0.3) and decisions (section 13).

## 1. Why re-cut

Rev 1.1 lists 26 remaining PRs. Several touch the same files, the same approval and the same domain, so each costs a full review cycle without reducing risk. This revision groups them into **17 PRs**.

Rules it must satisfy (from `docs/CHANGE_POLICY.md`):
- **One feature per PR.** Every PR here belongs to feature F-17.
- **Reviewable in one sitting.** Proxy used here: at most about 1,500 changed lines, **not counting** generated files (`src/types` from Supabase, `npm run docs:db` output), lockfiles, fixture or golden JSON, and locale files. If a PR measures over that, split at the "seam" named in the table. State the measured size in the change receipt.
- **Characterization-test PR first** before any refactor of protected code.
- **Protected paths and protected behavior need explicit approval** before editing. The approvals in plan section 0.3 still apply; each is listed against its PR below.

## 2. The sequence

Each PR keeps its own red-before-green test, change receipt and `npm run verify` output. In every receipt, name the rev 1.1 PR ids it covers.

| New PR | Replaces (rev 1.1) | Contents | Approvals needed first | Split seam if over the limit |
|---|---|---|---|---|
| **PR-A** | PR-00b | Fix PR-00's defects: replace the scrambled design folder with the checksummed pack; correct provenance wording in the bank `source` and the fixture; revert unrelated lockfile changes; add the known-gap test for the 24 optional-word variants. No grading change. | Owner message (data-file metadata only) | none (small) |
| **PR-B** | PR-01 + PR-02 | ADR-0006; F-17 in `docs/features.json` and `docs/FEATURES.md`; commit this sequence; characterization tests pinning legacy items L-01 to L-21 on the unchanged code. **No runtime change.** | A-01 | governance docs vs tests |
| **PR-C** | PR-04 | Migration M2 (evidence columns) and evidence capture in `persistGradedAnswer`, plus per-session attempt and hint tracking. **Goes first among data PRs: every day without it loses assistance and retry evidence the engine needs.** | A-03 | none |
| **PR-D** | PR-03 + PR-05 | Migrations M1 (profile columns), M3 (snapshots), M4 (events); types; `userSettingsService` mapping; RLS tests; account-deletion cascade tests; docs regeneration. **Schema only, no behavior change.** | A-03 | M1 vs M3 and M4 |
| **PR-E1** | PR-06 + readiness part of PR-07 | Engine model: types, params, exam formats, bank adapter, pool, evidence, item model, aggregates, activity signals, exact readiness DP with band, sufficiency and marginal gain. Pure code in the new folder. | none | model vs readiness |
| **PR-E2** | rest of PR-07 | English, pacing, stages, policy, onboarding table, explanations with reason and action catalogs, golden personas, performance test. | none | policy vs English and pacing |
| **PR-E3** | PR-08a + PR-08b | Schedulers (Standard, Practice, Study, diversity) moved with parity tests; simulation eval and the `eval:recommendation` script. | A-06 | schedulers vs simulation |
| **PR-F** | PR-09 | `io/*`; `recommendation` Lambda and route; `RECOMMENDATION_ENGINE_MODE`; shadow diff logging; `legacy_goal_path` logging; client API methods. **Deploy in `shadow`. This starts the calendar clocks in section 4.** | A-04, A-05 | none |
| **PR-G1** | first half of PR-10 | Onboarding building blocks, **not wired**: 31 icon components and shared option config, processed artwork, i18n keys in four locales, layout shell and question components with unit tests. New files only. | none (copy legal review D-10 must finish before PR-G2) | none |
| **PR-G2** | rest of PR-10 + PR-11 | Wire the three-step flow into `WelcomeModal` and `App`: profile persistence, plan fetch, events, skip semantics, E2E. | A-02 (F-04 #1, #4, #5), A-08 and D-10 | steps 1 and 2 vs step 3; keep the new flow disabled until both land |
| **PR-H** | PR-13 | Switch all question selection to the engine schedulers; mastered, practiced and unseen counts; 65/20 pool; Practice review slots. **Stays alone.** | A-02, D-05, D-06, D-12, D-13 | none |
| **PR-I** | PR-12a + PR-12b | Client surfaces: next-step card; right-panel progress block, profile editor and weekly-target suggestion. | A-02 (F-08) | card vs panel |
| **PR-J** | PR-14a + PR-14b | Transcript Lambda "engine decides, the AI phrases": mock-exam review fields, completion summary, welcome banner, progress-answer next step, focus pre-fill. | A-02 | exam surfaces vs banner and progress |
| **PR-K** | PR-15 | Daily report prompt v2 and the server-rendered "What to Practice Next". May be folded into PR-J **only if** the combined size is under the limit. | A-02 (F-06) | none |
| **PR-R1** | PR-16a + 16b + 16c | Retire server-side legacy: the 60% rule, inline mastery and focus code, old selectors, dead prompts; add the consolidation guard. | A-07 | rules and mastery vs selectors and dead prompts |
| **PR-R2** | PR-16e + PR-17 | Retire client legacy (`recommendedPathRef` path, old welcome copy and assets); migration M5 drops `question_mastery`. | A-07, A-03 | client vs M5 |
| **PR-R3** | PR-16d + PR-18 | Retire the legacy free-text goal path (only after 30 days of zero `legacy_goal_path` events); update `ARCHITECTURE.md`, `TESTING.md`, `FEATURES.md`; F-17 becomes `protected`. | A-07, A-01 | none |

## 3. What must never be combined

1. **PR-B's tests with any behavior change.** The policy requires the characterization PR first.
2. **Two PRs that edit `transcript/handler.ts`.** The handler PRs are C, F, H, J and R1. Each is reviewed alone.
3. **Retirement PRs (R1 to R3) with build PRs.** They are destructive and need A-07 each.
4. **Migrations with unrelated features.** Expand migrations live only in C and D; the contract migration only in R2.
5. **PR-H with anything.** It changes protected selection behavior (F-04 #39, #50) and needs its parity tests green by itself.
6. **Engine code with Lambda wiring.** E1 to E3 stay pure and unwired so they can be tested without deployment.

## 4. Calendar gates, the real critical path

PR count is not the bottleneck; these waits are.

| Gate | Starts when | Length | Blocks |
|---|---|---|---|
| Shadow soak | PR-F deployed in `shadow` | at least 7 days | switching to `on` |
| `on` soak | engine switched to `on` | at least 14 days | PR-R1, PR-R2 |
| Legacy goal path | PR-F ships its logging | 30 days with zero events | PR-R3 |

The final PR cannot land sooner than **30 days after PR-F**. So ship PR-F as early as possible, and build PR-G1, PR-G2, PR-H, PR-I, PR-J and PR-K **during** the soak.

Recommended order: A, B, C, D, E1, E2, E3, F, then G1, H, I, J, K, G2 in any order while shadow runs; switch to `on` after the exit criteria in plan section 8; then R1 and R2; then R3 when its gate is met.

## 5. Approvals to give up front, per PR

Give each approval when its PR is about to start, not in bulk: A-01 for PR-B, A-03 for PR-C and PR-D, A-06 for PR-E3, A-04 and A-05 for PR-F, A-02 with its decisions for PR-G2, H, I, J and K, A-07 for each retirement PR. Legal review (A-08, D-10) must finish before PR-G2 merges.

## 6. Instruction for the agent (paste this)

```text
Read AGENTS.md, docs/CHANGE_POLICY.md, docs/plans/PLAN-REC-01.md and
docs/plans/PR-SEQUENCE-REV-1.2.md.

PR-SEQUENCE-REV-1.2 replaces section 12 of the plan. Follow its table and
order exactly: PR-A, PR-B, PR-C, PR-D, PR-E1, PR-E2, PR-E3, PR-F, then
PR-G1, PR-H, PR-I, PR-J, PR-K, PR-G2, then the retirement PRs.

Rules:
- One PR at a time, branched from the latest main. After each PR, stop and
  wait for my confirmation before starting the next.
- A combined PR must stay reviewable in one sitting: about 1,500 changed
  lines, not counting generated files, lockfiles, fixtures, goldens and
  locale files. Measure it. If it is over, split at the seam named in the
  table and tell me. Never merge PRs to save time.
- Never combine the items listed in section 3 of the sequence document.
- Every PR needs a red-before-green test, a change receipt that names the
  rev 1.1 PR ids it covers, the full `npm run verify` output (say plainly
  if the database tests could not run), and the list of files changed.
- Edit protected paths and protected behavior only after I give the approval
  named against that PR. If it is missing, stop and ask.
- Do not claim anything you did not run.

Start with PR-A and PR-B. They are docs, tests and metadata only.
```
