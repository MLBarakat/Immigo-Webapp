Feature ID: F-19 (Workspace Card System) — owner-approved gap-return Welcome back behavior for returning learner P05 (Phase 3)

Behavior change: A learner with at least 2 account-local days since their last non-interrupted ended activity now sees the Welcome back card instead of the Daily Brief. The gap card shows the title "Welcome back", the gap subtitle "It's been {{count}} days", and (when a weekly target exists) the reassurance line "Your weekly goal stays at {{target}} — no catch-up needed."; it omits today's stats and the "Open today's report" button. Same-day returns are unchanged (today stats, report action, same-day subtitle). Dismissing either Welcome back shape persists once per user + account-local day in localStorage, hides the card on reload/back that day, and allows it to reappear on a later account-local day while the learner is still away. Rendering either Welcome back shape still supersedes the Daily Brief for that account-local day (existing F-08/F-19 invariant preserved). The existing legacy same-day CRD-05 regression remains green.

Files changed:
- `src/services/learningActivityService.ts` — exported `accountDateOf`, added `accountDaysBetween` (rejects malformed/impossible dates) and `getRecentEndedNonInterrupted` (newest-first, client-filtered/sorted because the legacy mock returns `endedRows` unfiltered/unordered).
- `src/utils/cards/welcomeBackState.ts` — new per user + account-local day dismissal store (`welcomeBackDismissalKey`, `isWelcomeBackDismissed`, `markWelcomeBackDismissed`, `clearWelcomeBackDismissals`) with localStorage + in-memory fallback.
- `src/utils/cards/cardTypes.ts` — added `gapDays: number | null` to `WelcomeBackPayload`.
- `src/App.tsx` — gap-return eligibility (`gapDays >= 2`), same-day branch preserved, dismiss persists the marker, Daily Brief supersede path unchanged.
- `src/components/cards/WelcomeBackCard.tsx` — gap subtitle/reassurance note, `welcome-today` only for same-day, omitted report action for gap, `welcome-gap-note` testid.
- `src/i18n/locales/{en-US,es-ES,fr-FR,ar-SA}/conversation.json` — added `welcomeBackGapSubtitle` and `welcomeGapGoal` in all four locales.
- `src/components/cards/__tests__/WelcomeBackCard.test.tsx`, `src/utils/cards/__tests__/welcomeBackState.test.ts` (new), `src/services/__tests__/learningActivityService.test.ts` (new), `src/hooks/__tests__/useCardCoordinator.test.tsx`, `src/utils/cards/__tests__/cardPolicy.test.ts` — tests.
- `tests/ui-agent/specs/smoke/cards.spec.ts` (CRD-01/02/05 + next-day), `tests/ui-agent/fixtures/uiActions.ts` (`dismissWelcomeBack`), `tests/ui-agent/specs/features/cards/crd.spec.ts` (CRD-13), `tests/ui-agent/specs/features/mobile/mobile.spec.ts` (MOB-04), `tests/ui-agent/specs/workflows/wf-06-returning-gap.spec.ts` (WF-06), `tests/ui-agent/ui-acceptance.json` (CRD-05 anchors), `tests/ui-agent/workflows/workflows.json` (WF-06 steps) — E2E specs/registry.
- `docs/features.json`, `docs/FEATURES.md` — F-19 registry summary/entry point/tests/invariant (owner-approved registry update).
- `docs/receipts/2026-12-22-Phase3-F19-welcomeback-gap-return-receipt.md` — this receipt.

Tests added/updated:
- `WelcomeBackCard.test.tsx`: same-day `welcome-today` assertion; gap render (copy, note, ring, no today/Open report, Choose another/Not now, dismiss); weeklyTarget-null omits gap note.
- `welcomeBackState.test.ts`: key format, persistence, date/user isolation, empty-key ignore, clear per user, localStorage-throw fallback.
- `learningActivityService.test.ts`: `accountDateOf` timezone/invalid cases; `accountDaysBetween` 6/0/1/-6/null/impossible dates.
- `useCardCoordinator.test.tsx`: F-08 gap-return supersede test.
- Playwright: CRD-01/CRD-02 P05 selectors now assert the WelcomeBack card (CRD-01 also asserts horizontal centering); CRD-05 rewritten as the gap card flow + next-day reappearance; CRD-13, MOB-04, WF-06 updated for the gap card.
- Legacy `tests/e2e/workspace-cards.spec.ts` CRD-05 same-day regression unchanged and re-run green.

