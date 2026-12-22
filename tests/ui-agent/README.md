# tests/ui-agent

Persona-seeded UI test platform for AI agents and humans. Start with `runbooks/AGENT_RUNBOOK.md`; the plan is `docs/plans/ImmiGO_AI_Agent_UI_Testing_Plan_v1.md`.

## Layout

| Path | Purpose |
|---|---|
| `ui-acceptance.json` | Scenario registry: id, category, tier, phase, persona, anchors, expected outcome, `status`, `spec`. Source of truth for coverage. |
| `specs/smoke/` | The 21 smoke scenarios (every PR). |
| `specs/workflows/` | Business workflows WF-01…WF-07, WF-11 (`workflows/workflows.json` lists the steps). |
| `specs/features/<category>/` | Per-feature scenarios (auth, onboarding, header, left, right, center, cards, interview, practice, settings, mobile, resilience). |
| `fixtures/` | `uiTest` (persona seed, frozen clock, engine-driven API mocks, sign-in), `uiActions` (shared flows), `layoutAssertions` (geometry), `apiMocks`. |
| `seed/` | `seedPersona` (local Supabase only; refuses a non-local URL) and the engine-expectation CLI. |
| `scripts/` | `check-ui-traceability.mjs`, `summarize-run.mjs` (plain Node, no dependencies). |
| `reports/<date>-<sha>/` | Committed run reports (`run-report.json`, `findings.json`, `report.md`). |
| `results/` | Raw run output. Not committed except where a receipt cites it. |

## Running

Local Supabase only (API 127.0.0.1:55321). Playwright projects: `ui-desktop`, `ui-mobile` (see `playwright.config.ts`).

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

## Status

Phase 0–2 scenarios are passing. Phase 3 adds the remaining modals, settings, notifications, resilience and composer edge cases; see the latest `reports/` entry and `docs/receipts/` for the current verdict and open findings.
