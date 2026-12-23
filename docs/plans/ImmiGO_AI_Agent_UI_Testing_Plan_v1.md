# ImmiGO — AI-Agent UI Testing Plan (v1)

Based on: iteration 42 (`Immigo-Webapp-dev`), static inspection only. Nothing in the app was built, run, linted or tested for this plan. Counts below come from reading the code.

This plan is **agent-agnostic**. Any agent that can read files, run shell commands and drive Playwright (Claude Code, Codex, Gemini CLI, Cursor, a human) can follow it. The contract is files and commands, not a vendor feature.

---

## 1. Goal

One repeatable way to answer "does the app work from the learner's point of view?", for every button and section, on every PR and at the end of the implementation, with:

- fixed **business workflows** (what a learner is trying to do),
- fixed **seeded personas** (who is doing it, with what history),
- a **scenario catalogue** (101 scenarios) mapped to every UI area,
- **structured output** (run report and findings as JSON) that an agent can read and act on,
- a **triage and fix loop** so an agent can report issues and fix them straight away, under rules.

Start simple (a 21-scenario smoke tier), add sophistication per phase.

## 2. What iteration 42 already gives us

| Area | State in it42 | Consequence |
|---|---|---|
| Playwright | 1.65.2, one `chromium` project, `testDir tests/e2e`, 2 retries on CI, html/line/junit reporters | Build on it; add projects, do not replace |
| Auth | `global-setup.ts` logs in one seeded user through the UI and saves storage state | Extend to one storage state per persona |
| Safety | Config refuses non-local Supabase; `global-setup` reads the URL the app actually booted with. **Not yet proven against a remote server** (receipt PR-E part 2) | Phase 0 must prove it with a negative test (SAFE-01) |
| Specs | 17 files, about 70 tests. `workspace-cards.spec.ts` (1166 lines, 34 tests) has **28 failures** against the redesigned UI | Phase 0 repairs or retires them; a red baseline makes agent results meaningless |
| Natural end | E-P1 fails (no Session Summary card, composer not enabled) in the local harness; E-P2, E-P3 not run | Phase 0 must diagnose: product bug or harness gap |
| Missing | E-2 specs (exit per mode, ended input, Resume after Exit, Welcome back, next-day interruption, account switch); E-3 screenshots | Covered by PRC-06, CTR-11/12, CRD-05/06, AUTH-05 |
| Data | `supabase/seed.sql` empty; `scripts/seed-e2e-user.mjs` makes one user | Replace with a persona seeder |
| Mocks | `setupCards()` fixture in `workspace-cards.spec.ts` mocks `/recommendations`, `/transcript`, `/complete-session`, `/rest/v1/**`, uses `page.clock` | Reuse the idea; move to shared fixtures |
| Engine | Pure TypeScript (`computePlan`, `selectNextItem`, `buildEnginePlan`, `computeSetPlan`); `eval/recommendation/runner.ts` has a seeded learner simulation | Test-process mocks call the real engine, so expected values are not hand-typed |
| Test ids | 104 distinct `data-testid` values; header buttons use aria-labels | Prefer role/label; use test ids for cards and panels |
| Visual | Percy in `visual-regression.spec.ts` (2 snapshots) | Replace with local `toHaveScreenshot` baselines (no SaaS needed); Percy optional |
| Not present | `@axe-core/playwright`, `.mcp.json`, agent config, UI traceability | Axe needs explicit approval (AGENTS.md: no new runtime dependency; this would be a dev dependency, still ask) |
| Recommendation Lambda | `amplify/functions/recommendation/handler.ts` imports only Supabase (no Bedrock or Polly) | A local Node adapter for it looks feasible (Phase 6). `[UNKNOWN → needs: check the other Lambdas for AWS clients]` |

## 3. Principles

1. **Local only, dev branch only.** No hosted Supabase, no `supabase link/db push/db pull/migration repair`, no `main`, no deploy. Enforced in code (guard) and in the runbook.
2. **Deterministic first, AI second.** Pass/fail comes from Playwright assertions. AI agents plan, write, run, triage, fix and review; they never decide a pass on their own judgement. Anything an AI finds becomes a deterministic spec.
3. **Business workflow first.** Specs are organised by what a learner does (workflows), with per-feature scenarios underneath.
4. **Seeded data, frozen time.** Real local Supabase rows per persona, `page.clock` fixed at `2026-12-14T15:00:00-05:00`, seeded RNG. No test depends on today's date.
5. **Expected values come from the engine, not from memory.** Mock responses and expected numbers are produced by importing the real pure engine over the persona data. This is importing, not copying, production logic (AGENTS.md).
6. **Never weaken a test to get green.** No deleting, skipping or loosening assertions, no `|| true`, no `continue-on-error`. A healer agent may fix locators, never assertions.
7. **Every test title starts with its scenario ID.** A script checks traceability both ways.
8. **Evidence on every failure**: screenshot, trace, aria snapshot, console errors, failed requests.
9. **Start simple.** Each phase has an exit criterion; do not start phase N+1 until N passes.