Red evidence (test failed before):
- `npx vitest run src/components/cards/__tests__/WelcomeBackCard.test.tsx src/utils/cards/__tests__/welcomeBackState.test.ts src/services/__tests__/learningActivityService.test.ts src/hooks/__tests__/useCardCoordinator.test.tsx src/utils/cards/__tests__/cardPolicy.test.ts` → 12 failed | 30 passed; `welcomeBackState.test.ts` failed to resolve the new module, `accountDateOf`/`accountDaysBetween` were not exported functions, and the gap WelcomeBackCard tests could not find `welcome-today`, the gap subtitle, or the gap note (`tests/ui-agent/results/phase3/welcomeback-red-unit.log`).

Green evidence (commands + result):
- Local Supabase only (`127.0.0.1:55321`); Vite dev server on port 3000 with `E2E_BASE_URL=http://localhost:3000`.
- Focused unit run (5 changed/new suites + `catalogIntegrity.test.ts` + `retiredTerms.test.ts`) → exit 0, 7 files / 67 tests passed (`tests/ui-agent/results/phase3/welcomeback-green-unit.log`).
- Playwright ui-desktop `tests/ui-agent/specs/smoke/cards.spec.ts` → exit 0, 9 passed (`tests/ui-agent/results/phase3/welcomeback-ui-smoke.log`).
- Playwright ui-desktop `crd.spec.ts` + `wf-06-returning-gap.spec.ts` + `center.spec.ts` → exit 0, 8 passed (`tests/ui-agent/results/phase3/welcomeback-ui-features.log`).
- Playwright ui-mobile `features/mobile/mobile.spec.ts` (MOB-04) → exit 0, 1 passed (`tests/ui-agent/results/phase3/welcomeback-ui-mobile.log`).
- Playwright chromium `tests/e2e/workspace-cards.spec.ts -g CRD-05` (same-day regression) → exit 0, 1 passed (`tests/ui-agent/results/phase3/welcomeback-legacy-crd05.log`).
- Playwright ui-desktop CRD-01 after adding centering geometry assertion → exit 0, 1 passed (`tests/ui-agent/results/phase3/welcomeback-ui-crd01.log`). Live check showed the gap Welcome back card renders `data-mode="fill"` at 1280x720 per the height rule (`H >= 0.55*A`), horizontally centered in the stage; no product mode change was made because the card-stage-fit rule is height-driven.
- `npx vitest run` (full) → 188 passed | 1 skipped files, 1726 passed | 2 skipped tests (`tests/ui-agent/results/phase3/welcomeback-vitest-all.log`).
- `npm run verify` (dev server stopped) → exit 0: governance (19 features, 233 test mappings), `db:verify`, `docs:db:check`, lint, `typecheck:test`, `test:coverage` (overall statements 77.14%, `welcomeBackState.ts` 86.04%), `test:perf`, build (`tests/ui-agent/results/phase3/welcomeback-verify.log`).
- `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase 3` → exit 1 only because the remaining Phase 3 scenarios are still `planned` (expected; no phase ≤2 scenario is planned).
- `playwright-report/index.html` restored after Playwright runs so no generated report is committed.

Coverage delta: New `welcomeBackState.ts` 86.04% statements / 100% functions; new `learningActivityService.test.ts` adds 9 tests; refined unit/E2E coverage for the gap branch and dismissal persistence. Overall statements 77.14% (coverage gate passed in `npm run verify`).

Risk / rollback: Medium (shared card coordinator/App effect and legacy card mocks). Mitigations: same-day legacy CRD-05 regression re-run green, full `npx vitest run` green, `npm run verify` green, and E2E for P05/CRD-13/MOB-04/WF-06/CTR-02 green. Rollback = revert this commit; no schema, auth, API contract, or dependency changes.

Docs updated: `docs/features.json` and `docs/FEATURES.md` F-19 summary/entry points/tests/invariant; `tests/ui-agent/ui-acceptance.json` (CRD-05 anchors); `tests/ui-agent/workflows/workflows.json` (WF-06 steps); this receipt.
