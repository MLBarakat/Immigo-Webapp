# tests/ui-agent

Persona-seeded UI test platform for AI agents and humans. Start with `runbooks/AGENT_RUNBOOK.md`; the plan is `docs/plans/ImmiGO_AI_Agent_UI_Testing_Plan_v1.md`.

## Layout

| Path | Purpose |
|---|---|
| `ui-acceptance.json` | Scenario registry: id, category, tier, phase, persona, anchors, expected outcome, `status`, `spec`. Source of truth for coverage. |
| `specs/smoke/` | The 21 smoke scenarios (every PR). |
| `specs/workflows/` | Business workflows WF-01…WF-07, WF-11 (`workflows/workflows.json` lists the steps). |
| `specs/features/<category>/` | Per-feature scenarios (auth, onboarding, header, left, right, center, cards, interview, practice, settings, mobile, resilience, locale, a11y, theme). |
| `specs/visual/` | Screenshot baselines (VIS-01). Docker only, see below. |
| `fixtures/` | `uiTest` (persona seed, frozen clock, engine-driven API mocks, sign-in), `uiActions` (shared flows), `layoutAssertions` (geometry), `apiMocks`. |
| `seed/` | `seedPersona` (local Supabase only; refuses a non-local URL) and the engine-expectation CLI. |
| `scripts/` | `check-ui-traceability.mjs`, `summarize-run.mjs` (plain Node, no dependencies). |
| `reports/<date>-<sha>/` | Committed run reports (`run-report.json`, `findings.json`, `report.md`). |
| `results/` | Raw run output. Not committed except where a receipt cites it. |

## Running

Local Supabase only (API 127.0.0.1:55321). Playwright projects: `ui-desktop`, `ui-mobile`, and `ui-visual` (Docker only, below) (see `playwright.config.ts`).

```
npm run test:ui:desktop        # ui-desktop, 1 worker
npm run test:ui:mobile         # ui-mobile, 1 worker
npm run test:ui:agent          # both
npx playwright test --project=ui-desktop -g "HDR-06"   # one scenario
node tests/ui-agent/scripts/check-ui-traceability.mjs --phase 3
```

If a dev server is already running in e2e mode (`vite --mode e2e`), set `E2E_BASE_URL=http://localhost:3000` to reuse it. Without it, Playwright starts its own and never reuses an older one, because an older one may point at a hosted project.

Specs run serially: every test seeds and then cleans up its own persona user in the shared local database.

## Writing specs: things that already cost time

- **Select vs Begin.** Clicking a Learning Mode label only *selects* it. If that mode is already selected (several personas arrive with Practice or Interview preselected), the click is a no-op and the composer stays locked until **Begin** is pressed. `startPracticeMode` and `startStandardInterview` handle both cases; use them rather than clicking labels.
- **Which card shows.** First open of the day shows the Daily Brief. After any ended activity on the same day a reload shows the same-day *Welcome back* card instead (F-19), and after a gap of two or more days the gap card. Wait for the card you expect; do not use a one-shot `isVisible()` check, because the card arrives after a fetch and the check races it.
- **Collapsed subsections.** Question Bank, Daily Progress Reports and similar controls live in collapsed subsections. Call `openSubsection(page, '<layoutKey>')` first.
- **Notification mailbox.** It is device-local (`immigo_notifications_<userId>` in localStorage). The app writes its own welcome item shortly after sign-in; wait for the bell badge before overwriting storage, or the app overwrites your seed.
- **Mark all as read** is disabled, not removed, when nothing is unread.
- Title every test with its scenario ID, and add the ID to `ui-acceptance.json` before the first run. The traceability script fails on IDs that are unknown, but it cannot tell when an ID that already exists is reused for a different behaviour (that happened once with `CTR-11`), so search `ui-acceptance.json` for the next free number before choosing one.

## Visual baselines (VIS-01)

Pixels depend on the browser build and its fonts, so the baselines in `specs/visual/__screenshots__/` are rendered only by the pinned image `mcr.microsoft.com/playwright:v1.65.2-jammy`. The image version must match the `@playwright/test` version in `package.json`; change both together and regenerate. The `ui-visual` project refuses to run without `PW_VISUAL_WS`.

