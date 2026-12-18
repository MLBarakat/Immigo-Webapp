# Phase 0 — UI Agent E2E baseline and harness repair (receipt)

**Feature IDs:** SAFE-01; F-19 (workspace cards), F-02/F-03/F-07/F-12 (activity
lifecycle and reports), E-1/E-2/E-3 (workspace layout)
**Plan:** `docs/plans/ImmiGO_AI_Agent_UI_Testing_Plan_v1.md` — Phase 0
**Branch:** `dev`
**Date:** 2026-12-16 (closed 2026-12-18)

## Plan (5 lines)

1. Feature ID: Phase 0 precondition (SAFE-01, E-1/E-2/E-3, F-19/F-02/F-03/F-07/F-12).
2. Behavior: repair the local E2E harness, fix the product regressions it exposed, and add the missing E-2 specs; no new user-facing feature.
3. Files: `tests/e2e/**`, `src/App.tsx`, `src/components/**`, `src/hooks/**`, `src/utils/**`, `src/main.tsx`, `src/workers/whisper.worker.ts`, `vite.config.ts`, receipt + run report.
4. Tests: red-then-green unit tests for each product fix, the unchanged E2E suite, SAFE-01, `npm run verify`.
5. Risk: low product risk (layout/card/voice startup fixes); harness risk limited to E2E fixtures; no schema, auth, or API contract changes.

## Behavior change

No user-facing feature was added. The E2E harness was repaired so it describes the
current product and runs deterministically on the local stack, and the product
regressions it exposed were fixed against existing protected invariants:

- **Per-test state isolation.** `ensureAuthenticated` mocks `active_user_sessions`
  inside each browser context so tests that share the seeded user no longer sign
  each other out. On the first call per page (`page.url() === 'about:blank'`) it
  deletes the seeded user's activity/conversation rows through local
  service-role REST (`learning_activities`, `sessions`, `messages`, mock-exam and
  recommendation tables), clears cookies, and clears browser localStorage
  (except `i18nextLng`) once per tab, so each scenario starts clean; it does not
  reset `user_settings`. On a later call in the same page (after a
  spec-triggered reload) it keeps the Supabase session and clears app
  localStorage keys except `sb-*` and `i18nextLng`; that clear retries up to
  five times only when a navigation replaced the execution context (for example
  `Execution context was destroyed`). It no longer writes one test's mutated
  localStorage back to the shared auth-state file.
- **State-driven mode start.** `startLearningMode` (in
  `tests/e2e/fixtures/activity.ts`) now derives the next click from what is on
  screen: an active composer is accepted as-is; a same-day open activity is
  continued or ended; a visible Daily Brief card, Welcome back card, or
  right-panel Recommended Next Step CTA is used; if no start surface has
  hydrated after a bounded wait, the helper installs a `/recommendations` plan
  mock with a valid `progress` block and reloads before starting from the card
  or CTA. The `progress` block is required for the right-panel CTA to render.
- **Body-classified transcript mocks.** Starting Practice/Study sends a second
  `/transcript` request (`modeGoalResponse: true`) after `sessionStart`; the
  welcome banner and `activitySummary` are separate requests too. Mocks now
  classify by request body instead of call ordinals, so the focus submit cannot
  consume the learner's answer response or leave the composer locked.
- **Voice startup root cause and fix.** ONNX Runtime's nested wasm thread-worker
  module URLs carried Vite's `?import` suffix
  (`/assets/js/ort-wasm-simd-threaded.jsep.mjs?import`), every nested worker
  failed immediately, and ORT waited forever for threads. Added
  `resolveOrtWasmPaths(origin)` (absolute same-origin `/assets/js/` URL, no
  query suffix) and applied it to the main-thread VAD (`main.tsx`/`ortEnv`),
  `useWhisper.ts` (`onnxWASMBasePath`), and `whisper.worker.ts`
  (`transformers` env). Multithreading is preserved.
- **Voice specs.** Restored the stable `data-testid="mic-consent-accept"` on
  `MicConsentModal`. Specs wait for the mic button to be enabled (speech models
  compile locally), wait for the consent dialog with a bounded `waitFor`
  (`isVisible({ timeout })` does not wait), and the permission-denied spec sets
  a 300s budget because it reloads and loads the speech models twice on the dev
  server. Its recovery clears the local daily-brief record in `evaluate`, then
  reloads with `await page.reload()` (not `location.reload()` inside
  `evaluate`) and re-enters Practice Mode.
- **Workspace layout regression E-1.1.** Collapsed panel sections/subsections
  kept their full vertical padding, pushing first-visit headers outside
  1280x700/1024x600 viewports. `PanelDisclosure` now exposes `data-open`, and
  `PanelSection`/`PanelSubsection` drop vertical padding only while collapsed
  (`data-[open=false]:py-0`); the body top margin was tightened from `mt-2` to
  `mt-1`. Header height (44px) and default expand states are unchanged.