## 4. Architecture (three layers)

```
Layer 1  Deterministic suite (blocking)       Playwright specs, personas, geometry/visual/a11y assertions
Layer 2  Agent-assisted authoring and repair   Planner / generator / healer (Playwright Test Agents) or any agent following the runbook
Layer 3  Agent exploration and review          Playwright MCP exploratory runs, screenshot review vs mockups (advisory, non-blocking)
```

Only Layer 1 can fail a PR. Layers 2 and 3 produce specs and findings.

### 4.1 Data strategy

| Data | How | Why |
|---|---|---|
| User-owned rows (settings, activities, answers, exams, reports, snapshots) | Real rows in **local** Supabase, inserted with the service role by `seedPersona()` | The UI reads these through RLS; real rows prove RLS and queries |
| Auth users | One per persona (`ui-<persona>@immigo.test` style, see `personas.json`), created via the Admin API like `seed-e2e-user.mjs` | Isolation; parallel workers |
| API Gateway endpoints (`/recommendations`, `/transcript`, `/complete-session`, activity summary, mock-exam feedback) | `page.route` in the test process, responses computed by the real engine over the same persona data. Bedrock/Polly are never called | No cloud credentials in CI |
| Time | `page.clock.install` | Streaks, "today", idle cap, timers |
| Audio | Existing fake media stream flags and WAV helper | Mic flows |

Each test starts with `resetPersona(id)` (delete children before parents, re-insert). Personas never share users, so `fullyParallel` is safe.

### 4.2 Personas (13)

| ID | Learner | Exercises |
|---|---|---|
| P00-anon | Signed out | Auth, legal modals |
| P01-new | Brand new, onboarding pending | Welcome, onboarding, empty states |
| P02-day0 | Onboarded, no activity | First recommendation, interview not started |
| P03-struggling | Mid-week, weak answers, due mastery | Next step, mastery, set sizing, summary (default persona) |
| P04-final-week | On track, final week | Coverage, reports, goal change |
| P05-returning | Away 6 days | Welcome back, brief, card stage |
| P06-special-65-20 | 65/20 exception | Reduced plan and copy |
| P07-interview-paused | Interview at question 7 | Resume, cross-version resume |
| P08-interview-done | Completed interview | Interview Report |
| P09-budget-met | Daily budget met | Bonus offer |
| P10-very-active | Far past soft guidance | Calendar, long chat, soft guidance |
| P11-arabic | P03 in ar-SA | RTL |
| P12-es | P03 in es-ES (fr-FR by override) | Long strings |
| P12-disposable | Created and deleted in the test | Delete account |

Seed contents per persona: `tests/ui-agent/personas/personas.json`. Column names must be verified against `docs/DATABASE.md` when implementing; the skeleton does not guess them.

### 4.3 Business workflows (14)

| ID | Workflow | Persona | Scenarios chained |
|---|---|---|---|
| WF-01 | First-time learner: sign up → onboarding → first practice → summary | P01-new | AUTH-03, ONB-01..03, RGT-01, RGT-02, PRC-01, CRD-10 |
| WF-02 | Daily routine: brief → practice → natural end → summary → bonus → finish | P09-budget-met | CRD-03, RGT-02, PRC-01, CRD-10, CRD-11, PRC-03, CRD-12 |
| WF-03 | Struggling learner remediation | P03-struggling | LFT-03, RGT-07, PRC-02, PRC-01, LFT-01 |
| WF-04 | Full mock interview | P02-day0 | CRD-07, INT-01, INT-02, CRD-08 |
| WF-05 | Interrupted interview and resume | P07-interview-paused | CTR-11, INT-03, CRD-06, INT-05, CRD-08 |
| WF-06 | Returning after a gap | P05-returning | CRD-05, CRD-03, RGT-01, PRC-01 |
| WF-07 | Weekly goal management | P04-final-week | RGT-08, RGT-09, PRC-01 |
| WF-08 | Reports | P04-final-week | LFT-05 |
| WF-09 | Personalisation and settings | P02-day0 | MOD-01, RGT-10, MOD-09, LFT-07 |
| WF-10 | Account lifecycle | P12-disposable | AUTH-01, AUTH-04, AUTH-05, MOD-02, MOD-03 |
| WF-11 | Mobile learner | P03-struggling | MOB-01, RGT-11, PRC-01, CRD-02, MOB-02 |
| WF-12 | Degraded conditions | P03-struggling | RES-01..04 |
| WF-13 | Special 65/20 learner | P06-special-65-20 | PRC-04, CRD-10 |
| WF-14 | Arabic RTL journey | P11-arabic | ONB-04, I18N-02, CRD-15 |

