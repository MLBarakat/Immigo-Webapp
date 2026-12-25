# ImmiGO — UI Specification and Design-System Implementation Plan v1

**Date:** 2026-12-24
**Baseline:** `dev` at `8a30a3f` (working tree has uncommitted voice/STT work that does not touch UI governance).
**Status:** Proposal. Nothing in this plan has been built. It needs owner approval of §12 before Phase 1 starts.
**Input:** `ImmiGO_UI_Specification_Gap_Analysis_2026-12-24.md` (the "gap report"). This plan assesses that report against the repo, keeps what holds, corrects what does not, and adds what it missed.
**Authority:** This plan is a plan, not a spec. It sits below `AGENTS.md`, `docs/CONSTITUTION.md`, `docs/FEATURES.md` and the ADRs. Where it disagrees with them, they win and this plan is wrong.

---

## 0. How to read this

1. §1 is the assessment of the gap report (what is accurate, what is not).
2. §2 is the measured baseline, so every later number is traceable.
3. §3 states the design decisions behind the plan.
4. §3A is Phase 0A (card action-row conformance), which runs first. §4–§9 are the remaining phases, with deliverables, tests and exit criteria.
5. §10 is the agent protocol. §11 is product enhancements. §12 is the owner decision list. §13 is risks and approvals. §14 is sequencing. §15 maps every gap-report item to a phase.
6. §16 explains how consistency is enforced. §17 states the limits of this audit and how to check it independently. **§18 records the blind-audit results, which add shared primitives (Phase 1B) and reorder the sequence; where §18 conflicts with §4–§14, §18 wins.**

Measurement method for every count below: `grep -rEo` over `src/**/*.tsx` excluding `__tests__`, run 2026-12-24. Re-run before relying on a number; they are a snapshot.

---

## 1. Assessment of the gap report

### 1.1 Verdict

The report's central conclusion holds: ImmiGO has strong engineering and feature governance and a real UI test platform, but **no single machine-checkable visual and interaction contract**. Its priorities are sound. Its weaknesses are (a) it under-measures how weak token governance actually is, (b) it proposes a documentation tree that is too large to keep current, (c) it misses several repo facts that change the plan, and (d) a few of its statements are inexact.

### 1.2 Claims checked against the repo

| Report claim | Verdict | Evidence / correction |
|---|---|---|
| `AGENTS.md` mandates reading order, red/green tests, stop-and-ask | **Accurate** | `AGENTS.md` §Read before coding, §Workflow, §Stop and ask. |
| Constitution §1.5 sets i18n/RTL/a11y invariants | **Accurate** | `docs/CONSTITUTION.md` §1.5. It says "touch-sized controls" but gives no number. |
| `src/index.css` and Tailwind hold a partial token foundation | **Accurate but too generous** | Only gray scale, status palette, `star-white`, `deep-navy` are variables. Components mostly use Tailwind default palettes plus `dark:` variants (§2.2). "Partial" understates the gap. |
| Token coverage is "incomplete/fragmented" | **Accurate, needs numbers** | 875 `dark:` variants, 364 arbitrary-value utilities, raw hex in 14 files, default `gray-*` classes used far more than `immigo-gray-*`. |
| Z-index has semantic names | **Accurate, mostly enforced** | `tailwind.config.js` defines 7 layers; 6 raw uses remain (`z-[1]`, `z-[2]`, `z-20`, `z-0`). ADR 0009 already records a planned z-index scan test (R3). |
| `tests/ui-agent/` has a visual project, geometry, axe, locale checks | **Accurate** | `ui-visual` project; 12 committed baselines incl. dark, Arabic-dark and phone. |
| Visual baselines "exist but coverage/CI enforcement incomplete/conditional" | **Accurate** | Baselines need the pinned Docker renderer via `PW_VISUAL_WS`; 5 visual tests only. |
| Cross-browser: "Chromium, WebKit, Firefox where supported" | **Inexact** | There is **no Firefox project**. WebKit exists as `ui-webkit`, nightly only, with 6 scenarios excluded by `grepInvert` (UIF-0015). The Phase 6 receipt's "Firefox was not run" is a gap, not a skipped run. |
| Viewport set is small | **Accurate, and worse** | `ui-acceptance.json` has desktop 1280×720, 1280×800, 1024×600 and mobile 390×844, 360×640. **No tablet and no short-landscape phone.** |
| ADR 0009 records unverified items | **Partly stale** | The R0/R1 table is dated; an "R3 verification (2026-12-09)" section follows it. The report should have read the later section before saying dark/Arabic evidence is missing. Dark and Arabic-dark baselines now exist. |
| Plan v4 says "nothing built" | **Accurate for its baseline** | Header says so. Receipts R0–R3, PR-A..E and Phases 0–6 record what was built afterwards. This is precisely the freshness problem GAP-16 describes. |
| `specs/README.md` is a minimal note | **Accurate** | It says only "a directory for test plans". |
| `docs/features.json` is the machine-readable registry used by governance | **Accurate** | Consumed by `scripts/check-feature-coverage.mjs`. |
| "No persistent onboarding card; welcome modal not offered again from Settings" is protected | **Accurate, but ambiguous** | FEATURES.md F-01-area line 114 says so. A `FocusOnboardingCard.tsx` also exists and is registered (focus-area onboarding in Practice). These are different things; the UI spec must name both to stop an agent conflating them. |
| No content/terminology system | **Partly wrong** | `docs/GLOSSARY.md` exists with learner-facing terms (retired "Mastered", "category"). It is short and not enforced, but a content guide should extend it, not start over. |
| Focus-mode is a future "opportunity" (§8.3) | **Wrong** | ADR 0009 R1 wires Focus mode and panel collapse already. The enhancement is to specify and verify it, not invent it. |
| `docs/ui-spec/` with 11 component files, 7 journey files, 4 JSON schemas | **Over-scoped** | ~30 hand-written files will drift faster than they are reviewed. See §3 (D3). |
| Add Storybook-like workbench "without a new runtime dependency" | **Workable only if dev-only** | Storybook is a devDependency but still needs approval under `AGENTS.md`. §8 proposes a dev-only gallery route instead. |

### 1.3 What the report missed

1. **Two competing dark-mode mechanisms.** `html.dark` flips the gray scale, `--star-white` and a few text overrides in `index.css`, while components also carry 875 `dark:` utilities with hard-coded `gray-700/800/900`. Names are inverted (`star-white` becomes dark grey in dark mode; `text-deep-navy` is overridden to near-white). An agent copying either pattern produces a different dark mode.
2. **Runtime font fetch.** `index.css` `@import`s Inter from `fonts.googleapis.com` and the CSP in `index.html` allows it. This is a third-party request on every load, breaks the offline/PWA promise (F-18), is a privacy surface (Constitution §1.6) and makes visual baselines depend on network or the Docker image's fonts.
3. **`App.tsx` is 2,473 lines** and `RightPanel.tsx` 1,125. The report notes orchestration risk but not that these are where most inline `dir=`, modal and layout decisions live (the inline `dir` pattern appears across at least 10 components).
4. **Inline `dir` is the RTL implementation.** `getLanguageDirection` always returns `ltr`; each surface applies `dir` itself (`CardFrame`, `CardHost`, `MetricTile`, `ApplicationSettingsModal`, `AccountSettingsPage`, session-replaced dialog in `App.tsx`). The report says "per-surface" but does not note there is **no shared helper or lint rule**, so each new surface can silently omit it. Password fields force `dir="ltr"`, a deliberate exception that must be documented.
5. **Tests ignore ESLint.** `eslint.config.js` ignores `tests/` and `src/**/__tests__`, so any token or `dir` lint rule must be a ratchet test, not an ESLint-only rule, to cover what matters.
6. **Governance files are protected.** `scripts/check-*.mjs`, CI workflows and `docs/features.json` need explicit approval to edit (`AGENTS.md` §Never, `CHANGE_POLICY.md` §3). The report's "add CI checks" items are all approval-gated.
7. **Existing registries to reuse:** `ui-acceptance.json` (147 scenarios: 144 passing, 2 waived, 1 automated; tiers smoke 21 / core 113 / full 13), the help-popover registry, `optionConfig.ts`, the status ladder test, `useCardCoordinator` priorities. A new spec system must index these, not restate them.
8. **No UI-spec link in `features.json`.** The report says to add one but not how; §4.2 specifies a minimal optional field.
9. **Skills already exist** (`.agents/skills/styling-ui-ux-a11y`, `ui-test-planning`, `ui-test-generation`, `ui-test-healing`). The agent protocol should extend these playbooks rather than add a parallel one.

### 1.4 Corrections to the report's recommendations