- **Right-panel document overflow E-A2.** The `sr-only` radio inputs in the
  Learning Modes and test-version sections were absolutely positioned without a
  positioned ancestor, so they escaped the scrollable right panel and extended
  the document `scrollHeight` past the viewport (919/870 px against 800 px) after
  resizing from mobile to desktop with the Interview Report open. Added
  `relative` to both radio-label wrappers in `RightPanel.tsx`, containing the
  inputs inside the panel. Covered by the existing E-A2 E2E scenario; the
  RightPanel unit suite stays green.
- **Card and report fixes.** `App.tsx` only passes `stageCard` when a card
  exists (`hasStageCard`), so the chat layer is not inert when no card is open
  (E-P1 root cause). The persisted Interview Report marker stays openable while
  the composer locks transcript actions. `CardFrame`/`CardHost` use `h-full`
  for daily-brief surfaces and `InterviewReportContent` gets
  `min-h-0 max-h-full` so cards and the report fit the stage.
- **StrictMode hydration.** `useLearningActivity` clears its hydration key on
  effect cleanup so React StrictMode's second mount actually hydrates.
- **Account-day rollover reconciliation (F-19).** `useCardCoordinator`'s
  `checkAccountDate` compared the freshly computed account date only with the
  date derived during the current render. When a render observed the new
  account-local day before the 60s rollover timer fired, `resolveCards` withheld
  the Daily Brief (`state.accountDate !== context.accountDate`) and the effect
  skipped `day_changed` because the derived date already matched, leaving the
  Brief wedged until reload or the next day. It now also dispatches
  `day_changed` when the derived date differs from the reducer's stored
  `state.accountDate`. The E3 scenario also paused Playwright's real-time
  ticking installed clock at the intended 23:59:30 before advancing across
  midnight, so slow full-run setup cannot cross the boundary on its own.
- **Stale E2E repairs.** Auth, edge-cases, infinite-scroll, lifecycle,
  network-chaos, performance, settings-persistence, text-roundtrip,
  visual-regression, voice-roundtrip/errors/permission-denied, workspace-cards,
  workspace-layout and workspace-layout-screens were repaired against the
  current product (state-independent font-size persistence check, signed-out
  context for the auth snapshot, serial layout cases, Arabic menu only when the
  saved locale was not applied, updated card/profile assertions). Missing E-2
  scenarios were added in `workspace-cards.spec.ts`: PRC-06 exit for Practice,
  Study and Interview (cancel keeps the activity, confirm ends it, Resume
  continues), CTR-12 ended composer, CRD-05 Welcome back, next-day interruption
  closes the open activity, AUTH-05 account switch, and E-E1 reload/two-tab
  message integrity. `completeInterviewByKeyboard` (E16) now waits for the
  async Daily Brief and activates the first button in its `card-action-grid`
  (the primary action, asserted enabled) instead of falling back to the card's
  first DOM button, which is the header dismiss control; no assertion was
  loosened. `startInterviewSimulation` now waits (bounded to 30s with
  `expect.poll`) for at least one start surface to be visible before choosing
  its branch, so slow hydration cannot fall through to the error.
  `settings-persistence.spec.ts` now mocks `user_settings` for reads and
  POST/PATCH upserts including query strings, waits for each queued write and
  re-render before the next click, ends on a non-default `large` size, and
  waits for the restored size after reload; the final
  `expect(restored).toEqual(applied)` assertion is unchanged.
- **Global setup auth wait.** `tests/e2e/global-setup.ts` used
  `isVisible({ timeout })`, which does not wait, so a cold dev server that
  rendered the auth form a moment after `load` failed global setup. It now waits
  with a bounded `waitFor({ state: 'visible' })` before deciding, and waits
  hidden for 30s after submit.
- **SAFE-01.** Added the local-only guard test: config-level `playwright.config`
  abort for a hosted Supabase URL, plus runtime `globalSetup` abort before any
  auth request. Registered in `tests/ui-agent/ui-acceptance.json` as `passing`.
  The spec lives at `tests/ui-agent/specs/smoke/safety.spec.ts` (required by
  traceability) and has a runnable duplicate at `tests/e2e/safety.spec.ts`
  (Playwright's `testDir` is `tests/e2e` until the Phase 1 `ui-smoke` project
  is approved); the only difference is the relative import of `global-setup`.
- **Vitest exclusion (owner-approved).** `tests/ui-agent/**/*` is excluded from
  Vitest because the Playwright smoke specs import `@playwright/test` and cannot
  run under Vitest (they failed `test:coverage` before the exclusion).

## Files changed