Machine-readable: `tests/ui-agent/workflows/workflows.json` (every scenario ID and persona in it is validated).

## 5. File structure

```
tests/ui-agent/
  README.md
  ui-acceptance.json          # source of truth: scenarios, tier, phase, status, viewports
  personas/personas.json
  workflows/workflows.json
  schemas/                    # finding, run-report, persona (JSON Schema)
  fixtures/                   # uiTest.ts, apiMocks.ts, layoutAssertions.ts, clock, locale/theme helpers
  seed/seedPersona.ts         # service-role seeder, local-only guard
  specs/
    smoke/                    # tier smoke, phase 1
    workflows/                # WF-xx journeys
    features/<category>/      # per-feature scenarios (auth, header, left, right, centre, cards, interview, settings, mobile)
    quality/                  # a11y, i18n, visual, resilience
  runbooks/AGENT_RUNBOOK.md   # what any agent follows
  scripts/                    # check-ui-traceability.mjs, summarize-run.mjs
  results/                    # git-ignored raw output (traces, screenshots)
  reports/                    # committed run reports per milestone: YYYY-MM-DD-<sha>/run-report.json, findings.json, report.md
docs/plans/ImmiGO_AI_Agent_UI_Testing_Plan_v1.md
```

Playwright config additions (Phase 1, needs approval because CI/config files are governed): new projects `ui-smoke` (desktop), `ui-mobile` (390×844), later `ui-rtl`, `ui-webkit`; reporter `json` to `tests/ui-agent/results/playwright.json`; `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`. Existing `chromium` project and `tests/e2e` stay untouched until Phase 0 is done.

## 6. Structured output

- **Run report** (`run-report.json`, schema in `schemas/run-report.schema.json`): run id, git branch and sha, env (Supabase URL and `localOnlyVerified: true`), tier, totals, per-scenario result, findings, verdict PASS/FAIL/BLOCKED.
- **Finding** (`schemas/finding.schema.json`): `UIF-NNNN`, severity P0–P3 (same rubric as FOUNDRY), category (functional, layout, visual, a11y, i18n, data-mismatch, performance, safety, test-defect), scenario, persona, viewport, locale, expected, actual, steps, evidence (screenshot, trace, aria snapshot, console errors, failed requests), suspected files, classification (product-bug, test-defect, env-flake, spec-ambiguity), status, fix (branch, commit, regression spec).
- **Human report** `report.md`: verdict, table by category, open findings with screenshots, coverage vs `ui-acceptance.json`, what was not run.
- `summarize-run.mjs` converts Playwright's JSON into the first two (tested on a fake input; real runs not yet done).

Severity mapping: P0 = safety/data-loss/auth or wrong data shown to the learner; P1 = core flow blocked; P2 = feature wrong or layout broken; P3 = cosmetic.

## 7. Phased roadmap

Each phase ends only when its exit criteria pass. Effort figures are not estimated here; no evidence yet.

### Phase 0 — Baseline and safety (precondition)
Work: prove the local-only guard with a negative test (SAFE-01: start with a hosted-looking URL, expect abort before any request); repair or retire the 28 stale `workspace-cards` failures (retire only with owner approval, with receipts, never silently); diagnose E-P1 (product bug vs harness gap) and write the E-2 specs that do not exist; make `npm run test:e2e` green on a clean local stack.
Exit: SAFE-01 passes; existing E2E suite green locally with zero skipped-to-pass; E-P1…E-P3 pass or each has a filed finding with owner decision; receipt issued.

### Phase 1 — Structure, seeded personas, smoke tier (simple)
Work: add `tests/ui-agent/` tree; implement `seedPersona`/`resetPersona` for P00–P05 and P07–P09; `uiTest` fixture with clock and engine-driven mocks; geometry helper (no horizontal overflow, no card scroll except report, blur on chat layer only); the 21 smoke scenarios; `check-ui-traceability`, `summarize-run`; runbook adopted.
Exit: smoke tier green on desktop and mobile, under a time budget the team sets after the first measured run `[ASSUMPTION → validate via: measure first full smoke run]`; `check-ui-traceability --phase 1` passes; one run report committed.