The browser runs in the container, the tests and the dev server on your machine; `exposeNetwork: '<loopback>'` lets the container browser reach `localhost:3000` and the local Supabase.

```
docker run -d --rm --name pw-visual -p 3100:3100 --ipc=host mcr.microsoft.com/playwright:v1.65.2-jammy npx -y playwright@1.65.2 run-server --port 3100 --host 0.0.0.0
PW_VISUAL_WS=ws://127.0.0.1:3100/ npx playwright test --project=ui-visual --workers=1                    # compare
PW_VISUAL_WS=ws://127.0.0.1:3100/ npx playwright test --project=ui-visual --workers=1 --update-snapshots  # re-render; review the images in the diff
docker stop pw-visual
```

Update baselines only for an intended visual change, and review every changed image before committing. The PR must carry the `visual-change` label and either a linked change under `docs/ui-spec/` or a `C3` note in the PR body; `node scripts/check-visual-baseline-change.mjs` enforces this (plan §9.2, D7; see `docs/ui-spec/07-visual-qa.md`).

On pull requests `.github/workflows/ui-agent.yml` runs the policy check (`visual-baseline-policy`) and the smoke visual tier (`visual-smoke`) with the same pinned image and local Supabase.

## Accessibility and locale specs

- `a11y.spec.ts` uses `@axe-core/playwright` (dev dependency) with the `wcag2a` and `wcag2aa` tags and fails on serious or critical violations. Axe's `color-contrast` rule is also what THM-01 runs in light and dark.
- `locale.spec.ts` takes control names from the shipped catalogs through `fixtures/i18nAssertions.ts`, and scans every visible string for raw keys, `{{placeholders}}`, `undefined`, `NaN` and `[object Object]`.
- Arabic keeps the document `dir="ltr"` on purpose (`src/i18n/index.ts`); individual surfaces opt into RTL. I18N-02 pins both facts.
- Dialog queries: the Daily Brief card also has `role="dialog"` (non-modal), so use `[role="dialog"][aria-modal="true"]` to find modal dialogs.

## Playwright Test Agents (Phase 5)

`npx playwright init-agents --loop=claude --project=ui-desktop` created `.claude/agents/playwright-test-{planner,generator,healer}.md`, `.mcp.json` (the `playwright-test` MCP server, started with `npx playwright run-test-mcp-server`), `specs/` (plans) and `tests/ui-agent/specs/seed.spec.ts` (signs the P03 persona in with the frozen clock and engine mocks).

- **Planner** explores a local build and writes a plan into `specs/`. **Generator** turns a plan into a spec that follows this README. **Healer** may only repair locators.
- The generated agent files were edited: the healer's default of marking failures `test.fixme()` and "make the test pass" was removed, and every agent now carries the project rules (local only, no invented commands, scenario IDs in `ui-acceptance.json`). Re-running `init-agents` overwrites those edits; review the diff first.
- Findings from an exploratory session become a deterministic spec in the normal tiers (RES-05 came from the first one). An agent never changes an assertion, a baseline or the registry on its own.

## Status

Phase 0–2 scenarios are passing. Phase 3 adds the remaining modals, settings, notifications, resilience and composer edge cases; see the latest `reports/` entry and `docs/receipts/` for the current verdict and open findings.

## CI, WebKit and performance (Phase 6)