- Product: `src/App.tsx`, `src/components/ConversationHistory.tsx`,
  `src/components/MicConsentModal.tsx`, `src/components/RightPanel.tsx`,
  `src/components/cards/CardFrame.tsx`,
  `src/components/cards/CardHost.tsx`,
  `src/components/cards/report/InterviewReportContent.tsx`,
  `src/components/panels/PanelDisclosure.tsx`,
  `src/components/panels/PanelSection.tsx`,
  `src/components/panels/PanelSubsection.tsx`,
  `src/hooks/useCardCoordinator.ts`, `src/hooks/useLearningActivity.ts`,
  `src/hooks/useWhisper.ts`, `src/main.tsx`, `src/utils/ortWasmConfig.ts`,
  `src/workers/whisper.worker.ts`.
- Product unit tests: `src/components/__tests__/ConversationHistory.test.tsx`,
  `src/components/cards/__tests__/ResumeAndNotStarted.test.tsx`,
  `src/components/panels/__tests__/PanelSection.test.tsx`,
  `src/hooks/__tests__/useCardCoordinator.test.tsx`,
  `src/utils/__tests__/ortWasmConfig.test.ts`.
- E2E harness/specs: `tests/e2e/fixtures/auth.ts`,
  `tests/e2e/fixtures/activity.ts` (new), `tests/e2e/fixtures/network.ts`,
  `tests/e2e/auth.spec.ts`, `tests/e2e/edge-cases.spec.ts`,
  `tests/e2e/infinite-scroll.spec.ts`, `tests/e2e/lifecycle.spec.ts`,
  `tests/e2e/network-chaos.spec.ts`, `tests/e2e/performance.spec.ts`,
  `tests/e2e/settings-persistence.spec.ts`, `tests/e2e/text-roundtrip.spec.ts`,
  `tests/e2e/visual-regression.spec.ts`, `tests/e2e/voice-errors.spec.ts`,
  `tests/e2e/voice-permission-denied.spec.ts`,
  `tests/e2e/voice-roundtrip.spec.ts`, `tests/e2e/workspace-cards.spec.ts`,
  `tests/e2e/workspace-layout.spec.ts`,
  `tests/e2e/workspace-layout-screens.spec.ts`,
  `tests/e2e/safety.spec.ts` (new).
- UI-agent scaffold: `tests/ui-agent/specs/smoke/safety.spec.ts` (new, traceable
  copy registered in `ui-acceptance.json`), `tests/ui-agent/ui-acceptance.json`,
  `tests/ui-agent/fixtures/uiTest.ts`, `tests/ui-agent/specs/smoke/smoke.spec.ts`
  (typecheck fixes for Phase 0; Phase 1 replaces the fixture skeleton).
- Test config: `vite.config.ts` (Vitest excludes `tests/ui-agent/**/*`).
- Docs: this receipt, `tests/ui-agent/reports/2026-12-18-6f42ba2/` run report.

## Red evidence (baseline failures before repairs)

Baseline full local run on a separate Vite server (`E2E_BASE_URL=http://localhost:3011`):
`58 passed, 20 failed` (78 tests) — `tests/ui-agent/results/phase0/current-full.log`.
SAFE-01 passed in that run and in isolation (`safe01.log`).

Root causes for the 20 baseline failures:

| Failure group | Count | Root cause | Resolution |
|---|---:|---|---|
| workspace-cards E-A1, E-A3, E12 Study, E18, E-P3, E-E1 | 6 | Shared seeded user signed contexts out through real `active_user_sessions`; stale mobile/locale locators; report/card height and chat-layer logic | Per-context active-session mock; locator/height/`CardHost` fixes; E-2 additions |
| workspace-layout E-1.1 (×2), E-1.2 (×2), E-1.3 | 5 | Parallel cases shared one user's `workspace_layout`; collapsed sections overflowed first-visit viewports; layout state raced between viewports | Collapsed-padding fix (`data-open`); `test.describe.configure({ mode: 'serial' })`; layout passes |
| workspace-layout-screens Arabic | 1 | Test always opened the language menu even though saved settings already applied Arabic | Only switch when `html[lang]` is not `ar-SA`; passes |
| voice errors (×2), permission denied, voice roundtrip | 4 | ORT nested wasm workers got Vite `?import` URLs and waited forever; mocks treated `sessionStart`/focus submit as one turn; `isVisible({ timeout })` did not wait for consent | Absolute ORT wasm paths; body-classified mocks; mic-enabled and consent waits; pass |
| edge cases (×2) | 2 | Empty-transcript mock also returned empty for mode-start/focus turns; mic clicked while voice listener prepared | Body-classified mock; mic-ready wait; pass |
| lifecycle leader election | 1 | Second tab opened before starting mode; test asserted mic/input after the shared activity was gone | Open second tab first, then start mode and use mic; pass |
| visual regression auth snapshot | 1 | Snapshot reused a signed-in context | Snapshot uses a signed-out context; passes |