- **Do not create the full tree up front.** Create the index, constitution and token contract first; add a component spec only when that component is next touched or is high risk (§3 D3).
- **Do not introduce a second registry.** Link UI specs to feature IDs and scenario IDs; do not duplicate statuses (`protected/active`) with `Draft/Approved/...` (§4.2 keeps the spec status separate and narrow).
- **"Never resolve conflicts by recency" is right** but must be paired with a cheap path to a decision (§4.3 decision log with owner turnaround), otherwise agents stall.
- **"Tokens are the only allowed source" cannot be enforced on day one.** There are hundreds of violations. Use a **ratchet** (counts may only fall), the pattern ADR 0009 already uses for icons.
- **A Cartesian visual matrix is not viable** at 5 visual tests today. §9 defines a risk-tiered matrix with a budget.
- **"Design QA assistant as CI reviewer"** should stay advisory; it must not touch baselines.

---

## 2. Measured baseline (2026-12-24)

### 2.1 Governance and tests

| Item | Fact |
|---|---|
| Agent contract | `AGENTS.md` v1.0.0, last reviewed 2026-10-31; adapters for Claude, Gemini, Copilot, Cursor checked by `check-agent-docs.mjs` |
| UI scenarios | 147 in `tests/ui-agent/ui-acceptance.json`; categories include auth, cards, center, header, interview, left, right, settings, locale, theme, a11y, mobile, resilience |
| Playwright projects | `chromium` (legacy), `ui-desktop`, `ui-mobile`, `ui-webkit` (nightly), `ui-visual` (Docker-pinned) |
| Visual | 5 tests, 12 baselines; tolerance `maxDiffPixelRatio: 0.01`; Chromium only |
| CI workflows | `verify`, `e2e`, `e2e-nightly`, `ui-agent`, `ui-agent-nightly` |
| UI docs | ADR 0007, 0008, 0009, 0011, 0013; plan v4; 19 standalone HTML references in `docs/plans/assets/` |
| Receipts | 36 under `docs/receipts/` |

### 2.2 Styling

| Measure | Value |
|---|---|
| CSS-variable tokens | gray 50–700 (7), status (7), `star-white`, `deep-navy`; light and `html.dark` values |
| Semantic z-index layers | 7 (`panelHeader` 10 … `critical` 80); 30 semantic uses, 6 raw |
| `dark:` utilities | 875 occurrences |
| Arbitrary-value utilities (`w-[..]`, `text-[..]` …) | 364 |
| Most-used raw palette classes | `gray-700` 152, `gray-300` 104, `gray-100` 104, `gray-400` 86, `gray-800` 54; plus `emerald-*`, `amber-*`, `blue-*` for state colors |
| Files with hex literals | 14 (several legitimate: flags, onboarding art, print report) |
| Type scale | 5 root font-size steps (80–125 %); no named type roles |
| Motion | Keyframes defined; no duration/easing tokens; one `prefers-reduced-motion` rule covering only `animate-pulse` |
| Fonts | Inter via Google Fonts `@import` |

### 2.3 Direction

`getLanguageDirection()` returns `'ltr'` for every locale by design; `<html dir>` stays `ltr`. RTL is applied per surface through inline `dir`. There is no shared hook or lint check.

---

## 3. Design decisions behind this plan

| # | Decision | Why |
|---|---|---|
| D1 | **Code and tests are the implementation truth; the UI spec is the intent truth; receipts are the verification truth.** Spec status is `Draft → Approved → Implemented → Verified`, plus `Superseded`. | Matches report §2 reconciliation but keeps it to one axis and avoids contradicting `features.json` status. |
| D2 | **Extend, never fork, existing registries.** UI specs link to `F-xx`, ADR numbers and `ui-acceptance.json` IDs. | One source of truth per fact; avoids the drift the report warns about. |
| D3 | **Lean, incremental spec tree.** Eight foundation files now; component specs written on demand, starting with the highest-risk ones (§6). | Thirty hand-written files will rot; a living small set will not. |
| D4 | **Generate what can be generated.** Token tables, z-index map, viewport matrix, scenario↔spec index and the component inventory come from code or JSON by script, not by hand. | Hand-maintained tables are the failure mode being fixed. |
| D5 | **Ratchets before rules.** Every new objective rule ships with a committed baseline of current violations that may only shrink. | The repo already does this (icon ratchet, skipped-test check) and has hundreds of existing violations. |
| D6 | **Spec first for new work, conformance-by-touch for old work.** A component is migrated to tokens when its contract is written, not in a sweep. | `CHANGE_POLICY` bans drive-by refactors and sweeps. |
| D7 | **Visual baselines are approved artifacts only through a reviewed spec change.** | Prevents "update snapshot = proof". |
| D8 | **No new runtime dependency.** Dev-only tooling needs explicit approval and is listed in §12. | `AGENTS.md`. |
| D9 | **Never change protected behavior or invent copy.** Server-owned numbers and prose stay server-owned. | Constitution §1.2, ADR 0003/0013. |

---

## 3A. Phase 0A — Card action-row conformance (runs first)

**Why first:** this is a visible defect today (card buttons differ in size and are not horizontally aligned), the fix is already a locked decision (plan v4 §6 C-1, implemented as `CardActionGrid`), and it is conformance work, not redesign. It does not need the token system or the spec tree. It also proves the plan's enforcement model (audit → red geometry test → migrate → ratchet) on a small surface before it is applied app-wide.

**Feature:** F-19 Workspace Card System (protected). A layout change on a protected feature needs a spec delta, a failing test and explicit owner approval (`CHANGE_POLICY` §2). The spec delta is the audit's decision table (step 2).

### 3A.1 What is already known (read from code, 2026-12-24; not yet visually confirmed)

| Finding | Evidence | Effect |
|---|---|---|
| A shared action row exists and is documented as "the one action layout every card uses" | `src/components/cards/CardActionGrid.tsx`: equal columns (max 3), 44 px min height, same padding and 12 px radius, primary first, mirrors in RTL | The target pattern exists |
| Seven components use it | `ActivityExitDialog`, `ActivityInProgressBanner`, `DailyBriefCard`, `InterviewNotStartedCard`, `ResumeInterviewCard`, `SessionSummaryCard`, `WelcomeBackCard` | Partial adoption |
| A second, older action component with **content-sized** buttons remains | `src/components/cards/CardActions.tsx`: `inline-flex px-4`, `justify-between`, dismiss pushed to the far edge; imported only by `CardActions.test.tsx` and `CardLayering.test.tsx`, by no production component | A trap: an agent searching for "card actions" can copy the wrong pattern |
| `SessionSummaryCard` adds a second row of link-style actions below the grid | lines ~285–325: `text-xs`, `min-h-9` (36 px), `flex-wrap`, content-width | Unequal sizes, wrapping, and a 36 px target below the 44 px used elsewhere |
| `InterviewPausedNotice` uses its own buttons | `bg-amber-700` hard-coded, `px-3` content width, `×` dismiss | Inline notice pattern not specified |
| Report cards use their own buttons | `report/ReportDecision.tsx`, `report/ReportScorecard.tsx`, `report/InterviewReportContent.tsx` | Plan v4 §1 exempts the Interview Report design; scope of that exemption is unstated |
| `CardFrame` header buttons, `ReasonChips`, `DailyBriefCard` line ~289 | Raw buttons for header controls, chips and one in-body action | Need classifying: action row vs header control vs chip vs inline link |

### 3A.2 Steps

1. **Audit (read-only).** Output `docs/ui-spec/audits/card-actions-audit.md`:
   - Inventory every `<button>` and clickable element in `src/components/cards/**`, `src/components/activity/**` and any dialog rendered on the card stage: file:line, role (action row / header control / chip / inline link / toggle), uses `CardActionGrid` (y/n), count, variants, min height.
   - Render every card type with existing ui-agent personas at 1280×800, 1024×600, 390×844, 360×640, in light, dark and `ar-SA`, and record each action's bounding box (width, height, top) plus a screenshot. This is the visual confirmation the code read above lacks.
   - Cover every **state** of each card that shows different actions (e.g. Session Summary with and without options, choosing, applying; Welcome Back same-day vs gap; Resume vs Not Started), not just the default.
2. **Decision table (owner).** One row per non-conforming element: migrate to `CardActionGrid` / keep as a defined secondary pattern / exempt. Open decisions to settle:
   - Scope of the Interview Report exemption (whole card, or only its body).
   - Whether a **tertiary text-action row** (Session Summary "Choose another", "Finish for now") is an approved pattern. If yes it gets its own contract (min 44 px target, alignment, max items before overflow); if no, those actions move into the grid.
   - Whether inline notices (`InterviewPausedNotice`, `ActivityInProgressBanner`) follow the card grid or a separate notice contract.
   - Retire `CardActions.tsx`. Removing it and its tests changes test files, so it needs explicit approval under `AGENTS.md` (do not delete or weaken tests without approval). Alternative: mark it deprecated and add it to the ratchet allowlist with a removal date.