### Phase 2 — Business workflows and core features
Work: WF-01…WF-07, WF-11; per-feature scenarios of phase 2 (Header, Left, Right, Centre, Cards, Interview, Practice/Study); seed P06, P10.
Exit: all phase ≤2 scenarios `passing`; findings from the run triaged; flake rate measured (3 consecutive green runs).

### Phase 3 — Complete feature coverage
Work: every remaining button, modal, settings page, notification, help, subscription, invite, terms/privacy, mic consent, account settings (13 buttons), conversation hub, resilience (offline, 500).
Exit: every control in the UI inventory (Section 9) is hit by at least one scenario; traceability `--phase 3` green.

### Phase 4 — Matrix, visual, accessibility, locale
Work: viewports 1280×720/800, 1024×600, 390×844, 360×640; light/dark; en-US, es-ES, fr-FR, ar-SA (RTL); `toHaveScreenshot` baselines made in the project's Docker Playwright image (OS-independent); `toMatchAriaSnapshot`; axe scan if the owner approves the dev dependency; keyboard-only journey; reduced motion, zoom 200%.
Exit: baselines reviewed and approved by the owner; no serious/critical axe violation (or waived with reason); no raw i18n keys in any locale.

### Phase 5 — Agent layer
Work: Playwright Test Agents (planner, generator, healer) initialised for the agent in use (`npx playwright init-agents --loop=<agent>`; Playwright ≥1.56, it42 has 1.65.2); Playwright MCP for exploratory sessions on a **local** build; screenshot review against `docs/plans/assets/ui-redesign/*.html` mockups (advisory); the auto-fix loop in Section 10; remaining scenarios (INT-04, INT-06, RES-04).
Exit: one exploratory run produces ≥1 finding converted to a deterministic spec, or a documented "nothing found"; healer changes only locators in a reviewed PR.

### Phase 6 — CI, per-PR and end-of-implementation protocol, full-stack tier
Work: GitHub Actions job for the smoke/core tier on PRs (needs approval: CI is governed); nightly full tier with WebKit; artifact upload of reports; optional local Node adapter running the real recommendation handler against local Supabase `[UNKNOWN → needs: check the other Lambdas for AWS clients before promising a full-stack tier]`; performance budgets.
Exit: PR gate live; nightly run green for 7 days; end-of-implementation protocol (Section 11) rehearsed once.

## 8. Test tiers

| Tier | Scenarios | When | Blocking |
|---|---|---|---|
| smoke | 21 | every PR, every agent iteration | yes |
| core | +70 | PRs touching UI, nightly | yes for touched areas |
| full | +10 (plus matrix, visual, a11y, WebKit) | nightly, end of implementation | yes before release |
| explore | agent-driven | weekly or on demand | no (advisory) |

## 9. Scenario catalogue (101 scenarios)

Tier and phase are in each row. Anchors (test ids, aria-labels, components) are in `ui-acceptance.json`. Test ids used are verified to exist in it42 `src` (for example `recommended-next-step`, `summary-set-plan`, `activity-exit-dialog`); a few anchors are component names and still need a stable selector chosen during implementation.

### Auth

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| AUTH-01 | Sign-in form renders and signs in the seeded user | P00-anon | desktop | smoke | 1 | Lands on workspace; header shows account button |
| AUTH-02 | Wrong password shows error, stays on form | P00-anon | desktop | core | 2 | error-message visible; no navigation; password field not echoed |
| AUTH-03 | Sign-up mode shows full name and state fields | P00-anon | desktop | core | 3 | Fields present, required validation works |
| AUTH-04 | Sign-out returns to auth page and clears workspace | P03-struggling | desktop | smoke | 1 | Auth page shown; back button does not reveal workspace |
| AUTH-05 | Account switch shows no data from previous account | P03-struggling | desktop | core | 3 | No stale cards, counts or chat from the first account |

### Onboarding

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| ONB-01 | Welcome modal appears for new user once | P01-new | desktop | smoke | 1 | Shown first visit; not shown after completion |
| ONB-02 | Onboarding steps: goal, mode, profile questions, can go back | P01-new | desktop+mobile | core | 2 | Each step selectable by keyboard (radio group); Back keeps answers |
| ONB-03 | Onboarding completion persists to user_settings | P01-new | desktop | core | 2 | Reload: no onboarding; DB row onboarding_status complete |
| ONB-04 | Onboarding in ar-SA is RTL and options readable | P01-new (ar-SA) | desktop | full | 4 | No overflow; icons mirrored where expected |