Product fixes were driven by failing unit tests added with the fix:
`PanelSection.test.tsx` (collapsed sections reserve only the header strip),
`ConversationHistory.test.tsx` (report marker openable while actions are locked),
`ortWasmConfig.test.ts` (`resolveOrtWasmPaths` absolute same-origin base), and the
existing card/resume suites updated for corrected action fixture shapes.

The older `failures.txt` baseline listed 35 `workspace-cards.spec.ts` failures from an
earlier revision; the authoritative baseline before this work is `current-full.log`
(20 failures, 6 in workspace-cards).

### 2026-12-18 full-run red evidence (pre-fix)

The first full run of the repaired suite on 2026-12-18 finished **85 tests,
82 passed, 3 failed, 0 skipped** in 44.3m
(`tests/ui-agent/results/phase0/full-run-phase0-run1.log`,
`playwright-full-run1.json`). All three failures were triaged and fixed:

| Failure | Classification | Root cause | Resolution |
|---|---|---|---|
| `voice-permission-denied.spec.ts` "shows error and recovers after granting permission" | test-defect | Recovery called `location.reload()` inside `page.evaluate`, so the fixture's next `evaluate` raced the replaced execution context (`Execution context was destroyed` at `fixtures/auth.ts:231`) | Clear the daily-brief keys in `evaluate`, then `await page.reload()`; `ensureAuthenticated` retries only context-replaced storage clears (max 5 attempts); re-enter Practice via `startLearningMode` |
| `workspace-cards.spec.ts` E-A2 | product-bug | `sr-only` radio inputs in `RightPanel.tsx` were `position:absolute` without a positioned ancestor, escaping the panel scroller and extending document `scrollHeight` to 919/870 px against an 800 px viewport | Added `relative` to both radio-label wrappers in `RightPanel.tsx` |
| `workspace-cards.spec.ts` E16 | test-defect | `completeInterviewByKeyboard` counted the start button before the async card rendered (0), fell back to the Brief's first DOM button (the header dismiss X), which hid the Brief, so the interview never started | Wait for the Brief, then activate the first `card-action-grid` button after asserting it is enabled |

Focused re-run of the three fixed tests: **3 passed (4.0m)**
(`tests/ui-agent/results/phase0/fix3-focused.log`). `npm run lint`,
`npm run typecheck:test`, `check-ui-traceability.mjs --phase 0`, and
`npx vitest run src/components/__tests__/RightPanel.test.tsx` (32/32) passed
after the fixes.

### 2026-12-18 second full-run red evidence and retry triage

The second full run of the repaired suite finished **85 tests, 81 passed,
4 failed, 0 skipped** in 48.9m
(`tests/ui-agent/results/phase0/full-run-phase0-run2.log`,
`playwright-full-run2.json`). All three run-1 fixes passed; the four other
failures were triaged and each re-run once in isolation
(`fix4-focused.log` — **4 passed (2.2m)**):

| Failure | Classification | Root cause | Resolution |
|---|---|---|---|
| `settings-persistence.spec.ts` "persists font size across reload" | test-defect | The mock route matched only `/rest/v1/user_settings` (no query) and handled only PATCH, while the app reads `user_settings` with a `?select=*` query and upserts with POST `?on_conflict=user_id`; the test also captured the applied DOM before the serialized write queue and React re-render caught up | Mock now matches `**/rest/v1/user_settings*` for GET/POST/PATCH; the scenario waits for each stored `font_size` and the re-applied DOM attribute, finishes on non-default `large` (112.5%), and waits after reload; `expect(restored).toEqual(applied)` kept |
| `workspace-cards.spec.ts` E3 account-local midnight | env-flake → product-bug + test-defect (root cause found after run 3) | Initially recorded per runbook after passing on retry. Run 3 failed again at line 1089 and was diagnosed: Playwright's installed clock ticks in real time from `04:59:30Z` (30s before local midnight), so slow full-run setup crossed midnight mid-hydration, exposing a coordinator day-rollover bug (a render that observed the new date made `checkAccountDate` compare the new date with itself and skip `day_changed`, hiding the Brief indefinitely) | `checkAccountDate` now also reconciles against `state.accountDate`; regression unit test added red→green; E3 installs the clock ten minutes earlier and `pauseAt(04:59:30)` before `fastForward(60_000)`; no assertion changed |
| `workspace-cards.spec.ts` E17 all three cards at 320px / 200% | test-defect | `startInterviewSimulation` used non-waiting `isVisible()` checks for all three start surfaces and threw before the async card hydrated; failure snapshot showed the Daily Brief card with "Start an Interview Simulation" visible | `startInterviewSimulation` now waits (bounded 30s, `expect.poll`) for any of the three surfaces before branching |
| `workspace-cards.spec.ts` CRD-05 Welcome back once | env-flake | 120s test timeout with an empty error context (no page snapshot), pointing to a stalled local request/load; passed in run 1 and on focused retry | Recorded per runbook; no product or assertion change |