- **Per-PR gate:** `.github/workflows/ui-agent.yml` runs when a PR touches `src/`, `amplify/`, `supabase/`, `tests/ui-agent/` or the Playwright setup. It starts local Supabase, runs the **smoke tier** on `ui-desktop` and `ui-mobile` (`tests/ui-agent/specs/smoke`, one retry), runs `check-ui-traceability`, and uploads the report. It is a separate job from `Verify` and `E2E Tests`.
- **Nightly:** `.github/workflows/ui-agent-nightly.yml` runs the full `ui-desktop` + `ui-mobile` tier and the `ui-webkit` project (desktop Safari engine) as two jobs, each with `--retries=1` and a `summarize-run` report artifact (30 days).
- **WebKit scope:** `ui-webkit` skips CTR-03, CTR-04, CTR-08, CTR-17, MOD-04 and MOD-06 (`grepInvert` in `playwright.config.ts`) because their setup is Chromium-only; they still run on `ui-desktop` and `ui-mobile`.
- **WebKit locally:** `npx playwright install webkit`, then `npx playwright test --project=ui-webkit --workers=1`.
- **Visual baselines:** the PR workflow runs the policy check and the 5 `ui-visual` smoke tests in the pinned Docker image (see the visual section and `docs/ui-spec/07-visual-qa.md`). Nightly and targeted gallery tiers are not wired yet.
- **Legacy E2E workflows** now pass `--project=chromium`, because a bare `playwright test` also selects the UI projects, which have their own workflows.
- **PERF-01:** a signed-in reload must reach an interactive workspace within `UI_PERF_INTERACTIVE_BUDGET_MS` (default 8000 ms; first measurements 1.5–2.6 s). The measured time is attached to the test.
- **`npm run test:perf`** keeps its 50 ms `computePlan` p95 budget. It can fail on a heavily loaded machine; rerun it on a quiet one before treating it as a regression.
- **Local Node adapter (FST-01):** `tests/ui-agent/seed/recommendationAdapterServer.ts` serves the production recommendation handler over `node:http` (run through tsx) against local Supabase; it refuses any non-local `SUPABASE_URL`. `fixtures/localRecommendationAdapter.ts` starts it and forwards the browser's `/recommendations` to it (`useRealRecommendationHandler(page, adapter)`). Only this Lambda runs locally: `deleteAccount` has no AWS client but needs no adapter yet, while `transcript` and `aggregateSession` use Bedrock/Polly and stay mocked.

## Which suite owns what (legacy `tests/e2e` vs the UI tier)

One suite is authoritative per area. Retired legacy specs are removed from the tree (git history keeps them); the mapping is in `docs/receipts/2026-12-23-Legacy-e2e-retirement-receipt.md`.

| Area | Authoritative | Legacy status |
|---|---|---|
| Sign-in, sign-up, sign-out, account switch | UI tier (AUTH-*) | `auth.spec.ts` retired |
| Settings persistence across reload | UI tier (MOD-01, MOD-09) | `settings-persistence.spec.ts` retired |
| Text conversation round trip | UI tier (PRC-*, WF-*) | `text-roundtrip.spec.ts` retired |
| Harness safety (non-local Supabase refused) | UI tier (SAFE-01) | `safety.spec.ts` retired |
| Workspace screenshots (first visit, Library, Arabic) | UI tier (VIS-01 baselines, I18N-02) | `workspace-layout-screens.spec.ts` retired |
| Workspace cards (F-19) | UI tier (INT-10..19, CRD-16..35, CTR-16) | 40 of 44 legacy cases retired. **Kept:** E-B1, E-A1, E-A2, E-A3 (computed-style layout and analytics matrix; see the port receipt). |
| Workspace layout E-1.x (viewport buckets, collapse per device class, popover in viewport) | Legacy | **Kept**, no UI-tier equivalent. |
| Edge cases (empty transcript, rapid clicks) | Legacy | **Kept**: only long input and back/forward have UI-tier twins. |
| Visual regression (auth page, workspace) | UI tier (`ui-visual`, 12 baselines incl. sign-in and sign-up) | `visual-regression.spec.ts` (Percy) retired. The `@percy/playwright` dependency is now unused; removing it needs approval. |
| **Voice pipeline** (mic, VAD, Whisper, transcription flow, voice errors, permission denied, voice round trip) | UI tier (CTR-03, CTR-04, CTR-17 real civics clip; rest legacy) | Legacy kept for flows not covered by the UI tier (Chromium fake media). |
| **Soak, chaos, network chaos, multi-tab lifecycle, infinite scroll, heap growth** | Legacy only | Kept; not covered by the UI tier. |

Server behaviour (grading, `used_hint`, idle cap, recommendation engine) is owned by the unit, flow and eval suites. The full-stack scenarios (FST-01, PRV-01) and the integration test `tests/integration/rls.crossUser.test.ts` own the real handler, the real database and row-level security.