### Header

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| HDR-01 | Settings button opens Application Settings modal | P02-day0 | desktop | smoke | 1 | Modal open, focus inside, Escape closes, focus returns |
| HDR-02 | Account button opens Account Settings page | P02-day0 | desktop | smoke | 1 | Page shown; back returns to workspace |
| HDR-03 | Notifications panel opens and shows unread count | P03-struggling | desktop | core | 3 | Panel opens; closes on outside click/Escape |
| HDR-04 | Mobile menu overlay opens, lists destinations, closes | P02-day0 | mobile | core | 3 | Overlay traps focus; every item reachable |
| HDR-05 | Status island reflects mode (idle, practice, study, interview) | P03-struggling | desktop | core | 2 | Text and state match mode in each phase |

### Left panel

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| LFT-01 | Performance section renders analytics and progress | P03-struggling | desktop | smoke | 1 | Values equal seeded graded_answers counts |
| LFT-02 | Activity calendar grid and streak | P10-very-active | desktop | core | 2 | Marked days equal seeded learning_activities days; empty state for P01 |
| LFT-03 | Question Mastery: totals, due badge, weakest marker, empty and degraded states | P03-struggling | desktop | core | 2 | Each state reachable with the right persona or a forced 500 |
| LFT-04 | Question Bank Coverage details toggle | P04-final-week | desktop | core | 2 | Toggle expands/collapses; keyboard operable; counts equal seed |
| LFT-05 | Daily reports archive: open latest report and print view | P04-final-week | desktop | core | 3 | Report text from daily_progress_reports; print button present |
| LFT-06 | Study bank and official media open | P02-day0 | desktop | core | 3 | Items list; external link opens in new tab with rel noopener |
| LFT-07 | Panel sections collapse/expand and remember layout | P02-day0 | desktop | core | 3 | State persists after reload via user_settings.workspace_layout |
| LFT-08 | Left panel does not show Saved focus (removed) | P02-day0 | desktop | core | 2 | No saved-focus block anywhere |

### Right panel

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| RGT-01 | Recommended Next Step shows mode, reason, time, chips, primary CTA | P03-struggling | desktop | smoke | 1 | Values equal engine output for persona |
| RGT-02 | Primary CTA starts the recommended activity | P03-struggling | desktop | smoke | 1 | Activity row created; status island changes |
| RGT-03 | Secondary options and dismiss | P03-struggling | desktop | core | 2 | Dismiss posts event; item replaced or hidden per policy |
| RGT-04 | Preview of the next step on hover/focus | P03-struggling | desktop | core | 3 | Preview readable, no layout shift |
| RGT-05 | Learning modes: learn-how and question bank selection | P02-day0 | desktop | core | 2 | Selecting mode starts correct activity |
| RGT-06 | Learning profile summary matches onboarding answers | P02-day0 | desktop | core | 3 | Name and level match user_settings |
| RGT-07 | Focus areas combobox: add, remove, limit | P03-struggling | desktop | core | 3 | Selection persists; invalid input rejected |
| RGT-08 | Weekly goal education: why / how / today | P02-day0 | desktop | core | 2 | Texts present; today figure equals engine |
| RGT-09 | Weekly goal change updates plan and set size | P04-final-week | desktop | core | 3 | New target persists; next set plan changes accordingly |
| RGT-10 | Controls: language, theme, font size | P02-day0 | desktop | core | 2 | Applied immediately and persisted |
| RGT-11 | Mobile: Next Step tap switches to centre workspace | P03-struggling | mobile | core | 3 | Centre tab becomes active after CTA |

### Centre

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| CTR-01 | Composer send text answer, shows user bubble and reply | P03-struggling | desktop | smoke | 1 | Message appended; input cleared; reply rendered |
| CTR-02 | Composer disabled and announced when locked | P05-returning | desktop | core | 2 | aria-live announcement present |
| CTR-03 | Mic button: permission granted starts recording | P03-struggling | desktop | core | 2 | Fake media stream; state changes; stop works |
| CTR-04 | Mic permission denied shows guidance | P03-struggling | desktop | core | 3 | Message shown, text input still works |
| CTR-05 | Transcript error shows retry, no data loss | P03-struggling | desktop | core | 3 | Error banner and retry; typed text kept |
| CTR-06 | Conversation hub: download transcript | P03-struggling | desktop | core | 3 | File downloaded, contains the visible messages |
| CTR-07 | Conversation hub: clear conversation with confirm | P03-struggling | desktop | core | 3 | Cancel keeps; confirm clears; report generation still reachable |
| CTR-08 | Conversation hub: send feedback | P03-struggling | desktop | full | 4 | Submit success state; empty submit blocked |
| CTR-09 | Jump-to-latest appears when scrolled up | P10-very-active | desktop | core | 3 | Appears when away from bottom; click scrolls to end |
| CTR-10 | Focus mode toggle hides distractions | P03-struggling | desktop | core | 3 | Panels hidden/restored; composer remains usable |
| CTR-11 | Activity exit button: ring, dialog, confirm, cancel | P03-struggling | desktop | smoke | 1 | Dialog opens; cancel keeps activity; confirm ends it |
| CTR-12 | Ended composer after exit; no input possible | P03-struggling | desktop | core | 2 | Input replaced by ended state with next options |