The two hardened scenarios (settings persistence, E17) were then re-run
together: **2 passed (1.7m)**
(`tests/ui-agent/results/phase0/fix-hardening-focused.log`).

### 2026-12-18 third full-run red evidence and E3 root cause

The third full run finished **85 tests, 84 passed, 1 failed, 0 skipped** in
39.6m (`tests/ui-agent/results/phase0/full-run-phase0-run3.log`,
`playwright-full-run3.json`). The hardened settings-persistence and E17
scenarios passed; the only failure was `workspace-cards.spec.ts` E3 again at
`expect(daily-brief-card).toBeVisible()` (20s timeout, element not found;
failure snapshot showed the hydrated workspace with the Recommended Next Step
CTA but no card; E3 duration 53.7s).

Two contributing defects were confirmed:

1. **Test timing (pre-existing in E3).** `page.clock.install({ time })` keeps
   ticking in real time. E3 started at `2026-11-30T04:59:30.000Z` — only 30
   real seconds before `2026-11-30` local in `America/New_York` — so slow
   full-run sign-in/hydration crossed midnight before the day-1 Brief resolved.
   E3 now installs at `2026-11-30T04:50:00.000Z` (23:50 local) and calls
   `page.clock.pauseAt(2026-11-30T04:59:30.000Z)` after the day-1 card and
   welcome banner date are asserted, then keeps the existing
   `fastForward(60_000)`. All assertions are unchanged.
