# R0 change receipt — make dev green and honest (iteration 38 remediation)

Date: 2026-12-08
Code under test: commit `b054a66` on `dev` (this receipt is a docs-only follow-up commit).
Starting dev SHA: `debbee987606eb3d4cd1cf48e19422ac01f62c33`.
Plan: `docs/plans/ImmiGO_Iteration_38_Remediation_Plan.md` §2 R0.
Stacked on: R1 commit `4823132` (local, not yet merged). R0 is the second commit above it.

Feature ID: none. R0 is remediation: reverts plus records. No new behavior.

## Behavior change

Reverts to iteration 37 (`54e050a`), no new behavior:
- `src/components/onboarding/LearningGoalStep.tsx`
- `src/components/onboarding/ProfileQuestion.tsx` (deleted; iteration-38 stub)
- `src/components/cards/DailyBriefCard.tsx`
- `src/components/analytics/CategoryMastery.tsx` and `__tests__/CategoryMastery.test.tsx`
- `src/hooks/useConversation.ts` (catch-up effect and Standard 10-answer trigger, D-12)
- `src/services/mockExamService.ts` (`getLatestCompleted`, used only by the catch-up)
- `src/components/RightPanel.tsx` (all iteration-38 hunks, see below)
- `src/components/LeftPanel.tsx`
- `src/i18n/locales/{en-US,es-ES,fr-FR,ar-SA}/conversation.json` (all four together, for parity)

RightPanel hunks, all reverted (none kept):
1. `logger` import: reverted (used only by the reverted stub).
2. `focusFromRecommendedAction` import: reverted.
3. `isRequestInFlight` moved: reverted to original position.
4. `handleApplyRecommendedAction` stub: reverted. It reported success without starting a session.
5. Legacy passthrough comments: reverted.
6. `onClick` now calls `handleApplyRecommendedAction`: reverted to `onApplyRecommendedAction`.

Kept from iteration 38: `src/hooks/useDailyBrief.ts` and `src/services/liveProgressService.ts` (test-version scoping, additive), `src/components/__tests__/ViewportAndInput.test.tsx` z-token update (popover 55 < modal 60).

Other R0 changes:
- `package-lock.json` regenerated with `npm install --package-lock-only` (owner-approved). 73 transitive entries, no version changes, no removals, `package.json` unchanged.
- `docs/features.json` and `docs/FEATURES.md` reverted to iteration-37 text (owner approved features.json; FEATURES.md reverted with it, owner to confirm).
- `docs/adr/0009-workspace-panel-foundation.md`: status corrected to "Partially implemented"; the verification table lists only checked items.
- `docs/receipts/2026-12-08-CHANGE_RECEIPT-CategoryMastery.md`: archived from the root `CHANGE_RECEIPT.md`.
- `docs/receipts/2026-12-07-E1-CHANGE-RECEIPT.md`: archived from the root `E1-CHANGE-RECEIPT.md`.
- `.github/pull_request_template.md`: added, documentation checkbox only.

## Files changed (R0 commit)

`package-lock.json`, `.github/pull_request_template.md`, `docs/adr/0009-workspace-panel-foundation.md`, `docs/features.json`, `docs/FEATURES.md`, `docs/receipts/*` (2 renames), `src/components/RightPanel.tsx`, `src/components/LeftPanel.tsx`, `src/components/analytics/CategoryMastery.tsx`, `src/components/analytics/__tests__/CategoryMastery.test.tsx`, `src/components/cards/DailyBriefCard.tsx`, `src/components/onboarding/LearningGoalStep.tsx`, `src/components/onboarding/ProfileQuestion.tsx` (deleted), `src/hooks/useConversation.ts`, `src/services/mockExamService.ts`, `src/i18n/locales/*/conversation.json` (4).

## Tests

No tests were added or changed in R0. The tests that were red at `debbee9` are green at `b054a66`:
- `WelcomeModal` (6), `LearningGoalStep` (5), `RightPanel` (6), `CardHost` (2), `DailyBriefCard.sections` (4): 23 tests, all passing.
- `iconRegistry.test.ts` (1) and `useConversation.test.tsx` (1): passing.

Not changed: no skip was added, no assertion was weakened.

## Gate results (clean clone of `dev` at `b054a66`, `npm ci` on the committed lock)

| Command | Exit | Notes |
|---|---|---|
| `npm ci` | 0 | |
| `npm run lint` | 0 | |
| `npm run typecheck:test` | 0 | |
| `npx vitest run` (full) | 1 | 1222 passed, 25 skipped, 1 failed, 4 suites failed to load. Details below. |
| `npm run verify:governance` | 0 | Feature registry OK: 19 features (16 protected, 3 active), 195 test mappings. |
| `npm run build` | 0 | `built in 26.76s` |
| `npm run test:perf` | 0 | The one unit failure below, run alone, passes. |
| `npm run db:verify` | 1 | Not run successfully: no local database (see below). |
| `npm run docs:db:check` | 1 | Not run successfully: no local database. |
| Playwright | not run | R3/R4 scope. |

Vitest failures:
- `amplify/functions/shared/recommendation/__tests__/performance.test.ts`: p95 102.7 ms against a 50 ms limit under the full parallel run. Passes with `npm run test:perf` (exit 0). Load-dependent.
- Four integration suites (`tests/integration/{evidenceCapture,learnerProfile,migrations,mockExamReviewDecision}.test.ts`) fail to load with `connect ECONNREFUSED 127.0.0.1:54322`. No local database.

## Why the database checks did not run

- `npx supabase start` failed: `Ports are not available: exposing port TCP 0.0.0.0:54322`. Port 54322 is inside a Windows excluded TCP range (54283–54382, `netsh interface ipv4 show excludedportrange protocol=tcp`).
- Changing the port would edit `supabase/config.toml` and six scripts/tests. This is not an R0 change. Freeing the range needs administrator rights on the host.
- Consequence: `db:verify`, `docs:db:check`, and the integration suites cannot run here. R0 adds no migration and does not change `docs/DATABASE.md`.

## Open verification item: `onnxruntime-web` typing error

The remediation plan flagged a possible `onnxruntime-web` typing error to verify on a clean checkout. On the clean clone of `b054a66`, neither `typecheck:test` nor `build` reports any `onnxruntime` error. It was not reproduced.

## Risk / rollback

Low for code: R0 restores files to their iteration-37 content. Rollback is `git revert b054a66` (and this receipt's commit). Reverting restores iteration-38 behavior and its red tests.

## Docs updated

`docs/adr/0009-workspace-panel-foundation.md`, `docs/features.json`, `docs/FEATURES.md`, `docs/receipts/` (archive), `.github/pull_request_template.md`.