### Cards

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| CRD-01 | Card stage: blur on chat layer only, card not blurred, scrim present | P05-returning | desktop | smoke | 1 | Blur computed style only on chat; card sharp |
| CRD-02 | Card fits viewport without scrolling (except Interview Report) | P05-returning | desktop+mobile | smoke | 1 | scrollHeight<=clientHeight at all matrix viewports |
| CRD-03 | Daily Brief shows yesterday, priorities, metrics, come-back | P03-struggling | desktop | core | 2 | Numbers equal seed; suppression rule respected |
| CRD-04 | Daily Brief suppressed when plan says so | P09-budget-met | desktop | core | 3 | No brief when suppression condition holds |
| CRD-05 | Welcome back after gap | P05-returning | desktop | smoke | 1 | Shown once per return; copy mentions gap |
| CRD-06 | Resume Interview card resumes at saved index | P07-interview-paused | desktop | smoke | 1 | Question index equals mock_exams.current_index |
| CRD-07 | Interview Not Started card starts interview | P02-day0 | desktop | core | 2 | mock_exams row created in_progress |
| CRD-08 | Interview Report: English and civics results, paged, scrolls | P08-interview-done | desktop | smoke | 1 | Only card allowed to scroll; counts equal seed |
| CRD-09 | Interview Report load failure then retry | P08-interview-done | desktop | core | 3 | Error state; retry loads |
| CRD-10 | Session Summary after natural end: set plan, today progress, come back, tomorrow | P03-struggling | desktop | smoke | 1 | Appears once; numbers match engine |
| CRD-11 | Summary offers bonus set when budget met | P09-budget-met | desktop | core | 2 | Bonus first; Finish for today available |
| CRD-12 | Past soft guidance: Finish for today on top, bonus stays | P10-very-active | desktop | core | 3 | Order and labels per owner decision |
| CRD-13 | Card action grid: equal width buttons, touch targets >=44px | P05-returning | desktop+mobile | core | 2 | Widths equal; min size 44px on mobile |
| CRD-14 | Activity-in-progress banner on second tab/device | P03-struggling | desktop | core | 3 | Banner shows; continue/take over works |
| CRD-15 | Cards in RTL and dark theme | P11-arabic | desktop | full | 4 | No clipped text, logical alignment |

### Interview

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| INT-01 | Start standard interview, timer visible and counting | P02-day0 | desktop | smoke | 1 | Timer increments (page.clock); mode locked |
| INT-02 | Answer all questions to completion; report appears | P02-day0 | desktop | core | 2 | Status completed; duration stored; report card shown |
| INT-03 | Pause by exit; Resume card next visit | P07-interview-paused | desktop | core | 2 | Status paused; resume index kept |
| INT-04 | Idle over 300 s caps duration | P07-interview-paused | desktop | full | 5 | **Waived** (owner, 2026-12-23): server-only logic, covered by unit test "A-10 caps a single idle gap at 300 seconds" |
| INT-05 | Cross-version resume (E-P4) | P07-interview-paused | desktop | core | 2 | Resumes without version error |
| INT-06 | Only one in-progress exam allowed | P07-interview-paused | desktop | full | 5 | Second start blocked or resumes; no duplicate row |
| INT-07 | English simulation toggle respected | P02-day0 | desktop | core | 3 | English stage appears or not per setting |

### Practice/Study

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| PRC-01 | Practice set runs, ends naturally, summary appears (E-P1) | P03-struggling | desktop | smoke | 1 | Set size equals computeSetPlan; summary card |
| PRC-02 | Study set ends naturally, next-step options offered (E-P2) | P03-struggling | desktop | core | 2 | Options offered by engine |
| PRC-03 | Bonus set after budget met (E-P3) | P09-budget-met | desktop | core | 2 | Bonus set starts with its own size |
| PRC-04 | Special 65/20 learner gets reduced plan | P06-special-65-20 | desktop | core | 3 | Set sizes and wording match exception rules |
| PRC-05 | Hint use and attempt count recorded | P03-struggling | desktop | full | 4 | **Waived by the owner (2026-12-23):** the server turn writes these columns; covered by `amplify/functions/shared/recommendation/__tests__/evidence.test.ts` and `amplify/functions/transcript/turn/__tests__/turn-policy.flow.test.ts` |
| PRC-06 | Exit from each mode (E-2) | P03-struggling | desktop | core | 2 | Outcome abandoned/paused per mode rules |