3. **Red tests first.**
   - Geometry spec `tests/ui-agent/specs/features/cards/card-action-geometry.spec.ts`, one case per card type and state from step 1: all actions in a row have equal width and height (±1 px), equal top (±1 px), min height 44 px, stay inside the card, no 2+1 wrap; repeated at phone width and in `ar-SA` (primary first in reading order, mirrored). Register scenario IDs in `ui-acceptance.json`.
   - Unit test per card: the action row renders `data-testid="card-action-grid"`.
   - These must fail on the current non-conforming cards; record the failure in the receipt.
4. **Migrate, one card per PR.** Use `CardActionGrid` with existing variants only. No new variant without a C3 decision. Each PR: red → green, `npm run verify`, `test:ui:desktop` and `test:ui:mobile` for cards, visual smoke, before/after screenshots.
5. **Ratchet.** `tests/governance/card-action-ratchet.test.ts` fails when a file under `src/components/cards/` or `src/components/activity/` renders a raw `<button>` outside an allowlist (`CardActionGrid`, approved header controls in `CardFrame`, `ReasonChips`, and any exemption approved in step 2). Baseline count can only fall.
6. **Contract.** Write the action-row part of the Phase 2 card contract (§6.3 #1) from the final state, so the documented rule matches enforced code from day one.

### 3A.3 Exit criteria

- Audit and decision table merged and approved.
- Geometry spec green for every card type and state, on desktop, phone and Arabic.
- No production import of `CardActions.tsx` (already true) and the component retired or deprecated per the decision.
- Card-action ratchet in `verify:governance` at its approved floor.
- Receipt with screenshots per card type before and after.

### 3A.4 Audit results (step 1 done 2026-12-24)

Full report: `docs/ui-spec/audits/card-actions-audit.md` (36-row inventory, geometry-test case list G1–G21, decision table D1–D14, 8 open questions). Static audit complete. Rendered measurement ran against the local dev server and Supabase for a subset only: Daily Brief, Welcome Back (gap), Resume Interview, and Interview Report, at 1280×800, 1024×600, 390×844 and 360×640 in light, dark and `ar-SA`. **Not rendered** (code only): Session Summary (all states), Interview Not Started, ActivityExitDialog, Activity In Progress banner, Welcome Back same-day, InterviewPausedNotice, Daily Brief details view. The auditor's script timed out starting a practice/interview in that environment; that is a script problem, not a product finding. Existing scenarios `CRD-22`, `CRD-24` and `crd.spec.ts` already reach several of those states and should be used to finish the rendered pass.

**Ranked findings** (O = observed in render, C = derived from code only):

| # | Finding | Basis |
|---|---|---|
| 1 | **Fourth action wraps 3+1.** `CardActionGrid.tsx:48` caps columns at 3, so a 4th action sits alone on row 2 at one-third width. Reachable with four actions in Welcome Back same-day, Resume with a due warm-up, and Interview Not Started with a recommendation. The comment in `index.css` ("max four", one column below 560 px) is **not implemented**: `container-type` is set but no `@container` rule exists anywhere (verified by grep) | C |
| 2 | **Text-link rows under the grid**: `min-h-9` (36 px), `text-xs`, no radius, content width. `DailyBriefCard.tsx:289` measured 108.6×36. `SessionSummaryCard.tsx:285-322` can render an unbounded number of links | O + C |
| 3 | **Interview Report decision area**: outcome tiles have unequal heights (81.5–125 px) and 16 px type; Save and Back are content-width (65.5 and 65.8 px); "Use this focus" is hard-coded amber; none use the grid | O |
| 4 | Action grids placed in the clippable body rather than the footer (Not Started; Resume confirm and retry rows) | C |
| 5 | `CardFrame` dismiss X measures 40×40 on every card; report close and exit button are 44×44 | O |
| 6 | Mixed min-heights, font sizes and radii (Details toggle 32 px, text links 36 px, chips 30 px) | O |
| 7 | `ReasonChips` are `<button disabled>`: not actions, but exposed as buttons to assistive tech | C |
| 8 | `InterviewPausedNotice` has its own amber buttons | C |
| 9 | **Card state resets when the viewport crosses a breakpoint**: "Choose another" and the Resume confirm state were open at 1280 and 1024 but closed at 390. Cause not traced; it may be a separate state-ownership bug | O |
| 10 | `CardActions.tsx` is dead code (only two test files import it) | C |

**What this changes in the plan**

- **For the cases rendered with 3 or fewer grid actions, the grid was correct**: equal width, height and top at all four sizes in all three variants; in `ar-SA` the primary action is rightmost and the order mirrors; at 360 px labels wrap to two lines but the row stays equal. So the unequal, unaligned buttons you see most likely come from findings 1–3. **Please confirm which screen and state you saw**; if it is one the audit did not render, that screen goes to the front of the queue.
- Step 2's decision table gains a **grid contract decision (new, blocks migration)**: what happens with 4 or more actions (extend to four columns, a 2×2 layout, or move extras to a defined overflow). Whatever is chosen, the missing `@container` rule must be implemented or the comment removed, and a geometry test (G-case) must cover 4 actions.
- Step 3's geometry list becomes the audit's G1–G21, with the 3+1 wrap and the 44 px minimum as the first red tests.
- Finding 9 becomes its own investigation item before the Phase 3 state work (§7.2 rule 1: state derives from domain state, not component-local flags). It is a possible data-loss risk for a half-completed confirmation, so it should not wait for Phase 3.

---

## 4. Phase 0 — Authority and traceability (docs only, no source changes)

**Goal:** an agent finds the design authority for any UI feature in under two minutes. Covers GAP-01, 05, 16, 24.

### 4.1 Deliverables

1. `docs/ui-spec/README.md` — entry point with the **authority map**:

   | Question | Authority |
   |---|---|
   | What must always be true? | `docs/CONSTITUTION.md`, `docs/ui-spec/00-ui-constitution.md` |
   | What does the feature do? | `docs/FEATURES.md` / `features.json`, ADR |
   | What does it look like and how does it behave per state? | `docs/ui-spec/*` (Approved) |
   | What is built? | code at the commit named in the spec |
   | Is it covered? | `ui-acceptance.json`, tests named in FEATURES |
   | What was verified, when? | dated receipt |
   | Anything under `docs/plans/assets/*.html` | **Reference only** unless the UI spec cites a specific file and section as current |
2. `docs/ui-spec/FRESHNESS.md` — one row per UI-relevant doc: Current / Historical / Superseded / Reference-only, owner, last-verified commit, superseded-by. Initial classification (to confirm with the owner):

   | Doc | Proposed class |
   |---|---|
   | `ImmiGO_Remediation_UI_Redesign_and_Set_Sizing_Build_Plan_v4.md` | Historical (delivered via PR-A..E; header "nothing built" is stale) |
   | `ImmiGO_Iteration_41_Build_Audit_and_Remediation_Plan.md` | Historical (defect register) |
   | `ImmiGO_AI_Agent_UI_Testing_Plan_v1.md` | Current for test architecture; phase status stale |
   | `assets/ui-redesign/*.html`, `assets/next-step-cards/*.html` | Reference-only until each is mapped to a shipped component |
   | ADR 0009 R0/R1 table | Historical; read with its R3 section |
   | `specs/README.md` | Keep; add pointer to `docs/ui-spec/` |
3. `docs/ui-spec/decisions/ui-decision-log.md` — each entry: problem, options, decision, owner, date, a11y/i18n impact, success measure. Seed it with decisions already locked in plan v4 §1 and ADRs, so agents have precedent instead of guesses.
4. **Change classes** (GAP-05) written into `00-ui-constitution.md`:
   - **C1 Conformance** — implement an Approved spec exactly; no discretion.
   - **C2 Proposal** — agent writes a proposal (screens, alternatives, a11y/RTL impact) and stops.
   - **C3 Design-system change** — owner approval, token/spec update, affected-component list, screenshot review, baseline update.
5. **Spec header** (every UI spec file; YAML front matter): `id`, `title`, `status`, `owner`, `reviewed` (date), `commit`, `features` (F-xx), `adrs`, `sources`, `scenarios` (ids), `snapshots`, `supersedes`, `open_questions`.
6. `AGENTS.md` and the three adapters get one added line each pointing to `docs/ui-spec/README.md` for UI work. **Needs approval** (governance file; `check-agent-docs.mjs` verifies adapters).

### 4.2 Minimal registry linkage (approval-gated)

Add an **optional** `uiSpecs: string[]` field per feature in `docs/features.json`; extend `scripts/check-feature-coverage.mjs` to (a) verify listed spec files exist and carry matching `features` front matter, and (b) warn, then later fail, when a feature whose entry points include `src/components/` has no `uiSpecs`. Introduce as warning-only for one phase.

### 4.3 Exit criteria

- README, FRESHNESS, decision log, UI constitution merged.
- Every doc under `docs/plans/` and `docs/adr/` that mentions UI has a FRESHNESS row.
- An agent dry-run ("add a button to the Daily Brief card") identifies the correct authority list from the README alone (record in a receipt).

---

## 5. Phase 1 — Design tokens (foundation)

**Goal:** one semantic token layer, a ratchet that stops new violations, no visual change. Covers GAP-02, 10, 18 (motion tokens), part of 17.

### 5.1 Principles

- **Add a semantic alias layer; do not rename existing tokens.** `star-white`, `deep-navy`, `immigo-gray-*`, `status-*` stay; they are used widely and covered by tests (`statusLadder.test.ts`).
- Semantic names describe role, not value: `--surface-canvas`, `--surface-raised`, `--surface-subtle`, `--surface-inverse`, `--text-primary`, `--text-secondary`, `--text-muted`, `--text-on-inverse`, `--border-subtle`, `--border-strong`, `--focus-ring`, `--accent`, `--state-success|warning|danger|info` (each with `-bg`, `-fg`, `-border`).
- Each semantic token is defined **once** for light and once for dark. Components use the semantic utility (`bg-surface-raised`) and **no `dark:` variant**. This removes the dual dark-mode mechanism over time.
- Brand palettes (`art-red`, `art-blue`, `accent-cyan`) stay separate from semantic aliases and are allowed only for brand marks, the flag motif and accent decoration.

### 5.2 Token source and generation

- Canonical file: `src/styles/tokens.json` (data only; not a dependency). A script `scripts/generate-tokens.mjs` writes (1) a generated block in `src/index.css`, (2) a generated Tailwind extension imported by `tailwind.config.js`, and (3) `docs/ui-spec/01-design-tokens.md` tables. A drift check fails when generated output is stale (same model as `docs:db:check`).
- Token groups to define: color roles (light/dark/contrast-ready), type roles, spacing aliases (panel gutter, card padding, stack gaps), control heights and hit target minimum, radii, border widths, elevation, overlay opacity, motion (`--dur-instant|fast|base|slow`, `--ease-standard|emphasized`, reduced-motion fallback), breakpoints and container thresholds (the existing 560 px card-action container becomes a named token), z-layers (already present; add them to the generated map), icon sizes.
- Contrast pairs are declared in `tokens.json` (`text-secondary` on `surface-raised`, etc.) and a unit test computes WCAG ratios for both themes. This turns "contrast in every theme" into a test.

### 5.3 Ratchet (D5)

`tests/governance/ui-token-ratchet.test.ts` (vitest; ESLint ignores tests and `__tests__`, so a test is the right tool) scans governed paths and compares counts to `tests/governance/ui-token-baseline.json`:

| Rule | Current | Target |
|---|---|---|
| Raw hex/rgb/hsl literal in `.tsx`/`.ts` styling | 14 files (allowlist: flags, onboarding art, print report, `logger`) | no new files; allowlist reviewed |
| Raw `z-*` not in semantic set | 6 | 0 |
| Default Tailwind palette class used for surface/text/border (`gray-*`, `slate-*`…) | ~700 | falls per migrated component |
| `dark:` utility paired with a semantic token | 875 total | falls per migrated component |
| Arbitrary layout value (`w-[..]`, `h-[..]`) outside allowlist | 364 | falls; allowlist for geometry that is genuinely content-specific |
| Inline `style={{ color/background/zIndex }}` | to measure in Phase 1 | falls |

Baseline file changes are reviewed in the PR (it can only decrease; a test fails if the count rises or if the baseline is raised without an approved C3 note).

### 5.4 Fonts

Propose self-hosting Inter as a static asset under `public/fonts/` (woff2, `font-display: swap`) and removing the Google Fonts `@import` and the `fonts.googleapis.com`/`fonts.gstatic.com` CSP allowances. No dependency is added (a font file, not a package). Benefits: offline PWA, no third-party request, deterministic visual baselines, tighter CSP. **Needs owner approval** (touches `index.html` CSP and caches in `public/sw.js`; protected path) and a baseline refresh with human review.

### 5.5 Migration order (by risk and reuse)

1. Status ladder, `MetricTile`, `SegmentBar`, `ProgressCharts` (already token-based; confirms the model).
2. `CardFrame`, `CardActionGrid`, `CardStage` (shared by every card).
3. `PanelSection`, `PanelSubsection`, `PanelDisclosure`, `HelpPopover`.
4. Header, Footer, modals, composer.
5. Remainder, opportunistically when touched.

### 5.6 Tests

- Red first: ratchet test fails on a fixture that adds a raw hex.
- Contrast test for each declared pair in both themes.
- Token drift check (generated files match source).
- Existing `statusLadder`, `i18n`, `RtlOverlays` and visual specs remain green with **zero baseline pixel change** for steps 1–3 (token values equal current values).

### 5.7 Exit criteria

`tokens.json` is the single source; ratchet in `verify:governance`; z-index raw count 0; no net-new palette violations for four consecutive PRs; light/dark contrast test green.

---

## 6. Phase 2 — Component contracts and ownership

**Goal:** every shared component has a short contract; `App.tsx` ownership is mapped. Covers GAP-03, 08, 14, 15, 17.

### 6.1 Component inventory (generated)

`scripts/generate-ui-inventory.mjs` produces `docs/ui-spec/04-component-catalogue.md` from `src/components/**`: file, exports, props type, importers count, owning feature (from `features.json` entry points), classification (`shared` ≥3 importers, `feature-local`, `private`), has-spec flag, has-test flag. "Reuse before create" becomes: check this table.

### 6.2 Contract template (per component; keep to one page)

Purpose · owner/features · anatomy and semantics · variants (when allowed) · tokens used · geometry (min/max, scroll owner) · states table (default, hover, focus, active, disabled, loading, empty, error, selected, expanded, ended as relevant) · interaction/keyboard table · responsive (named breakpoints) · light/dark (must be "token-only") · direction (§8.3) · a11y contract · copy keys · scenario IDs · snapshot IDs · prohibited patterns.

### 6.3 Priority order (risk × reuse × current ambiguity)

| Order | Contract | Why first | Existing sources to consolidate |
|---|---|---|---|
| 1 | **Card system** (`CardFrame`, `CardStage`, `CardActionGrid`, `CardHost`, the seven card types, `ActivityInProgressBanner`) | Protected F-19; behavior in ADR 0007, visuals in HTML refs, tiers in `index.css`; most agent-edited area | ADR 0007, plan v4 §6, `next-step-cards/*.html`, `CardHost.test`, `App.cardCharacterization.test` |
| 2 | **Composer and activity lifecycle UI** (`ChatInput`, `EndedComposer`, `ActivityExitButton/Dialog`, `InterviewPausedNotice`, `VoiceHub`) | Ended/paused/recording states are where happy-path-only bugs occur | ADR 0011, `composer-states.html`, `exit-dialogs.html` |
| 3 | **Panel primitives** (`PanelSection/Subsection/Disclosure/Stack`, `HelpPopover`) | Layout persistence and layering decided in ADR 0009 | ADR 0009, `layout.ts` |
| 4 | **Overlays** (modals, `MobileMenuOverlay`, popover, bottom sheet, toast/notifications) | "Modal" is used loosely; focus/scroll/stack rules scattered | `useFocusTrap`, z-layers, F-10 |
| 5 | **Forms and settings** (`AccountSettingsPage`, `ApplicationSettingsModal`, `FocusAreaCombobox`, `PasswordStrengthChecker`) | Password fields force `dir="ltr"`; dirty/save states vary | F-11 |
| 6 | **Analytics and reports** (`ProgressPanel`, `CategoryMastery`, `ActivityCalendar`, charts, `ReportFactsView`) | Palette rules, empty and small-sample states | ADR 0008, 0010, `statusLadder` |
| 7 | **Shell** (`Header`, `Footer`, `AuthPage`, `AppLoadingOverlay`, `AccountDeletedPage`) | Lower churn | F-10 |

Each contract is **written from the code and tests as they are today**, then reviewed by the owner (status Draft → Approved). Where code and a reference HTML disagree, that is a decision-log entry (C2), not an agent choice.

### 6.4 Geometry contract (GAP-07)

`03-layout-and-responsive.md` consolidates, from `layout.ts` and the CSS: height buckets (780/640/560 thresholds), panel open defaults per device and bucket, widths and min widths actually used, scroll owner per region, sticky regions, safe-area handling. Panel widths that are "implementation detail vs requirement" is an owner decision (§12 Q3). Geometry assertions already exist as test fixtures; each shell variant gets one.

### 6.5 `App.tsx`

No refactor in this plan (`AGENTS.md`: no broad refactor without characterization tests). Instead, document in the catalogue which overlays, cards and effects `App.tsx` owns, and add a characterization-test item to the backlog before any extraction. Extraction is out of scope.

### 6.6 Traceability

`ui-acceptance.json` schema gains optional `uiSpec` and `component` per scenario (schema file `tests/ui-agent/schemas/` is in the repo already; extend it). A generated index lists spec → scenarios → snapshots and flags specs with none. Behavior assertions and visual assertions stay separate (GAP-15).

### 6.7 Exit criteria

Contracts 1–4 Approved; catalogue generated in CI; every `shared` component has a contract or an explicit "private" classification; no new shared component merged without an inventory row.

---

## 7. Phase 3 — Lifecycle and state models

**Goal:** every user-visible lifecycle state has a visual definition and enter/leave tests. Covers GAP-04, 19, 23.

### 7.1 Journey specs (five, not seven)

Onboarding and first activity · Interview (start, pause/interrupt, exit, complete, report, resume) · Practice and Study (set start, natural end, fatigue end, early exit, next step) · Daily return (Daily Brief, Welcome Back same-day and gap, resume) · Interruption and recovery (mic denied, offline, 401/session replaced, STT/TTS failure, tab backgrounded).

Each uses a table, not prose: state · entry condition · visible UI (card, composer mode, panel state) · enabled/disabled controls · allowed actions · next states · persistence · error/retry · analytics event · scenario ID. Mermaid diagrams are optional and live beside the table.

### 7.2 Rules to write down and test

1. UI state derives from domain state (`useLearningActivity`, `useCardCoordinator`); no component-local duplicate flags.
2. An ended or interrupted activity never shows an active composer, and a late send is rejected (ADR 0011).
3. Card precedence follows the coordinator's priority order; the spec lists it once and links the code constant. (Welcome Back supersedes Daily Brief that account-local day per F-19.)
4. Account switch and late responses never repaint another account's state.
5. Stale-data policy: when to keep showing stale data versus hide it, per surface (GAP-19), with one shared skeleton/empty/error/retry pattern.

### 7.3 Resilience UX (GAP-23)

For each interruption, define what the learner sees, what is preserved (typed text, answers), and the single recovery action. Check against existing `tests/ui-agent/specs/features/resilience/` and extend only where a state has no scenario.

### 7.4 Exit criteria

Five journey specs Approved; each state has a scenario ID; the matrix of "state × composer mode × card" is a generated table from the coordinator tests with no impossible combination.

---

## 8. Phase 4 — Responsive, i18n/RTL, accessibility

Covers GAP-06, 11, 12, 13.

### 8.1 Responsive model

- Name the breakpoints used in code (read them from Tailwind usage and `layout.ts`; do not invent new ones) and the container threshold (560 px card actions).
- **Extend `ui-acceptance.json` viewports** (needs approval; schema file): tablet portrait 768×1024, tablet landscape 1024×768, short landscape phone 844×390, large desktop 1920×1080, and 320×568 for reflow. Keep existing five. Assign each to scenario *categories* (not all 147 scenarios): shell and panels, cards, composer, overlays.
- Rules to specify: scroll ownership, safe-area insets, on-screen keyboard (visual viewport) behavior for composer and forms, long-string expansion for es/fr/ar, 200 % zoom/reflow, one-handed reach for primary actions.
- Existing 16 px minimum for inputs below 640 px (index.css) is recorded as a rule.

### 8.2 Accessibility contract

- **Target: WCAG 2.2 AA** (state it in the UI constitution; Constitution §1.5 currently names behaviors but no standard). Add the 2.2 items not obvious today: target size (minimum 24 px; keep the product's existing larger touch goal as the stated minimum — owner picks the number, §12 Q9), focus not obscured by sticky headers/cards, dragging alternatives (none needed today), consistent help placement (`HelpPopover`), accessible authentication (password manager friendly fields).
- Per-component keyboard table in each contract (Tab, Shift+Tab, Enter, Space, Escape, arrows for radio groups — `radioGroupKeys.ts` exists).
- Dialog taxonomy: modal dialog, non-modal popover, bottom sheet, disclosure, toast, live region — one definition each, with focus entry/return rules (matches `useFocusTrap` and `HelpPopover` behavior already specified in F-10).
- Reduced motion: extend the single `animate-pulse` rule to a general `prefers-reduced-motion` policy driven by motion tokens; list animations that convey state (must keep an alternative cue) versus decoration (may stop).
- Checks: existing axe tests remain the floor; add a **manual checklist** (keyboard-only pass, screen reader pass on NVDA + VoiceOver for the five journeys, 200 % zoom, forced-colors) run per release and recorded in a receipt. Axe zero serious/critical stays a gate.

### 8.3 Direction contract (GAP-11)

- Keep global LTR (`getLanguageDirection`); this is an explicit, owner-approved strategy and must not change without a C3.
- Add a table **per surface**: LTR / RTL / content-dependent; what mirrors; icons that mirror (arrows, chevrons, progress direction) versus identity icons (logos, flags, check marks, clocks, media transport); number and date format; isolation for emails, IDs, English acronyms and civics terms.
- Introduce one shared helper, `useDirection()` (or a `<Directional>` wrapper), returning `{ dir, isRtl }` to replace the ad-hoc `isArabic ? 'rtl' : 'ltr'` expressions. This is a small, characterization-tested refactor done **only when each surface is migrated** (D6), never as a sweep. It is a code change, so it follows the full red/green workflow and is C1 once the spec exists.
- Ratchet: count components rendering user-facing text without an approved direction pattern is hard to scan reliably; instead track surfaces in the direction table and require an RTL scenario (`rtl-dark.spec.ts` or `locale.spec.ts`) per row.
- Bidi isolation: `<bdi>` or `dir="auto"` rules for mixed content and a unit test over representative Arabic strings with embedded Latin.

### 8.4 Content and microcopy (GAP-13)

Extend `docs/GLOSSARY.md` (do not replace). Add: sentence case, button verb rules, error message shape (what happened · what is preserved · what to do), empty-state shape, reading-level target for learner-facing copy, banned and retired terms ("Mastered", "category", "pool", "topic" are already retired), and locale rules (length budgets per component so a longer Spanish/French/Arabic string cannot clip). Add a test that retired terms do not appear in any locale file (cheap, objective).

### 8.5 Exit criteria

Responsive matrix committed with named viewports; direction table covers every surface with a scenario; WCAG 2.2 AA stated and a manual checklist run once; retired-term test green.

---

## 9. Phase 5 — Visual QA and the UI gallery

Covers GAP-09, 20, 22.

### 9.1 UI gallery (dev-only)

A `vite` dev-only entry (not shipped in `dist`; excluded from the production build by config) renders each shared component from its **real source** with controls for theme, locale, direction, density-neutral content length, and state. It is the target for component-level screenshots and for the contract's "reference screenshots". **No Storybook.** If the owner prefers Storybook, that is a devDependency requiring approval (§12 Q8). Build the gallery only after Phase 2 contracts 1–3 exist.

### 9.2 Tiered visual gate

| Tier | When | Scope | Browser |
|---|---|---|---|
| Smoke | every PR | existing 5 `ui-visual` tests | Chromium (Docker-pinned) |
| Targeted | PR touching a component with a contract | gallery snapshots of that component × {light, dark} × {en, ar} × {desktop, phone} | Chromium |
| Nightly | schedule | full gallery + journeys across the viewport matrix | Chromium + WebKit |
| Release | tag/manual | everything incl. 200 % zoom and forced-colors | per owner's support policy |

Constraints that make this real instead of aspirational:

- **Visual CI must actually run.** Today baselines need `PW_VISUAL_WS`. `ui-agent.yml` has no `ui-visual` or `PW_VISUAL_WS` reference (checked 2026-12-24), so visual baselines are not a PR gate today. Add the PR job against the pinned container; until then, if it only runs nightly or on demand, state that in the spec and add the PR job (CI file: approval required).
- **Baseline approval protocol (D7):** snapshot changes require (a) a linked spec change or C3 note in the PR, (b) a human reviewer, (c) a PR label `visual-change`. A script `scripts/check-visual-baseline-change.mjs` (governance, approval-gated) fails a PR that modifies `__screenshots__` without the label.
- **Snapshot naming** includes spec ID and version in the test name, so a baseline traces to a spec.
- **Firefox:** decide support (§12 Q8). If supported, add `ui-firefox` nightly with the same `grepInvert` discipline as WebKit; if not, write the limitation into the support policy so it is not an unexplained gap.

### 9.3 Quality budgets (GAP-22)

Measure first, then set. One-time measurement task on three device classes: CLS, INP, LCP, long-task total, JS bundle (the app ships transformers/ONNX/VAD, so a budget must separate the app shell from lazy voice assets), image weight. `tests/e2e/performance.spec.ts` already exists; extend it rather than creating a parallel harness. Thresholds are committed only after two weeks of measurements.

### 9.4 Exit criteria

Gallery covers contract components 1–4; tiered gate documented and wired; baseline-change check merged; first budget measurements recorded in a receipt.

---

## 10. Phase 6 — Agent enforcement

Covers the gap report's §10 protocol and GAP-05.

### 10.1 Protocol (add to the existing contract, do not replace it)

A UI addendum to `AGENTS.md` (approval-gated) and a new playbook `.agents/skills/ui-spec-conformance/SKILL.md` that extends `styling-ui-ux-a11y`, `ui-test-planning` and `ui-test-generation`:

1. State change class (C1/C2/C3) in the 5-line plan, plus **spec IDs**, **scenario IDs**, **components reused** (from the catalogue).
2. Read order for UI work: AGENTS → Constitution → UI constitution → the Approved spec(s) → tokens → feature entry → ADR → tests.
3. If a visual, copy, icon, motion or responsive decision is not in an Approved spec: **stop and write a C2 proposal**; do not choose.
4. No token, variant or shared component invented without a C3.
5. Run `npm run verify`, relevant `test:ui:*` project, locale/RTL and theme specs, and the visual tier for the component; attach screenshots **and** the baseline-review outcome.
6. Hard prohibitions (carried over from the gap report §10, validated against `AGENTS.md`): arbitrary values where a token exists; forked components; baseline updates without approved spec; global RTL flip; dependency additions; weakened tests.

### 10.2 Receipt additions

Append to the existing receipt: UI spec IDs and versions · component contracts followed · viewports/themes/locales run · before/after screenshots · baseline review outcome · automated and manual a11y results · ratchet deltas · deviations and approved exceptions · untested combinations.

### 10.3 Exit criteria

Playbook merged; `check-agent-docs.mjs` verifies the addendum and the skill exist; one real UI change completed end-to-end with the new receipt as a pilot.

---

## 11. Product features and enhancements (proposals, not commitments)

Each is a **C2 proposal** until the owner approves. All respect D9 (no invented server-owned numbers or prose) and the report's guardrails against manipulative engagement. IDs are plan-local.

| ID | Proposal | Grounded in | Guardrail / measure |
|---|---|---|---|
| E-01 | **Specify and verify Focus mode** (already wired in ADR 0009 R1): defined contents, obvious exit, persisted only on explicit choice, keyboard shortcut documented | `useWorkspaceLayout`, ADR 0009 | Not a new feature; add scenario + contract. Measure: Focus-mode session completion rate vs. normal |
| E-02 | **Explainable recommendation chips**: audit `ReasonChips` so every reason maps to an engine output and is localized; let learners dismiss a reason category | F-17, `reasonParams.test.ts` | No client-computed reasons; server owns text |
| E-03 | **Recovery summary** after interruption: "Saved: your last 3 answers. Not saved: the current question." | F-16/F-19, resilience specs | Preserves typed answer; one recovery action |
| E-04 | **Learner accessibility preferences**: reduced-motion override, line-spacing and high-contrast option beside the existing 5-step font size, composing with OS settings | `FontSizeSelector`, `prefers-reduced-motion` rule | Stored via the existing settings write queue (MOD-01); contrast checked in both themes |
| E-05 | **Offline/stale pattern** across panels using the PWA shell: stale badge, retry, preserved input | F-18 | One shared component; contract in Phase 3 |
| E-06 | **Bidi-safe rendering utilities** for mixed Arabic/Latin civics content and IDs | §8.3 | Unit tests over a fixed string corpus |
| E-07 | **Listening-first / text-first mode choices** made explicit in the mode picker, never defaulting to voice in public contexts | `MicConsentModal`, `VoiceHub` | User-controlled; no auto-mic |
| E-08 | **Design-QA reviewer (advisory)**: CI comment summarizing token ratchet deltas, missing spec links, changed snapshots | Phase 1/5 outputs | Cannot approve or write baselines |
| E-09 | **UI decision analytics**: for each approved UX change, record the metric (time-to-first-action, completion, abandonment, card action choice, next-day return) and review after release | `src/analytics.ts` | No engagement-maximizing targets; comprehension and wellbeing first |
| E-10 | **Adaptive density** (compact/balanced) | gap report §8.1 | **Defer.** Needs the token system and gallery first; high drift risk. Revisit after Phase 5 |

Not recommended now: dynamic AI-driven rearrangement of controls (conflicts with predictable layout, a11y consistency and the "agents must not invent" principle); readiness scores or pass-likelihood claims (not validated; conflicts with D9).

---

## 12. Decisions needed from the owner

Answer these before the phase they block.

| # | Question | Blocks | Recommendation |
|---|---|---|---|
| Q1 | Approve the authority map and the Historical/Reference-only classification in §4.1 | Phase 0 | Approve; refine FRESHNESS rows as agreed |
| Q2 | Approve touching governance files: `AGENTS.md` + adapters, `features.json` schema, `check-feature-coverage.mjs`, a new ratchet in `verify:governance`, CI workflows | Phases 0, 1, 5 | Approve in one batch per phase, warning-only first |
| Q3 | Which panel widths and min widths are product requirements vs. current implementation? | Phase 2 geometry | Treat current values as implementation until stated otherwise |
| Q4 | Which `docs/plans/assets/*.html` references are current vs. historical, per screen? | Phase 2 | Mark all reference-only until each is mapped to a shipped component |
| Q5 | Confirm exact post-activity behavior: which card, which actions, when the composer re-enables | Phase 3 | Derive from ADR 0011 and tests, owner confirms |
| Q6 | Confirm the Arabic per-surface direction policy beyond currently tested surfaces | Phase 4 | Keep global LTR; per-surface table, owner signs |
| Q7 | Self-host Inter and remove the Google Fonts allowance? | Phase 1 | Yes |
| Q8 | Supported browsers and release-blocking set (Chromium, WebKit, Firefox, mobile Safari/Chrome); gallery tool: custom dev-only route vs Storybook devDependency | Phases 4–5 | Chromium + WebKit blocking; Firefox best-effort nightly; custom route |
| Q9 | Accessibility target and minimum target size (WCAG 2.2 AA; 24 px floor vs a larger product number); required assistive-tech pairs | Phase 4 | WCAG 2.2 AA; 44 px preferred touch target with 24 px floor |
| Q10 | Which visual changes may an agent make without a C2/C3? | Phase 6 | None beyond Approved tokenized values and documented variants |
| Q11 | Approve extending `ui-acceptance.json` viewports (tablet, short landscape, 320, 1920) | Phase 4 | Approve |
| Q12 | Who is the UI spec owner and what is the decision turnaround? | all | Name one person; 2 business days target |
| Q14 | §18: approve building shared `Button`/`Dialog`/field primitives (Phase 1B); approve devDependency `eslint-plugin-jsx-a11y`; choose canonical desktop breakpoint (640 vs 768) and whether to define or replace the undefined classes (`immigo-gray-400`, `animate-scale-in`, `prose`) | Phases 1, 1B, 4 | Approve primitives and plugin; 768 px; define missing tokens to match intended look after reviewing screenshots |
| Q13 | Card actions (§3A.2 step 2): Interview Report exemption scope; is a tertiary text-action row approved; notice pattern vs card grid; retire or deprecate `CardActions.tsx` and its tests | Phase 0A | Exempt the Interview Report body only; no tertiary row (move into grid or overflow); separate notice contract; retire `CardActions.tsx` with approval |

---

## 13. Risks, approvals and non-goals

### 13.1 Approvals required (per `CHANGE_POLICY` §3)

`AGENTS.md` and adapters · `docs/features.json` structure · `scripts/check-*.mjs` · `.github/workflows/*` · `tailwind.config.js` and `index.html` (CSP) · `public/sw.js` (font caching) · `tests/ui-agent/ui-acceptance.json` schema · any dependency. Plan every PR that touches these as a separate, small PR.

### 13.2 Risks

| Risk | Mitigation |
|---|---|
| Spec rot | Generated tables, front-matter commit SHAs, FRESHNESS row per doc, CI warning on stale `reviewed` > 90 days |
| Token migration changes pixels | Phase 1 steps 1–3 require zero baseline diff; any diff is a C3 |
| Ratchet baseline gamed | Baseline edit that raises a count fails; reviewer sees count delta in the bot comment (E-08) |
| Visual flakiness | Docker-pinned renderer, self-hosted font, fixed clock/data via personas |
| Owner bottleneck | Decision log with turnaround; Approved specs authorize conformance work, so only genuine new decisions queue |
| Scope creep into redesign | Plan forbids visual change before Phase 2 contracts 1–4 are Approved |
| Large `App.tsx` | No refactor here; catalog only; characterization tests first |

### 13.3 Non-goals

No visual redesign. No new framework or state library. No change to auth, schema, API, grading or recommendation logic. No global RTL change. No change to feature statuses. No removal or weakening of tests.

---

## 14. Sequencing and effort

| Phase | Depends on | Size | Parallelizable with |
|---|---|---|---|
| **0A Card action-row conformance (first)** | Q13 (audit decisions), owner approval for F-19 layout change | S–M (audit + ≈5–7 one-card PRs + ratchet) | Phase 0 |
| 0 Authority and traceability | Q1, Q2 | S (≈3–4 PRs, docs) | Phase 0A |
| 1 Tokens | Phase 0, Q7 | L (≈8–12 small PRs) | Phase 2 research |
| 2 Component contracts | Phase 0 | L (contracts 1–4 first; incremental) | Phase 1 |
| 3 Lifecycle and state | Phase 2 contracts 1–2, Q5 | M | Phase 4 |
| 4 Responsive / i18n / a11y | Phase 1, Q6, Q8, Q9, Q11 | M–L | Phase 3 |
| 5 Visual QA and gallery | Phases 1–2 | M | — |
| 6 Agent enforcement | Phases 0–2 minimum | S | pilot after 2 |
| 7 Enhancements (E-xx) | Phases 1–5 | per item | — |

Do not begin visual redesign or broad vibe-coding until Phases 0A, 0, 1 (steps 1–3) and Phase 2 contracts 1–4 are Approved. This keeps the gap report's definition of ready, with measurable gates.

---

## 15. Gap report → plan traceability

| Gap | Plan section | Gap | Plan section |
|---|---|---|---|
| GAP-01 | §4 | GAP-13 | §8.4 |
| GAP-02 | §5 | GAP-14 | §6.1, §6.5 |
| GAP-03 | §6 | GAP-15 | §6.6 |
| GAP-04 | §7 | GAP-16 | §4.1 FRESHNESS |
| GAP-05 | §4.1, §10 | GAP-17 | §5.2 (spacing/density), E-10 |
| GAP-06 | §8.1 | GAP-18 | §5.2 motion, §8.2 |
| GAP-07 | §6.4 | GAP-19 | §7.2 |
| GAP-08 | §6.3 (#1) | GAP-20 | §9.1 |
| GAP-09 | §9.2 | GAP-21 | E-09 |
| GAP-10 | §5.1–5.3 | GAP-22 | §9.3 |
| GAP-11 | §8.3 | GAP-23 | §7.3, E-03 |
| GAP-12 | §8.2 | GAP-24 | §4.1 decision log |

### Verification of this plan

Before Phase 0 starts, re-run the §2 measurements on the then-current `dev` head and record the commit SHA in the first FRESHNESS and baseline files. Any number here that no longer matches is replaced, not argued.

---

## 16. How consistency is enforced, not just described

A spec does not make the UI consistent; a failing check does. Consistency is claimed for an area only when all five layers below exist for it. Anything without them is "specified, not guaranteed".

| Layer | What it catches | Where in this plan | Limit |
|---|---|---|---|
| 1. One shared implementation | Two components solving the same problem differently | Component inventory §6.1; retire duplicates (e.g. `CardActions.tsx`, §3A) | Does not stop a new duplicate |
| 2. Ratchets on source | New raw colors, z-index, arbitrary sizes, raw buttons in cards, `dark:` alongside tokens | §3A.2 step 5, §5.3 | Catches patterns in code, not what renders |
| 3. Geometry assertions | Unequal sizes, misalignment, overflow, clipped or off-screen controls | §3A.2 step 3, §6.4 | Only for asserted components and viewports |
| 4. Visual baselines | Any pixel drift: color, spacing, font, icon | §9.2 tiers, baseline approval rule D7 | Only for captured screens; needs the PR job (§9.2) |
| 5. Agent protocol + review | Invented patterns and "improvements" | §10, change classes §4.1 | Relies on reviewers using it |

**Coverage report.** A generated table (part of the §6.1 inventory) lists every shared component with a tick per layer. "Consistent across the app" is a measurable statement: the share of shared components and journey states with all five layers. Report it in each phase receipt; the target before broad vibe-coding is 100 % for the card system, composer, panel primitives and overlays (contracts 1–4).

**What it will not guarantee.** Screens or states never rendered by a test, browsers outside the support policy (Q8), and subjective visual quality. Those rely on the manual release checklist (§8.2) and owner review.

---

## 17. Limits of this audit and how to check it independently

### 17.1 What this audit did and did not do

| Did | Did not |
|---|---|
| Read governance docs, ADR 0009, FEATURES F-10/F-19, plan v4 header, Playwright config, `ui-acceptance.json`, tokens, Tailwind config, `layout.ts`, i18n direction code, card action components | Run the app, look at any rendered screen, or run any test suite |
| Count patterns with `grep` across `src/**/*.tsx` | Read every component; counts are pattern matches and can over- or under-count |
| Check each gap-report claim marked in §1.2 | Read every ADR, receipt and HTML reference in full (only those cited) |
| Inspect card action code (§3A.1) | Audit forms, charts, header, onboarding or reports at the same depth as cards |

Likely blind spots, in order of risk: rendered-only defects (spacing, alignment, overflow) in non-card surfaces; dark-mode and Arabic rendering of screens without baselines; keyboard and screen-reader behavior; long-locale text clipping; performance on low-end devices.

### 17.2 Independent checks (run before Phase 1)

1. **Rendered sweep.** Using the existing ui-agent personas, capture every workspace state from the Phase 3 journey list at the §8.1 viewports in light, dark and `ar-SA`. A reviewer (human, or a fresh agent given only the screenshots and §16 layers, not this plan) lists inconsistencies. Each finding is either mapped to a plan section or added as a new item. This is the check for "rendered-only" blind spots.
2. **Blind second audit.** A separate reviewer gets the repo and the gap report, **not this plan**, and produces its own gap list. Diff it against §1–§3A and this plan's sections. Anything it finds that this plan lacks becomes a plan delta; anything this plan has that it lacks is checked for accuracy. A reviewer handed this plan's conclusions tends to confirm them, so the blindness matters.
3. **Checklist coverage.** Map the plan against an external reference — WCAG 2.2 AA success criteria, and a standard design-system checklist (tokens, components, patterns, content, a11y, i18n, motion, documentation, governance) — and mark each item as covered, deliberately out of scope, or missing.
4. **Manual a11y pass.** Keyboard-only and screen-reader pass of the five journeys (§8.2), recorded in a receipt.
5. **Owner walkthrough.** The owner reviews the rendered sweep for subjective issues no test catches and logs them in the decision log.

Exit: every finding from 1–5 is mapped to a section, accepted as a new item, or rejected with a reason in the decision log.

---

## 18. Blind-audit delta (independent check 2 of §17.2, run 2026-12-24)

A separate reviewer audited the repo without seeing the gap report or this plan (29 findings, UI-01…UI-29; full report kept outside the repo in the session scratchpad, to be committed as `docs/ui-spec/audits/blind-audit-2026-12-24.md` after owner approval). It reads source only; nothing was rendered. I re-verified its headline claims against the code before accepting them; counts are regex-based and approximate.

### 18.1 Verified by me

| Claim | Result |
|---|---|
| `immigo-gray-400` used but undefined in Tailwind config | **Confirmed**: 23 uses; config defines only 50–700. Class generates no CSS |
| `animate-scale-in` used but not defined | **Confirmed**: `MicConsentModal`, `PrivacyModal`, `TermsModal`; no keyframe or utility exists |
| `prose` classes with no typography plugin | **Confirmed**: used in `PrivacyModal`, `TermsModal`, `SessionSummaryCard`; plugin not in `package.json` |
| Buttons without `type` | **Confirmed, approximate**: 56 of 176 by my multi-line scan (reviewer: 55 of 175) |
| `window.confirm` beside a custom confirm | **Confirmed** at `RightPanel.tsx:520` |
| JS desktop breakpoint 768 px vs CSS `sm:` 640 px | **Confirmed**: `App.tsx:114` `useMediaQuery('(min-width: 768px)')` |
| No workflow runs `ui-visual` | **Confirmed and stronger than §9.2 stated**: not in `ui-agent.yml` *nor* the nightly workflow; the `ui-agent.yml` header comment says baselines "run nightly", which is **false**. Baselines currently gate nothing |

### 18.2 The significant correction to this plan

**This plan assumed shared primitives exist. They do not.** There is no `Button`, `Modal`, `Input`, `Chip` or `Badge` component: 176 hand-styled buttons, the primary blue button has about 11 class recipes (heights about 28–48 px), and 18 dialogs have no shared shell (7 backdrop treatments, 4 max-height models, inconsistent title and close sizes and outside-click behavior). That is the root cause of the card button problem, not a card-specific accident. A contract document and a ratchet cannot make hand-rolled buttons consistent; a single implementation can. Phase 0A (cards) fixes one symptom; the primitives below fix the cause.

### 18.3 New and changed work

| ID | Item | Phase | Notes |
|---|---|---|---|
| N-01 | **Shared primitives:** `Button` (variants primary/secondary/tertiary/destructive, sizes, busy state, `type` required), `Dialog` shell (backdrop, max height, title, close, outside-click policy, focus trap, mobile sheet behavior), `TextField`/`Select`/`Textarea`, `Chip`, `Spinner`, `InlineError` | New **Phase 1B**, after tokens' step 1–3, before broad migration | `CardActionGrid` becomes a thin layout over `Button`. No dependency. Each primitive: red test, contract, migrate one consumer family per PR. This is the real consistency mechanism |
| N-02 | **Dead-class check:** a test that extracts utility classes from source and fails on classes Tailwind generates no CSS for (`immigo-gray-400`, `animate-scale-in`, unsupported `prose`) | Phase 0A.5 (quick win) | Then either define or replace each: a visual change, so each needs the owner's choice (define the missing token vs. map to an existing one) |
| N-03 | **Fix definitions of undefined tokens** (`immigo-gray-400`, `animate-scale-in` keyframe) | Phase 1 step 0 | Today's rendered result is "no class"; defining it changes pixels. Treat as C3 with before/after screenshots |
| N-04 | **Breakpoint unification:** one named breakpoint set; make the JS `isDesktop` (768) and CSS `sm:` (640) agree or document the 640–767 px behavior; fix Help/Invite modals that render desktop dialogs in a mobile shell | Phase 4 §8.1 | Needs owner choice of the canonical breakpoint |
| N-05 | **Touch targets:** document minimum (Q9) and fix 40 px header icon buttons, 36 px avatar and modal close buttons | Phase 4 §8.2, via `Button`/`IconButton` primitive | Header icons are `p-2` + 24 px icon = 40 px |
| N-06 | **One focus convention** (currently 6+ patterns: `focus:ring`, `focus-visible:ring`, `focus-visible:outline`, bare `outline-none`, border-only) defined as a token and applied inside primitives | Phase 1 tokens + 1B | Visible focus is a Constitution §1.5 invariant, so this is a defect, not polish |
| N-07 | **Typography fixes:** 149 `text-[Npx]` uses (35 distinct values, many 9–11.5 px) bypass the 5-step font-size setting; named type roles; weights actually loaded (Inter 400/500/700 loaded but `font-semibold` used 234 times, so 600 is synthesized); an Arabic-capable font stack (Inter has no Arabic glyphs); self-hosted font (already §5.4) | Phase 1 §5.2 and §5.4 | Rem-based roles keep the font-size setting working |
| N-08 | **Theme:** add system-preference option and a pre-hydration theme script (suspected flash of wrong theme: needs rendering to confirm); remove light-only `bg-white` (about 32 uses) and hex colors lacking dark variants; decide whether onboarding's private palette is intentional | Phase 1 §5.1 | Dual dark-mode mechanism already in §1.3 |
| N-09 | **Lint additions:** `jsx-a11y` and a `button-has-type` rule, banned-pattern checks (`window.confirm`, physical margins in RTL-aware components) | Phase 1 ratchet / Phase 6 | `eslint-plugin-jsx-a11y` is a devDependency: needs approval (§12 Q14). `button-has-type` is built into React lint rules already installed? Check; otherwise a ratchet test |
| N-10 | **Logical-property migration for RTL:** physical `ml/mr/pl/pr/left/right/border-l/r/text-left/right` (about 70 uses) vs 42 logical | Phase 4 §8.3 | Per-surface when migrated; verify with the Arabic scenarios |
| N-11 | **State pattern primitives:** 10 spinner variants, 5 error-banner shapes, one-off toast in `App.tsx`; consolidate into `Spinner`, `InlineError`, `Toast` | Phase 1B + §7.2 | |
| N-12 | **Marquee footer** has no pause control (WCAG 2.2.2) and 10 px text | Phase 4 §8.2 | Accessibility defect; confirm by rendering |
| N-13 | **Correct §9.2:** visual baselines gate nothing today. The first deliverable of Phase 5 is a CI job running `ui-visual` in the pinned container on PRs (approval-gated). Until then, baseline PRs have no automated protection, and §16 layer 4 is "absent", not "partial" | Phase 5, **moved earlier** to run right after Phase 0A | |
| N-14 | **Coverage gaps:** visual baselines cover 12 screens; none for modals other than notifications, onboarding, left/right panels, charts, error/empty states, tablet, or phone dark; axe scans 5 screens and skips auth, onboarding, Help, Invite, legal modals, report viewer | Phase 5 §9.2 and Phase 4 §8.2 | Extend tier-1 smoke to these screens |

Reordered sequence: **0A (cards) → 0 (authority) → 1 (tokens + dead-class fix) → 1B (primitives) → 5a (visual CI job) → 2 (contracts) → 3 → 4 → 5b → 6.** Primitives come before contracts so the contracts describe components that exist.

### 18.4 Where the blind audit and this plan disagree

| Topic | Reviewer | This plan | Resolution |
|---|---|---|---|
| Severity of missing primitives | P0 | Not recognized | Reviewer is right; N-01 |
| Dark-mode dual system | P1, same finding | §1.3 item 1 | Agree |
| Fonts | Render-blocking, no Arabic glyphs, weights not loaded | Privacy/offline/CSP only | Reviewer's additions accepted; N-07 |
| Gallery tool | Not covered | Custom dev-only route (§9.1) | No conflict |
| Scope of RTL work | Physical properties and unwrapped surfaces | Per-surface direction table | Both kept; N-10 |

### 18.5 Reviewer's own limits

Class-level evidence only: dark mode, RTL and 640–767 px behavior were not rendered. Findings marked "suspected" (flash of wrong theme, footer marquee, Help/Invite modal in the 640–767 px band) stay unconfirmed until the §17.2 rendered sweep.

---

## 19. Owner approvals and the standing UI-impact gate (recorded 2026-12-25)

### 19.1 Approvals

The owner approved **every recommendation in §12 (Q1–Q14)** and the audit recommendations D1–D14 in `docs/ui-spec/audits/card-actions-audit.md`. In effect:

| Q | Approved |
|---|---|
| Q1 | Authority map and the Historical / Reference-only classification (§4.1) |
| Q2 | Governance-file edits (`AGENTS.md` + adapters, `features.json` `uiSpecs`, `scripts/check-*.mjs`, new ratchets in `verify:governance`, CI workflows), one small PR per item, warning-only first |
| Q3 | Current panel widths are implementation detail until stated otherwise |
| Q4 | All `docs/plans/assets/*.html` are reference-only until mapped to a shipped component |
| Q5 | Post-activity behavior derived from ADR 0011 and tests; owner confirms in the stop note |
| Q6 | Keep global LTR; per-surface direction table |
| Q7 | Self-host Inter, remove the Google Fonts allowance |
| Q8 | Chromium + WebKit release-blocking; Firefox best-effort nightly; custom dev-only gallery (no Storybook) |
| Q9 | WCAG 2.2 AA; 44 px preferred touch target, 24 px floor |
| Q10 | Agents may make no visual change beyond Approved tokenized values and documented variants |
| Q11 | Extended `ui-acceptance.json` viewports (tablet, short landscape, 320, 1920) |
| Q12 | Owner is the decision-maker; decisions arrive through the stop notes in §19.2 |
| Q13 | Interview Report exemption limited to its body; no tertiary text-action row (move into grid or overflow); separate notice contract; retire `CardActions.tsx` and its tests |
| Q14 | Build shared primitives (Phase 1B); add devDependency `eslint-plugin-jsx-a11y`; canonical desktop breakpoint 768 px; define the missing tokens/classes to match the intended look after the owner reviews screenshots |

Approval of a *plan item* is not approval of a *visible change*. Every visible change still goes through §19.2.

### 19.2 Standing UI-impact gate

The agent works continuously and stops **only** in these cases:

1. **A change to current code that alters what a user sees or does.** Includes: size, spacing, color, font, icon, layout, copy, animation, focus order or style, what a control does, which controls are shown, state that persists or resets, breakpoint behavior, and the accessibility tree. It also includes a "refactor" whose before/after screenshots or geometry measurements differ by even one pixel.
2. The standing `AGENTS.md` stop conditions: protected behavior change, unexplained failing test, docs and code disagree, schema/auth/API-contract/dependency change not approved in §19.1, anything touching a linked or hosted database.

**Before** making a UI-affecting change the agent posts a **plain-language impact note** and waits: (a) what will look or behave differently, in everyday words; (b) which screens, states, devices, themes and languages; (c) who is affected; (d) before screenshots; (e) risk and how to undo it; (f) a yes/no question. Notes are batched per work unit so the owner is interrupted as little as possible. After approval the agent implements, captures after screenshots, and compares them with the note; if they differ from what was described, it stops again.

**Not UI-affecting, so no stop:** docs, tests, ratchets, governance scripts, generated files, new dev-only tooling, report-only checks. Changes proven pixel-identical by before/after screenshots and geometry diff on the affected screens are also not gated; the proof goes in the receipt.
