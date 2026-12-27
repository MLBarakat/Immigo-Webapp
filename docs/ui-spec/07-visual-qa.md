---
id: UI-VISUAL-01
title: Visual QA, gallery and quality budgets
status: Draft
owner: Product owner
reviewed: 2026-12-27
commit: ef9f86d
features: [F-18, F-19]
adrs: [0009]
sources: []
scenarios: [VIS-01]
snapshots:
  - desktop-arabic-dark-daily-brief-ui-visual.png
  - desktop-dark-daily-brief-ui-visual.png
  - desktop-dark-mode-picker-ui-visual.png
  - desktop-light-account-settings-ui-visual.png
  - desktop-light-auth-sign-in-ui-visual.png
  - desktop-light-auth-sign-up-ui-visual.png
  - desktop-light-daily-brief-ui-visual.png
  - desktop-light-mode-picker-ui-visual.png
  - desktop-light-notifications-ui-visual.png
  - phone-light-chat-brief-ui-visual.png
  - phone-light-controls-ui-visual.png
  - phone-light-library-ui-visual.png
supersedes: null
open_questions:
  - The gallery route (plan §9.1) is not built yet; targeted and nightly gallery tiers wait for it.
  - Quality-budget thresholds need two weeks of measurements before they are committed (plan §9.3).
  - Firefox stays best-effort nightly per Q8; no `ui-firefox` project exists yet.
---

# Visual QA, gallery and quality budgets (Phase 5, plan §9)

This file records the visual QA gate as it exists in the repo. It is **Draft** pending owner review; it does not approve any visual change. Where the plan and this file disagree, `docs/CONSTITUTION.md`, `AGENTS.md` and the approved plan §19 win.

## 1. Current state

| Item | State |
|---|---|
| Visual test project | `ui-visual` in `playwright.config.ts` (Chromium, 1440×900, tolerance `maxDiffPixelRatio: 0.01`) |
| Visual scenarios | `VIS-01` (`tests/ui-agent/specs/visual/visual.spec.ts`), 12 baselines under `tests/ui-agent/specs/visual/__screenshots__/visual.spec.ts/` |
| Pinned renderer | `mcr.microsoft.com/playwright:v1.65.2-jammy`; the image tag must equal the installed `@playwright/test` version |
| PR gate | `.github/workflows/ui-agent.yml` runs the smoke visual job and the baseline-change check |
| Nightly | `.github/workflows/ui-agent-nightly.yml` runs `ui-desktop`, `ui-mobile`, `ui-webkit` (no visual job yet) |
| Visual QA authority | This file (`UI-VISUAL-01`); the baseline images are approved artifacts |
| Snapshot naming | Each visual test title carries the scenario ID, spec ID and spec version (`VIS-01` · `UI-VISUAL-01 v1`) |

The `ui-visual` project refuses to run without `PW_VISUAL_WS`. Local commands are in `tests/ui-agent/README.md`.

## 2. Tiered visual gate (plan §9.2)

| Tier | When | Scope | Browser | Status |
|---|---|---|---|---|
| Smoke | every PR | the 5 existing `ui-visual` tests | Chromium in the pinned Docker image | wired in `ui-agent.yml` (`visual-smoke` job) |
| Targeted | PR touching a component with a contract | gallery snapshots of that component × {light, dark} × {en, ar} × {desktop, phone} | Chromium in the pinned image | waits for the gallery (§4) |
| Nightly | schedule | full gallery and journeys across the viewport matrix | Chromium + WebKit | waits for the gallery; `ui-webkit` full tier runs nightly |
| Release | tag or manual | everything, including 200 % zoom and forced-colors | per the owner's support policy (Q8: Chromium + WebKit blocking; Firefox best-effort nightly) | manual runbook; no `ui-firefox` project yet |

The PR workflow runs two visual jobs:

- `visual-baseline-policy` runs `node scripts/check-visual-baseline-change.mjs` with the PR labels and body.
- `visual-smoke` starts local Supabase, starts the pinned container `mcr.microsoft.com/playwright:v1.65.2-jammy` as a Playwright server on port 3100, and runs `npx playwright test --project=ui-visual --workers=1` with `PW_VISUAL_WS=ws://127.0.0.1:3100/`.

**Not yet proven in CI:** the workflow edits passed local script checks only; no GitHub Actions run was watched. The first PR run must be reviewed. If the job fails, fix the job, not the baseline.

## 3. Baseline approval protocol (D7)

A baseline change is approved only when all three hold:

1. **Linked spec change or C3 note.** The PR changes a file under `docs/ui-spec/` or its body contains a `C3` note.
2. **Human reviewer.** A person reviews every changed image; an agent never approves its own baseline.
3. **PR label `visual-change`.**

`scripts/check-visual-baseline-change.mjs` enforces (1) and (3) for any changed file under `__screenshots__/` with an image extension. It exits 1 and names the missing item. The script reads `--changed-files`, `--labels`, `--note`, or the env vars `VISUAL_CHANGED_FILES`, `PR_LABELS`, `PR_BODY`; without an explicit list it runs `git diff --name-only <base>...HEAD`.

Snapshot changes never go through `--update-snapshots` without an approved spec change. The old images stay in git history for rollback.