### Settings

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| MOD-01 | Application settings: theme, language, font, audio devices | P02-day0 | desktop | core | 2 | All persist; reopen shows saved values |
| MOD-02 | Account settings: all 13 buttons exercised | P02-day0 | desktop | core | 3 | Each button opens expected dialog or action; no dead click |
| MOD-03 | Delete account: confirm, data removed, signed out | P12-disposable | desktop | core | 4 | Auth user gone; sign-in fails |
| MOD-04 | Help & Support modal | P02-day0 | desktop | core | 3 | Opens, links valid, closes |
| MOD-05 | Subscription modal | P02-day0 | desktop | core | 3 | Renders plans; no purchase request fired in test |
| MOD-06 | Invite friends modal copy link | P02-day0 | desktop | core | 3 | Clipboard contains link |
| MOD-07 | Terms and Privacy modals | P00-anon | desktop | core | 3 | Open from auth page and footer |
| MOD-08 | Mic consent modal first use | P02-day0 | desktop | core | 3 | Accept stores consent; decline keeps text mode |
| MOD-09 | Settings persistence after reload (existing spec) | P02-day0 | desktop | core | 1 | Existing spec stays green |

### Mobile

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| MOB-01 | Bottom nav three tabs: interview, resources, controls | P03-struggling | mobile | smoke | 1 | Tab switch shows right panel; state kept |
| MOB-02 | No horizontal overflow on any tab | P10-very-active | mobile | smoke | 1 | scrollWidth<=clientWidth |
| MOB-03 | Keyboard open does not cover composer | P03-struggling | mobile | core | 4 | Composer visible while input focused |
| MOB-04 | Card stage on 360x640 | P05-returning | mobile | core | 2 | Fits without scroll; actions reachable |

### Accessibility

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| A11Y-01 | Keyboard-only run of the main journey | P03-struggling | desktop | core | 4 | Every control reachable, visible focus, no trap |
| A11Y-02 | Aria snapshots of header, panels, cards | P03-struggling | desktop | core | 4 | Snapshots stable and meaningful names |
| A11Y-03 | Axe scan per screen (needs approval for dependency) | P03-struggling | desktop | full | 4 | No serious or critical violations |
| A11Y-04 | Reduced motion and zoom 200 percent | P03-struggling | desktop | full | 4 | No clipped content; animations off |

### Locale

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| I18N-01 | Every locale loads, no raw i18n keys visible | P12-es | desktop+mobile | core | 4 | No text matching key pattern; lang/dir attributes right |
| I18N-02 | ar-SA is never ar-AR; Arabic surfaces render RTL | P11-arabic | desktop | core | 4 | html lang=ar-SA; `<html dir>` stays ltr by product design (`src/i18n/index.ts`), settings, account and card surfaces set `dir=rtl` |
| I18N-03 | Long French/Spanish strings do not truncate | P12-es | desktop+mobile | core | 4 | No ellipsis on buttons; no overflow |

### Theme

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| THM-01 | Light and dark render all key screens legibly | P03-struggling | desktop | core | 4 | Contrast at least 4.5:1 on body text samples |

### Visual

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| VIS-01 | Screenshot baselines of key screens in matrix | P03-struggling | desktop+mobile | core | 4 | Pixel diff within threshold |

### Resilience

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| RES-01 | Network offline during answer | P03-struggling | desktop | core | 3 | Message queued or error; recovery on reconnect |
| RES-02 | Recommendations endpoint 500 | P03-struggling | desktop | core | 3 | Fallback next step; no blank panel |
| RES-03 | Slow endpoints show skeletons, no layout jump | P03-struggling | desktop | core | 4 | Skeleton shown; no CLS over 0.1 |
| RES-04 | Session expiry mid-activity | P03-struggling | desktop | full | 5 | Re-auth path; no data loss |

### Performance

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| PERF-01 | Workspace interactive within budget | P03-struggling | desktop | full | 6 | Meets existing budget |

### Safety

| ID | Scenario | Persona | Viewports | Tier | Phase | Expected result |
|---|---|---|---|---|---|---|
| SAFE-01 | Run refuses a non-local Supabase URL (negative test) | P00-anon | desktop | smoke | 0 | Suite aborts before any request to hosted URL |


