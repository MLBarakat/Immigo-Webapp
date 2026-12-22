Feature ID: Phase 3 infrastructure — permanent UI-agent Playwright projects/scripts (tests/ui-agent)

Behavior change: Added permanent `ui-desktop` and `ui-mobile` Playwright projects for `tests/ui-agent/specs`, scoped `test:e2e` to the existing `chromium` project, added UI-agent package scripts, and made the legacy E2E global setup skip UI-only runs. No product behavior changed.

Files changed:
- `playwright.config.ts` — added `ui-desktop` and `ui-mobile` projects with `testDir: './tests/ui-agent/specs'`; `ui-desktop` ignores the three mobile-only specs, `ui-mobile` matches them at 390x844; both use an explicit empty `storageState` (Playwright's project `use` merge ignores `undefined`, so `storageState: undefined` would not override the top-level E2E auth-state path).
- `package.json` — `test:e2e` now runs `playwright test --project=chromium`; added `test:ui:desktop`, `test:ui:mobile`, and `test:ui:agent` (both UI projects, `--workers=1`). Existing `test:ui` remains `vitest --ui` and was not overwritten.
- `tests/e2e/global-setup.ts` — returns early when Playwright's selected projects (`filteredProjects`) are all `ui-*`; mixed runs, chromium runs, and direct calls without a filter (SAFE-01) still authenticate the legacy E2E user and enforce the local-Supabase guard.
- `docs/receipts/2026-12-21-Phase3-playwright-ui-projects-receipt.md` — this receipt.

Tests added/updated:
- No product tests changed. Project selection and global-setup behavior were verified with the existing UI-agent specs and `tests/e2e/auth.spec.ts`.

Red evidence:
- `npx playwright test --project=ui-desktop --list` → exit 1, `Error: Project(s) "ui-desktop" not found. Available projects: "chromium"` (`tests/ui-agent/results/phase3/config-red-desktop.log`).
- `npx playwright test --project=ui-mobile --list` → exit 1, `Error: Project(s) "ui-mobile" not found. Available projects: "chromium"` (`tests/ui-agent/results/phase3/config-red-mobile.log`).
- `npm run test:ui:desktop` → exit 1, `Missing script: "test:ui:desktop"` (`tests/ui-agent/results/phase3/config-red-script.log`).

Green evidence:
- Local Supabase only (`VITE_SUPABASE_URL=http://127.0.0.1:55321`); Vite dev server started on port 3000 with `node node_modules/vite/bin/vite.js --mode e2e` and `E2E_BASE_URL=http://localhost:3000` for Playwright runs.
- `npx playwright test --project=chromium --list` → 85 tests in 18 files (`tests/e2e` only).
- `npx playwright test --project=ui-desktop --list` → 53 tests in 23 files; zero matches for mobile-only specs.
- `npx playwright test --project=ui-mobile --list` → 4 tests in 3 files (`smoke/mobile.spec.ts`, `features/mobile/mobile.spec.ts`, `workflows/wf-11-mobile-learner.spec.ts`). Union is 57 tests, each spec selected exactly once (matches the Phase 2 57-test total).
- UI-only global-setup skip and storageState override: moved `test-results/e2e-auth-state.json` aside, then `npx playwright test --project=ui-desktop tests/ui-agent/specs/smoke/safety.spec.ts --workers=1 --reporter=line` → exit 0, 1 passed (14.5s); no auth-state file was recreated, and SAFE-01's direct `globalSetup` invocation still rejected the non-local Supabase server.
- Chromium path: `npx playwright test --project=chromium tests/e2e/auth.spec.ts --workers=1 --reporter=line` → exit 0, 2 passed (41.3s); `test-results/e2e-auth-state.json` was recreated by global setup.
- `npm run lint` → exit 0; `npm run typecheck:test` → exit 0; `npm run verify:governance` → exit 0 (`Feature registry OK: 19 features (16 protected, 3 active), 230 test mappings`; skipped-test and agent-doc checks OK).
- `playwright-report/index.html` was restored after the Playwright runs so no generated report is committed.

Coverage delta: None (test infrastructure only). Phase 3 scenarios remain `planned`.

Risk / rollback: Low. Rollback = revert this commit. The global-setup skip depends on Playwright exposing `filteredProjects` on `FullConfig` before global setup runs; verified against the repo's Playwright 1.65.2. `webServer` behavior is unchanged.

Docs updated: This receipt only.