## 4. UI gallery (plan §9.1, dev-only)

Per Q8 the gallery is a **custom dev-only route**, not Storybook. It must:

- not ship in `dist` (production build keeps `index.html` as its only entry);
- render each shared component from its **real source**, not copies;
- provide controls for theme (light/dark), locale (`en-US`, `ar-SA`, `es-ES`, `fr-FR`), direction, content length and state;
- have no runtime dependency added.

**Status:** built (2026-12-27). Entry: `gallery.html` → `src/gallery/main.tsx` → `src/gallery/GalleryApp.tsx`. Run `npm run dev` and open `/gallery.html`. The production build keeps `index.html` as its only entry, so the gallery is not in `dist`; `src/gallery/**` is excluded from coverage. `tests/governance/ui-gallery.test.ts` locks the entry, the real-source imports, the coverage exclusion and the controls.

Controls: theme (light/dark), locale (`en-US`, `ar-SA`, `es-ES`, `fr-FR`), direction (`auto`/`ltr`/`rtl`), content length (`short`/`long`) and state (`default`/`busy`/`disabled`).

Coverage by contract family:

- **contract 1: card system** — `Button`, `CardFrame` (brief, resume, report tones; footer grid; Details; dismiss), `CardActionGrid` (3 and 4 actions; single column), `ReasonChips`, `ActivityInProgressBanner`.
- **contract 2: composer and activity** — `ChatInput`, `EndedComposer` (all six situations), `ActivityExitButton` (all three modes; with and without progress; busy), `ActivityExitDialog`.
- **contract 3: panel primitives** — `PanelLayoutProvider`, `PanelStack`, `PanelSection`, `PanelSubsection`, `HelpPopover` (in the header help trigger and in the body).
- **contract 4: overlays** — `PrivacyModal`, `TermsModal`, `AppLoadingOverlay`, `ActivityExitDialog` (one overlay at a time in a bounded stage so focus traps do not stack).

Not in the gallery yet: portal-based overlays (`MicConsentModal`, `NotificationsPanel`, `MobileMenuOverlay`, settings/subscription/onboarding shells), full-page `CenterPanel`/`LeftPanel`/`RightPanel` compositions, the live cards (`DailyBriefCard`, `WelcomeBackCard`, `ResumeInterviewCard`, `InterviewNotStartedCard`, `SessionSummaryCard`, `InterviewReportCard`) which need server payloads, and report/analytics charts. Targeted and nightly gallery tiers stay unwired until those exist.

## 5. Quality budgets (plan §9.3, GAP-22)

Measure first, then set thresholds. The one-time measurement task covers three device classes (desktop, tablet, phone) and records:

- **CLS** (layout shift), **INP** (interaction latency), **LCP** (largest content paint), long-task total;
- JS bundle size, split into the app shell and lazy voice assets (the app ships transformers/ONNX/VAD);
- image weight.

`tests/e2e/performance.spec.ts` is the existing harness; extend it rather than adding a parallel suite. Thresholds are committed only after two weeks of measurements; no threshold is committed yet.

**First measurements (2026-12-27):** production preview build (`vite build --mode e2e`), local Supabase, Chromium headless on the local Windows dev machine, seeded E2E user, one cold load per viewport, notifications bell clicked for INP. One run only; not a CI baseline and not a threshold. Full JSON is attached to the run artifact; receipt `docs/receipts/2026-12-27-Phase5b-quality-budget-measurements-receipt.md`.

| Device (viewport) | LCP | CLS | INP | Long tasks | DCL / load |
|---|---|---|---|---|---|
| desktop 1440×900 | 1165 ms | 0.0293 | 184 ms | 1421 ms / 5 | 680 / 682 ms |
| tablet 768×1024 | 1362 ms | 0.0715 | 112 ms | 1185 ms / 5 | 935 / 936 ms |
| phone 390×844 | 1133 ms | 0.0001 | 152 ms | 1231 ms / 5 | 767 / 767 ms |

Resource weight was the same on all three viewports: app shell JS **2,454,214 B**, voice JS **300 B**, wasm **12,940,929 B**, CSS **94,968 B**, images **135,614 B**, other **132,072 B**, total **15,758,097 B**.

How to repeat (source `.env.e2e` first; the shell may hold a hosted `VITE_SUPABASE_URL` that would override the mode file):

```
set -a; . ./.env.e2e; set +a
npx vite build --mode e2e
npx vite preview --mode e2e --port 4173 --strictPort &
E2E_BASE_URL=http://localhost:4173 npx playwright test tests/e2e/performance.spec.ts --project=chromium --workers=1 -g "first measurements"
```

Limits of the first run: one machine, one run, headless Chromium only, dev-mode onboarding/engine mocks not used; the wasm bytes are the ONNX runtime loaded at startup (they dominate the total) and need review before any budget is set.

## 6. Related tests

- `tests/governance/ui-visual-gate.test.ts` — baseline protocol script, pinned image version, PR job wiring, snapshot naming, this doc.
- `tests/ui-agent/specs/visual/visual.spec.ts` — `VIS-01` baselines.
- `npm run verify:governance` runs the governance test with the other UI ratchets.