### Coverage check
UI inventory from it42: header (5 aria-labelled controls), 11 modals/pages (Auth, Welcome, Onboarding, Account settings, Application settings, Mic consent, Help & Support, Subscription, Invite friends, Notifications, Mobile menu), left panel (performance, knowledge bank), right panel (next step, learning modes, learning profile, learning goals, controls), centre (status island, timer, focus mode, composer, voice hub, conversation hub, activity exit), 9 card types, mobile bottom nav. Each has at least one scenario. **Gap to close in Phase 3:** a button-by-button list of `AccountSettingsPage` (13 buttons) and `ApplicationSettingsModal` — MOD-01/MOD-02 must enumerate them from the source when implemented; this plan does not list them by name because I did not read their labels.

## 10. Agent operating loop (report and fix)

```
RUN      run the tier (smoke → core → full as asked) against local stack
READ     run-report.json + findings.json
CLASSIFY each failure: product-bug | test-defect | env-flake | spec-ambiguity
         (re-run once; passes on retry = env-flake, record, do not fix)
FIX      product-bug: red test exists already → smallest fix in src → re-run that scenario → re-run the tier
         test-defect: fix locator/fixture only; never loosen an assertion
         spec-ambiguity: stop, ask the owner
VERIFY   scenario green + tier green + npm run verify
RECORD   update finding status, add regression spec if the bug had none, write receipt in docs/receipts/
```

Stop and ask the owner when: the fix touches auth, schema/migrations, API contracts, CI or governance files; two fix attempts fail; a finding is P0; the expected behaviour is unclear; a baseline screenshot must change.

Limits: max 2 fix attempts per finding; max 5 findings fixed per run; never edit `ui-acceptance.json` expected results to match behaviour; commit only on `dev`, one commit per finding.

## 11. Run protocols

**Per PR**
1. Start local Supabase and the e2e dev server (`npm run dev -- --mode e2e`).
2. Run `smoke`; run `core` for the areas the diff touches (map: changed path → category, kept in the runbook).
3. Run traceability. 4. Attach `run-report.json` summary to the PR. 5. P0/P1 open = no merge.

**End of implementation**
1. Full tier on Chromium + WebKit, all viewports, locales, themes.
2. One exploratory agent session per workflow (WF-01…WF-14), non-blocking.
3. Screenshot review against mockups.
4. Fix loop until zero open P0/P1 and every P2 either fixed or waived by the owner.
5. Commit the final report under `tests/ui-agent/reports/<date>-<sha>/`.

## 12. Exit criteria for "UI-tested" (release gate)

- Zero open P0/P1; P2 fixed or owner-waived.
- All scenarios `passing` or `waived` with reason; traceability green.
- Smoke + core + full green 3 consecutive runs; flake rate recorded.
- No horizontal overflow, no card scroll except Interview Report, composer never covered, buttons equal width, targets ≥44 px on mobile.
- Four locales without raw keys; ar-SA mirrored; light and dark legible.
- Safety: SAFE-01 passes; run reports show `localOnlyVerified: true`.

## 13. Risks and decisions for the owner

| # | Item | Recommendation |
|---|---|---|
| D1 | Approve `@axe-core/playwright` as a dev dependency (AGENTS.md requires approval) | Approve; it is test-only |
| D2 | Approve Playwright config and CI changes (governed files) | Approve per phase |
| D3 | Retire vs repair the 28 stale `workspace-cards` tests | Repair what still describes the product; retire only duplicates, with receipts |
| D4 | Percy: keep or replace with local baselines | Replace; keep Percy only if already paid for |
| D5 | Agent write access: report-only vs fix mode on PRs | Report-only on PRs from forks; fix mode on `dev` with limits above |
| R1 | Seeder column errors | Verify each column against `docs/DATABASE.md`; add a unit test that seeded rows satisfy constraints |
| R2 | Engine-driven mocks hide an engine bug (expected = actual by construction) | Keep the existing engine unit tests and eval as the oracle for the engine; UI tests check wiring, layout and lifecycle (TESTING.md §8) |
| R3 | Flaky time-based tests | `page.clock` everywhere; no `waitForTimeout` |
| R4 | Visual baselines differ by OS | Generate only in the pinned Docker image |
| R5 | Agent self-grades | Pass/fail only from Playwright; agent reports are advisory |

## 14. Not done / unknown

- No test, build, lint or script of the app was run on it42.
- Starter files were checked only for: JSON validity, scenario/workflow/persona cross-references, and the two Node scripts on synthetic input. The TypeScript skeletons are not compiled.
- Button-level labels of Account Settings and Application Settings were not read.
- Whether other Lambdas can run locally is unknown.
- Time budgets for tiers are unmeasured.