2. **Product day-rollover bug (pre-existing, violates the F-19 invariant that an
   idle open app checks for account-local day rollover).** In
   `useCardCoordinator`, when a render observed the new date before the 60s
   timer fired, `state.accountDate` stayed on the old day while
   `context.accountDate` moved to the new day: `resolveCards` withheld the
   Daily Brief, and `checkAccountDate` compared `nextDate` against the derived
   `accountDate` (already the new day), so it never dispatched `day_changed`.
   `checkAccountDate` now also compares against the reducer's stored
   `state.accountDate`. Red unit test
   (`src/hooks/__tests__/useCardCoordinator.test.tsx` "reconciles the account
   day when a render crosses midnight before the next timer tick") failed with
   `state.accountDate` stuck at `2026-11-29`
   (`tests/ui-agent/results/phase0/e3-rollover-red.log`); after the fix all 12
   coordinator tests passed (`e3-rollover-green.log`).

Focused re-run of E1, E2, E3 and E20 after both fixes: **4 passed (2.7m)**
(`tests/ui-agent/results/phase0/fix-e3-focused.log`). `npm run lint` and
`npm run typecheck:test` passed.

## Green evidence (commands + result)

- `npx tsc -p tsconfig.test.json --noEmit` — exit 0.
- `node tests/ui-agent/scripts/check-ui-traceability.mjs` — `UI traceability OK`
  (`scenarios=101 specsFound=2 idsReferenced=…`).
- `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase 0` — `UI traceability OK`.
- SAFE-01: `npx playwright test tests/e2e/safety.spec.ts --workers=1` — passed
  (`tests/ui-agent/results/phase0/safe01.log`).
- Focused repairs during Phase 0 (all `--workers=1`, warm local Vite server):
  `workspace-layout` 10/10 (`layout-full-fixed.log`),
  `workspace-layout-screens`, `settings-persistence`, `visual-regression`,
  `voice-roundtrip` (`voice-fixed2.log`), `voice-errors` (`voice-fixed5.log`),
  `voice-permission-denied` (`voice-permission-fixed.log`),
  `edge-cases`/`lifecycle`/`text-roundtrip`/`infinite-scroll`/`network-chaos`/`performance`
  (`remaining-workers1.log`), and `workspace-cards` E-P1…E-P3 / focused card runs
  (`cards-final.log`).
- Full E2E suite on the final code (2026-12-18, run 4):
  `E2E_BASE_URL=http://localhost:3000 npx playwright test --workers=1` —
  **85 passed, 0 failed, 0 skipped in 43.9m, EXIT=0**
  (log: `tests/ui-agent/results/phase0/full-run-phase0.log`, JSON:
  `tests/ui-agent/results/phase0/playwright-full.json`; JSON stats:
  expected 85, unexpected 0, flaky 0, skipped 0). Earlier red runs are preserved
  as `full-run-phase0-run1.log`/`playwright-full-run1.json`,
  `full-run-phase0-run2.log`/`playwright-full-run2.json`, and
  `full-run-phase0-run3.log`/`playwright-full-run3.json`.
- `npm run build` — exit 0 (`tests/ui-agent/results/phase0/build-phase0.log`).
- `npm run verify` — **EXIT=0** (log:
  `tests/ui-agent/results/phase0/verify-final.log`): governance, `db:verify`,
  `docs:db:check`, lint, typecheck, unit/integration coverage (183 test files
  passed / 1 pre-existing skipped; 1661 tests passed / 2 pre-existing
  integration skips in `tests/integration/gradedAnswers.roundtrip.test.ts`),
  `test:perf` (1 passed), and build (37.24s) all passed. Coverage totals:
  76.98% statements, 75.64% branches, 74.57% functions, 76.98% lines.
- Run report: `tests/ui-agent/reports/2026-12-18-6f42ba2/` generated by
  `tests/ui-agent/scripts/summarize-run.mjs` from the full-run JSON.

## Not run / blocked

- `npm run test:e2e` without arguments uses the default parallel workers. Every
  spec signs in as the same seeded user and `ensureAuthenticated` resets that
  user's real tables before each test, so parallel workers delete each other's
  live session/activity rows. This is a harness isolation limitation, not a
  product bug; Phase 1's per-persona users are the planned fix. The suite is
  verified here with `--workers=1`. Setting `workers: 1` in
  `playwright.config.ts` requires owner approval (config change rule).
- Hosted Supabase was not touched; only the local stack at `127.0.0.1:55321` was used.
- Phase 1 (persona seeder, `uiTest` fixture, engine-driven mocks, geometry
  helpers, 21 smoke scenarios) is not started here; it needs owner approval for
  Playwright/Vite config and package-script changes.

## Coverage delta

No new production feature; coverage thresholds checked by `npm run verify`.
Unit tests added for the collapsed-panel regression, report marker
enablement, ORT wasm path resolution, and account-day rollover reconciliation
(`useCardCoordinator.test.tsx`).

## Risk / rollback

Low product risk: small CSS/height, report marker enablement, StrictMode
hydration cleanup, ORT wasm URL fixes, and the account-day rollover
reconciliation in `useCardCoordinator` (covered by a red→green regression
test). Harness risk is limited to the E2E files listed above. Rollback: revert
this commit; no schema, auth, or API contract changes.

## Docs updated

- This receipt.
- `tests/ui-agent/ui-acceptance.json` — SAFE-01 marked `passing` with its spec.
- Run report under `tests/ui-agent/reports/2026-12-18-6f42ba2/`.
- Feature registry/spec unchanged (repairs + E-2 specs protect existing
  protected behavior). `docs/DATABASE.md` unchanged (no schema change).

## Appendix A — Per-test root causes: `workspace-cards.spec.ts` baseline

**On the plan's "28 failures".** The plan's 28 came from iteration 42 static
inspection (`Immigo-Webapp-dev`). This repo's recorded baselines differ:
`tests/ui-agent/results/phase0/failures.txt` (parsed from `e2e-baseline.log`,
the earlier revision, dev server on port 3100) lists **35** workspace-cards
failures, and the authoritative pre-repair baseline `current-full.log` lists
**20** failures total, **6** of them workspace-cards. The owner chose to
enumerate per test from those logs (option a). The 35-row table below covers
`failures.txt` / `e2e-baseline.log`; Appendix B covers `current-full.log`.

Grouped causes, referenced below:

- **G1 — card never hydrated.** The hoisted fixture signed the one seeded user
  in through real `active_user_sessions`; each new context/worker invalidated
  the previous session, and the `/recommendations` mock lacked the `progress`
  block required for the engine-driven brief. Result: `daily-brief-card` never
  rendered, or its CTA/button was absent. Fixed by the per-context
  `active_user_sessions` mock, a valid `progress` block, and a state-driven
  bounded hydration wait.
- **G2 — ordinal `/transcript` mocks.** Responses were consumed by call order;
  a mode-start/focus request consumed the answer/start/resume response, leaving
  the composer locked or the action unserved. Fixed by classifying mocks on the
  request body.
- **G3 — product: inert chat layer (E-P1).** `App.tsx` passed a non-null
  `stageCard` even when no card was open, so the chat layer was inert in the
  no-card state. Fixed by passing `stageCard` only when `hasStageCard`.
- **G4 — stale locator/flow.** The test described an older DOM, label or
  copy; repaired against the current product.
- **G5 — harness navigation/load.** Fixture re-navigation or cold dev server
  under parallel workers; fixed by deterministic waits and `--workers=1`.

| # | Test (`e2e-baseline.log` line) | Baseline failure | Root cause | Group |
|---:|---|---|---|---|
| 1 | E-B1 (560) | `session-analytics` `img` `aria-label` not found | Stale analytics markup: current UI does not render an `img` child with that `aria-label`, and the fixture seeded no graded answers | G4 |
| 2 | E-A1 (602) | strict mode: two buttons named "Performance & Reports" | Non-exact locator matched the header and the "About Performance & Reports" info button | G4 |
| 3 | E-A3 (716) | `daily-brief-card` not visible | Card never hydrated | G1 |
| 4 | E1 (802) | `daily-brief-card` not visible | Card never hydrated | G1 |
| 5 | E-A2 (682) | `locator.evaluate` on brief button timed out | Card never hydrated | G1 |
| 6 | E2 (816) | `daily-brief-card` not visible | Card never hydrated | G1 |
| 7 | E3 (828) | `daily-brief-card` not visible | Card never hydrated | G1 |
| 8 | E4 (842) | `daily-brief-card` not visible | Card never hydrated | G1 |
| 9 | E9 (887) | click "start an interview simulation" timed out | Card never hydrated | G1 |
| 10 | E6 (858) | no `/transcript` request with `examAction: 'resume'` | Ordinal `/transcript` mock consumed the resume response | G2 |
| 11 | E7 (866) | no `/transcript` request with `examAction: 'new'` | Ordinal `/transcript` mock consumed the new-interview response | G2 |
| 12 | E10 (903) | click start timed out | Card never hydrated | G1 |
| 13 | E12 New interview (953) | click start timed out | Card never hydrated | G1 |
| 14 | E11 (923) | `page.goto` interrupted by another navigation | Fixture double-navigation race in `ensureAuthenticated` | G5 |
| 15 | E12 Study (943) | click start timed out | Card never hydrated | G1 |
| 16 | E12 Finish for now (967) | click start timed out | Card never hydrated | G1 |
| 17 | E12 Practice (933) | click start timed out | Card never hydrated | G1 |
| 18 | E14 (996) | `page.goto` timeout 30s | Cold dev server under parallel workers | G5 |
| 19 | E15 (1014) | click start timed out | Card never hydrated | G1 |
| 20 | E13 (981) | click start timed out | Card never hydrated | G1 |
| 21 | E16 (1027) | `daily-brief-card` `dir` not `rtl` | Card never hydrated; stale Arabic card assertion | G1, G4 |
| 22 | E17 (1062) | `daily-brief-card` not visible | Card never hydrated | G1 |
| 23 | E18 (1081) | `daily-brief-card` not visible | Card never hydrated | G1 |
| 24 | E19 (1145) | `daily-brief-card` not visible | Card never hydrated | G1 |
| 25 | E20 (1157) | `daily-brief-card` not visible | Card never hydrated | G1 |
| 26 | E21 (1173) | `centerpanel-input` not enabled after Resume | Ordinal `/transcript` mock consumed the resume response; composer stayed locked | G2 |
| 27 | E23 (1208) | click start timed out | Card never hydrated | G1 |
| 28 | E24 (1218) | `daily-brief-card` `dir` not `rtl` | Card never hydrated; stale Arabic card assertion | G1, G4 |
| 29 | E22 (1189) | click start timed out | Card never hydrated | G1 |
| 30 | E-D3 (1229) | dialog expected "Control how you practice", saw "Controls how you practice" | Stale copy in the test | G4 |
| 31 | E-D4c (1257) | click start timed out | Card never hydrated | G1 |
| 32 | E-P1 (1272) | `centerpanel-input` not enabled after Practice Mode | Inert chat layer (`stageCard` passed with no card) plus ordinal `/transcript` mocks | G3, G2 |
| 33 | E-P2 (1304) | `page.goto` timeout 30s | Cold dev server under parallel workers | G5 |
| 34 | E-E1 (1365) | click start timed out | Card never hydrated | G1 |
| 35 | E-P3 (1333) | `centerpanel-input` not enabled after Practice Mode | Inert chat layer plus ordinal `/transcript` mocks | G3, G2 |

The 35 rows are the log evidence for the fix groups already recorded in the
"Behavior change" section; no test was deleted, skipped or weakened.

## Appendix B — Authoritative baseline (`current-full.log`, 6 workspace-cards failures)

`current-full.log` is `58 passed, 20 failed`; the other 14 failures were
`workspace-layout` (5), `workspace-layout-screens` (1), voice (4), edge-cases
(2), lifecycle (1), visual-regression (1). The six workspace-cards rows:

| # | Test (`current-full.log` line) | Failure | Root cause | Group |
|---:|---|---|---|---|
| 1 | E-A1 (627) | `Study Materials` button not found | Stale mobile/locale locator map (non-exact names; collapsed mobile subsection expected present) | G4 |
| 2 | E-E1 (1430) | `centerpanel-input` fill timed out after first answer | Ordinal `/transcript` mock: mode-start/focus consumed the answer response and ended the session | G2 |
| 3 | E-A3 (760) | `centerpanel-input` fill timed out after banner brief | Ordinal `/transcript` mock plus shared session | G2, G1 |
| 4 | E12 Study (993) | `startInterviewSimulation`: `centerpanel-input` never enabled | Interview start response consumed by the preceding mode-start/focus request | G2 |
| 5 | E-P3 (1398) | `label:has-text("Practice Mode")` timed out | Right-panel modes/card never rendered: `/recommendations` mock lacked the required `progress` block and shared `active_user_sessions` signed the context out | G1 |
| 6 | E18 (1131) | `interview-report-card` not visible after answering | Last-answer transcript response was not served (ordinal mock), so completion did not open the report | G2 |

## Appendix C — E-P1 diagnosis

E-P1 (`a Practice set ends at its frozen size and offers next-step options`)
failed in the local harness on `expect(page.getByTestId('centerpanel-input')).toBeEnabled()`
after selecting Practice Mode. Diagnosis: **product bug plus harness defect**.

1. Product: `src/App.tsx` passed `stageCard` unconditionally, so when no card
   was open the chat layer was inert and never accepted input. Fixed by passing
   `stageCard` only when `hasStageCard`; covered by the existing App/card unit
   tests.
2. Harness: `/transcript` mocks were matched by call ordinal, so the focus
   submit consumed the learner's answer response and left the composer locked.
   Fixed by classifying mocks on the request body.

After both fixes E-P1 passes (`tests/ui-agent/results/phase0/ep1.log`,
`1 passed`).

## Change receipt

```text
Feature ID: SAFE-01; F-19 (workspace cards); F-02/F-03/F-07/F-12 (activity lifecycle and reports); E-1/E-2/E-3 (workspace layout)
Behavior change: No new feature. Repaired the local E2E harness and fixed the product defects it exposed: collapsed panel sections no longer overflow first-visit panels; report markers are openable while actions are locked; StrictMode activity hydration runs; ORT wasm URLs resolve to absolute same-origin paths; the chat layer is inert only when a stage card is open (E-P1); sr-only radio inputs no longer extend document scrollHeight (E-A2); useCardCoordinator reconciles a stale reducer account day when a render crosses midnight before the 60s rollover tick (F-19). Added SAFE-01 guard test and missing E-2 specs.
Files changed: src/App.tsx, src/components/ConversationHistory.tsx, src/components/MicConsentModal.tsx, src/components/RightPanel.tsx, src/components/cards/CardFrame.tsx, src/components/cards/CardHost.tsx, src/components/cards/report/InterviewReportContent.tsx, src/components/panels/PanelDisclosure.tsx, src/components/panels/PanelSection.tsx, src/components/panels/PanelSubsection.tsx, src/hooks/useCardCoordinator.ts, src/hooks/useLearningActivity.ts, src/hooks/useWhisper.ts, src/main.tsx, src/utils/ortWasmConfig.ts, src/workers/whisper.worker.ts, vite.config.ts, tests/e2e/**, tests/ui-agent/fixtures/uiTest.ts, tests/ui-agent/ui-acceptance.json, tests/ui-agent/specs/smoke/safety.spec.ts, docs/receipts/2026-12-16-Phase0-ui-agent-baseline-receipt.md, tests/ui-agent/reports/2026-12-18-6f42ba2/.
Tests added/updated: src/components/__tests__/ConversationHistory.test.tsx, src/components/cards/__tests__/ResumeAndNotStarted.test.tsx, src/components/panels/__tests__/PanelSection.test.tsx, src/hooks/__tests__/useCardCoordinator.test.tsx (account-day rollover regression), src/utils/__tests__/ortWasmConfig.test.ts, tests/e2e/** repairs + new E-2 specs, tests/e2e/safety.spec.ts (SAFE-01), tests/ui-agent/specs/smoke/safety.spec.ts.
Red evidence (test failed before): baseline current-full.log 58 passed / 20 failed; full-run-phase0-run1.log 82 passed / 3 failed; run2.log 81 passed / 4 failed; run3.log 84 passed / 1 failed (E3); E3 rollover red unit test state.accountDate stuck at 2026-11-29 (e3-rollover-red.log); per-fix red logs in tests/ui-agent/results/phase0/.
Green evidence (commands + result): focused fixes (fix3-focused.log 3 passed; fix4-focused.log 4 passed; fix-hardening-focused.log 2 passed; fix-e3-focused.log 4 passed; e3-rollover-green.log 12/12); full E2E run 4 (playwright test --workers=1): 85 passed, 0 failed, 0 skipped (43.9m), EXIT=0 (full-run-phase0.log, playwright-full.json stats expected 85 unexpected 0 flaky 0 skipped 0); npm run build exit 0 (build-phase0.log); npm run verify EXIT=0 (verify-final.log); check-ui-traceability.mjs and --phase 0 UI traceability OK.
Coverage delta: All files 76.98% statements / 75.64% branches / 74.57% functions / 76.98% lines; 183 test files passed, 1661 tests passed, 2 pre-existing integration skips; thresholds passed.
Risk / rollback: Low product risk (layout/card/voice startup/coordinator rollover; regression tests added); harness risk limited to tests/e2e fixtures; no schema, auth, or API contract changes. Rollback: revert this commit.
Docs updated: this receipt; tests/ui-agent/ui-acceptance.json (SAFE-01 passing); tests/ui-agent/reports/2026-12-18-6f42ba2/ run report. docs/DATABASE.md and feature registry unchanged.
```
