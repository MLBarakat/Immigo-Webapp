# R0 change receipt — make dev green and honest (iteration 38 remediation)

Date: 2026-12-08
Starting dev SHA: `debbee987606eb3d4cd1cf48e19422ac01f62c33`
Plan: `docs/plans/ImmiGO_Iteration_38_Remediation_Plan.md` §2 R0.
Commits (local `dev`, not pushed): `b054a66` (reverts, lock, docs), `36cf12c` (local ports, perf exclusion), `14488f9` (regenerated DATABASE.md). Commit `d7718b0` is the first receipt; this file replaces it. R1 (`4823132`) sits below R0 in history and has its own receipt.

Feature ID: none. R0 is remediation: reverts and records, plus two owner-approved configuration changes.

## Behavior change

Reverted to iteration 37 (`54e050a`), no new behavior:
- `src/components/onboarding/LearningGoalStep.tsx`
- `src/components/onboarding/ProfileQuestion.tsx` (deleted; iteration-38 stub)
- `src/components/cards/DailyBriefCard.tsx`
- `src/components/analytics/CategoryMastery.tsx` and `__tests__/CategoryMastery.test.tsx`
- `src/hooks/useConversation.ts` (catch-up effect and Standard 10-answer trigger, D-12)
- `src/services/mockExamService.ts` (`getLatestCompleted`, used only by the catch-up)
- `src/components/RightPanel.tsx` (all iteration-38 hunks; the `handleApplyRecommendedAction` stub reported success without starting a session)
- `src/components/LeftPanel.tsx` (mastery-details props for the reverted CategoryMastery)
- `src/i18n/locales/{en-US,es-ES,fr-FR,ar-SA}/conversation.json` (all four, for parity; the "Weekly Learning Goal" rename is PR-3 scope)
- `docs/features.json` and `docs/FEATURES.md` (owner-approved; both reverted to iteration-37 text)

Kept from iteration 38: `src/hooks/useDailyBrief.ts` and `src/services/liveProgressService.ts` (test-version scoping, additive); the `ViewportAndInput.test.tsx` z-token update.

Other R0 changes:
- `package-lock.json`: regenerated with `npm install --package-lock-only` (owner-approved). 73 transitive entries, no version changes, no removals, `package.json` unchanged.
- Local Supabase ports moved from 5432x to 5532x (owner-approved). Ports 54320–54329 sit inside a Windows excluded TCP range (54283–54382). Updated: `supabase/config.toml`, the DB URL in `scripts/db-verify.mjs` and `scripts/generate-db-docs.mjs`, `tests/integration/*.test.ts`, `tests/config/e2e.config.ts`, the message in `playwright.config.ts`, and the dev CSP in `index.html`.
- `performance.test.ts` excluded from the default `vitest run` (owner-approved), via `vite.config.ts` (`defineConfig` now takes `mode`; the exclude applies unless `mode === 'perf'`). `test:perf` now passes `--mode perf` and still runs it.
- `docs/DATABASE.md` regenerated with `npm run docs:db` (generated file, not hand-edited). The only change adds migration `20261207000000` and the `workspace_layout` / `workspace_layout_rev` columns.
- `docs/adr/0009-workspace-panel-foundation.md`: status corrected to "Partially implemented"; the verification table lists only checked items.
- `docs/receipts/2026-12-08-CHANGE_RECEIPT-CategoryMastery.md` and `docs/receipts/2026-12-07-E1-CHANGE-RECEIPT.md`: archived from the root.
- `.github/pull_request_template.md`: added (documentation checkbox only).

Local `.env` and `.env.e2e` files that point at `127.0.0.1:54321` must change to `55321`. They are not tracked.

## Files changed (R0 commits)

`package-lock.json`, `.github/pull_request_template.md`, `docs/adr/0009-workspace-panel-foundation.md`, `docs/features.json`, `docs/FEATURES.md`, `docs/DATABASE.md`, `docs/receipts/*`, `src/components/RightPanel.tsx`, `src/components/LeftPanel.tsx`, `src/components/analytics/CategoryMastery.tsx`, `src/components/analytics/__tests__/CategoryMastery.test.tsx`, `src/components/cards/DailyBriefCard.tsx`, `src/components/onboarding/LearningGoalStep.tsx`, `src/components/onboarding/ProfileQuestion.tsx` (deleted), `src/hooks/useConversation.ts`, `src/services/mockExamService.ts`, `src/i18n/locales/*/conversation.json` (4), `vite.config.ts`, `package.json`, `index.html`, `playwright.config.ts`, `supabase/config.toml`, `scripts/db-verify.mjs`, `scripts/generate-db-docs.mjs`, `tests/config/e2e.config.ts`, `tests/integration/*.test.ts` (4).

## Tests

No tests were added. Changed: `performance.test.ts` is excluded from the default run (owner decision; it runs via `test:perf`). Its assertion was not changed.

Red at `debbee9`, green now:
- `WelcomeModal` (6), `LearningGoalStep` (5), `RightPanel` (6), `CardHost` (2), `DailyBriefCard.sections` (4): 23 tests.
- `iconRegistry.test.ts` (1), `useConversation.test.tsx` (1).
- Integration suites that could not load without a database now load and pass (`tests/integration`).

## Gate results

Clean clone of `dev` at `36cf12c` plus the regenerated `docs/DATABASE.md` (identical to `14488f9`). Run in this order, with local Supabase started on the moved ports.

| Command | Exit | Result |
|---|---|---|
| `npm ci` (committed lock) | 0 | |
| `npm run lint` | 0 | |
| `npm run typecheck:test` | 0 | |
| `npm run build` | 0 | |
| `npm run verify:governance` | 0 | Feature registry OK: 19 features (16 protected, 3 active), 195 test mappings. |
| `npm run test:perf` | 0 | 1 passed. |
| `npx supabase start` | 0 | API 55321, DB 55322. |
| `npx supabase db reset` | 0 | Migrations applied, including `20261207000000_workspace_layout`. |
| `npm run db:verify` | 0 | "Database governance passed". |
| `npm run docs:db:check` | 0 | After regenerating `docs/DATABASE.md` (the first check exited 1: stale). |
| `npx vitest run` (full) | 0 | 143 files passed, 1 skipped; 1245 tests passed, 2 skipped. Run with the database up. |
| `npx vitest run tests/integration` | 0 | 5 files passed, 1 skipped; 25 tests passed, 2 skipped. |

Ordering note: the first full `vitest run` ran before the database was started, and four integration files failed to load (`ECONNREFUSED`). That run is not the result above. The final full run was with the database up.

Not run: Playwright (`npm run test:e2e`), which is R3/R4 scope. Viewport matrix not run.

Environment: `.env` in the verification clone contained placeholder values, not the working tree's `.env`.

## Open verification item: `onnxruntime-web` typing error

The plan flagged a possible `onnxruntime-web` typing error. On the clean clone, `typecheck:test` and `build` report no `onnxruntime` error. Not reproduced.

## Risk / rollback

Code: restores iteration-37 content for the listed files. Rollback is `git revert` of `b054a66`, `36cf12c` and `14488f9`. Reverting restores iteration-38 behavior and its red tests. Ports and perf exclusion roll back the same way.

## Docs updated

`docs/adr/0009-workspace-panel-foundation.md`, `docs/features.json`, `docs/FEATURES.md`, `docs/DATABASE.md`, `docs/receipts/`, `.github/pull_request_template.md`.
