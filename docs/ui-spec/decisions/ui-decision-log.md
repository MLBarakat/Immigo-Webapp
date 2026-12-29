# UI decision log

Each entry records one decision: problem, options, decision, owner, date, accessibility/i18n impact, and success measure. Owner decisions arrive through the §19.2 impact notes or the plan §19.1 approval record. Agents never approve their own decision.

## 2026-12-25 — Plan approvals (Q1–Q14, audit D1–D14)

- **Problem:** The UI plan needed owner approval for authority, governance edits, dependencies, accessibility target, viewports, and the card-action decision table.
- **Options:** Approve, amend, or decline each item.
- **Decision:** Owner approved **every recommendation** in plan §12 (Q1–Q14) and the audit recommendations D1–D14 (`docs/ui-spec/audits/card-actions-audit.md`). Recorded in plan §19.1.
- **Owner:** Product owner.
- **Date:** 2026-12-25.
- **a11y/i18n impact:** WCAG 2.2 AA with 44 px preferred / 24 px floor touch targets; global LTR kept with per-surface direction table; extended viewport set approved (tablet, short landscape, 320, 1920); `eslint-plugin-jsx-a11y` approved as a devDependency.
- **Success measure:** Each later phase cites the approved item it implements; no unapproved dependency, schema, auth, or API-contract change.

## 2026-12-25 — Standing UI-impact gate (§19.2)

- **Problem:** The owner wants no surprise visual change, but agents must work continuously.
- **Options:** Stop on every plan step; work without stops; stop only for user-visible changes and AGENTS.md conditions.
- **Decision:** Stop before any change that alters what a user sees or does (or any refactor with a one-pixel screenshot/geometry diff), posting one plain-language impact note per work unit. Docs, tests, ratchets, governance scripts, generated files, and pixel-identical changes are not gated.
- **Owner:** Product owner.
- **Date:** 2026-12-25.
- **a11y/i18n impact:** Every note names affected screens, states, devices, themes, and languages.
- **Success measure:** No visible change lands without an answered note; declined changes are reverted and logged here.

## 2026-12-25 — Card action-row decisions (D1–D14, Q13)

- **Problem:** Card actions have unequal sizes, misaligned rows, 36 px text-link rows, a 3+1 wrap with four actions, 40 px dismiss targets, clippable body action rows, and report decision controls outside the grid.
- **Options:** See the audit decision table.
- **Decision (approved recommendations):**
  - **D1:** at most **3 actions per row**; fix the cards, not the grid. Welcome Back same-day (4), Resume with a due warm-up (4), and Interview Not Started with a recommendation (4) must drop to 3 grid actions; extras move to the overflow/choose-another path (no 3+1 wrap). Cards with 4 actions are a spec delta on protected F-19.
  - **D2:** Daily Brief "Yesterday's report" moves into the action grid as a 44 px action (no 36 px text link).
  - **D3:** Session Summary "Choose another", "Finish", and overflow options leave the 36 px text row; they become grid/single-column actions at 44 px (no tertiary text-action row).
  - **D4:** `CardFrame` dismiss X becomes a 44×44 target.
  - **D5:** `CardFrame` Details toggle keeps its look but gets a 44 px hit area.
  - **D6:** `ReasonChips` stay exempt from the ratchet; changing them from `<button disabled>` to a non-interactive element is a later change.
  - **D7:** `InterviewPausedNotice` gets a separate notice contract (inline row, 44 px, token colours); it does not use `CardActionGrid`.
  - **D8:** Interview Report outcome tiles are exempt as option cards but must have equal heights in a row.
  - **D9:** Report Save, Back, and "Use this focus" migrate to `CardActionGrid`.
  - **D10:** Report close X and history chart/table toggle are exempt; report retry moves to a 1-column grid when the report is brought in scope.
  - **D11:** Resume confirm/retry rows and the Interview Not Started row move to the `CardFrame` footer slot, out of the clippable body.
  - **D12:** `ActivityExitDialog` stays on the grid; add geometry cases.
  - **D13:** `CardActions.tsx` is deprecated in the ratchet and retired with its two test files in an owner-approved change.
  - **D14:** `ConversationHistory` "Review this exam" is exempt (chat message action, outside the card stage).
  - **Q13 exemption scope:** the Interview Report exemption is limited to its **body**; no tertiary text-action row; separate notice contract; `CardActions.tsx` and its tests are retired.
- **Owner:** Product owner.
- **Date:** 2026-12-25.
- **a11y/i18n impact:** 44 px minimum on all migrated actions; equal widths/heights; RTL mirroring preserved by the grid; no copy changes.
- **Success measure:** `CardActionConformance.test.tsx`, `card-action-geometry.spec.ts` (CRD-36…CRD-45), and `card-action-ratchet.test.ts` are green; ratchet baseline falls to 0 for migrated card files.

## 2026-12-25 — Interview Report exemption scope

- **Problem:** Plan v4 §1 exempted the Interview Report design without stating its scope.
- **Decision:** Exempt only the report body's option tiles and the close/toggle controls (D8/D10); action rows inside the body (Save/Back, Use this focus, retry) follow the card action contract. Close X stays 44×44.
- **Owner:** Product owner.
- **Date:** 2026-12-25.
- **Success measure:** CRD-43 passes; pending-choice Save/Back are one equal grid row.

## 2026-12-25 — Authority docs and reference assets (Q1, Q4)

- **Problem:** Multiple old plans and HTML references competed as UI authority.
- **Decision:** `docs/ui-spec/README.md` is the entry point. `FRESHNESS.md` classifies old plans as Historical and all `docs/plans/assets/*.html` as Reference-only until mapped to a shipped component.
- **Owner:** Product owner.
- **Date:** 2026-12-25.
- **Success measure:** An agent dry-run finds the UI authority list from the README alone.

## 2026-12-25 — Fonts, accessibility target, breakpoint, primitives (Q7, Q8, Q9, Q14)

- **Decision:** Self-host Inter and remove the Google Fonts allowance (Q7); Chromium + WebKit release-blocking, Firefox best-effort nightly, custom dev-only gallery (Q8); WCAG 2.2 AA, 44 px preferred / 24 px floor (Q9); build shared primitives in Phase 1B, add `eslint-plugin-jsx-a11y`, canonical desktop breakpoint **768 px**, define missing classes to match the intended look after owner screenshot review (Q14).
- **Owner:** Product owner.
- **Date:** 2026-12-25.
- **Success measure:** Phase 1/1B/4 receipts cite the decision; font request is gone from the CSP; baseline changes reviewed.

## 2026-12-25 — Card action overflow mechanism (D1–D3, D9, D13 implementation)

- **Problem:** The approved D1 rule says at most 3 actions per row with extras in overflow, but the repo had no overflow component and no new copy or component may be invented. The owner also approved the Phase 0A impact note.
- **Options:** (a) chunk each `CardActionGrid` into rows of up to three equal columns; (b) move the extra action into the existing single-column choose-another list; (c) add a new overflow menu component.
- **Decision:** (a), using only the existing grid and existing copy. `CardActionGrid` renders actions in rows of up to 3 equal columns (a lone leftover action spans its row), so no 3+1 wrap is possible. Cards with four actions keep their logical main row and put the last action in a second row: Daily Brief keeps primary/secondary/Not now in row 1 and Yesterday's report full-width in row 2; Welcome Back keeps primary/secondary/Choose another/Not now in row 1 and Open today's report full-width in row 2; Resume keeps Resume/Warm up/Start new in row 1 and Not now full-width in row 2; Interview Not Started keeps primary/Start interview/Choose another in row 1 and Finish for now full-width in row 2. Session Summary keeps up to 3 server options in row 1 and puts Choose another, Finish (when not among the options) and extra options in row 2. Report Save/Back, Use this focus and both retry actions use the grid. `CardActions.tsx`, its test and its test block in `CardLayering.test.tsx` are retired.
- **Owner:** Product owner (approved the Phase 0A impact note: "yes, I approve").
- **Date:** 2026-12-25.
- **a11y/i18n impact:** Every action is a 44 px minimum grid button; row order mirrors in RTL; no copy added or changed.
- **Success measure:** `CardActionConformance.test.tsx` (22 passed), `card-action-ratchet.test.ts` (4 passed, migrated baselines 0/1), geometry spec CRD-36…CRD-45 (21 passed), existing card specs green.

## 2026-12-25 — Self-hosted Inter implementation (§5.4, Q7)

- **Problem:** `src/index.css` imported Inter from Google Fonts and the CSP allowed `fonts.googleapis.com`/`fonts.gstatic.com`.
- **Decision:** Downloaded the exact woff2 files Google Fonts served for the current `@import` (latin and latin-ext, one variable file per subset used for weights 400/500/700) into `public/fonts/`; replaced the `@import` with local `@font-face` rules (`font-display: swap`, same unicode ranges); removed the two Google hosts from the CSP; added `/fonts/` to the service worker cache-first assets. Arabic keeps the system font (Inter has no Arabic glyphs).
- **Owner:** Product owner (Q7 approved).
- **Date:** 2026-12-25.
- **a11y/i18n impact:** Same font files and declarations, so glyphs and metrics are unchanged; no new request to a third party; offline shell can serve the font.
- **Success measure:** `tests/governance/self-hosted-fonts.test.ts` 4 passed; `npm run build` emits the two font files and the CSS references `/fonts/`.

## 2026-12-27 — Owner approval of authored UI specs (`UI-DIR-01`, `UI-GEO-01`, `UI-A11Y-01`, seven component contracts, five journey specs)

- **Problem:** The Phase 2 component contracts, geometry contract, Phase 3 journey specs, direction contract and accessibility contract were all Draft pending owner review; plan §15 sequencing keeps broad UI work behind approved contracts.
- **Options:** Approve as written and track open questions separately; amend before approval; leave Draft.
- **Decision:** Owner approved the authored specs as written on 2026-12-27 ("Approved, complete all remaining steps") and their front matter status changed to `Approved` with `reviewed: 2026-12-27`. The 15 files are `docs/ui-spec/specs/*.md` (7), `docs/ui-spec/journeys/01–05*.md` (5), `02-direction-contract.md`, `03-layout-and-responsive.md`, and `05-accessibility-contract.md`. Approval does not resolve the open questions listed in each spec; those remain for future owner decisions. Generated docs (`01-design-tokens.md`, `04-component-catalogue.md`, `06-traceability-index.md`, `journeys/06-state-matrix.md`) stay generated with `status: Draft` and are not separately approved.
- **Owner:** Product owner.
- **Date:** 2026-12-27.
- **a11y/i18n impact:** None by itself; the approved specs are the authority for later C1 work. Known gaps in the specs (manual checklist, copy fixes, Footer pause control, missing scenarios) remain recorded and have not been silently closed.
- **Success measure:** `docs/ui-spec/06-traceability-index.md` regenerated; `npm run verify:governance` passes with `Approved` assertions in the direction and accessibility contract tests.

## 2026-12-27 — Phase 1B `Button` primitive and `CardActionGrid` migration (plan §18.3 N-01, Q14)

- **Problem:** card actions had one consistent recipe inside `CardActionGrid`, while the rest of the app still hand-styled buttons and some omitted `type`; plan N-01 requires shared primitives with a contract, red tests and one consumer family migrated first.
- **Options:** create `Button` and migrate `CardActionGrid` immediately; migrate other button call sites first; leave hand-rolled buttons.
- **Decision:** Add `src/components/ui/Button.tsx` with required `type`, variants `primary|secondary|tertiary|destructive` and sizes `md|lg` (both ≥44 px), native disabled, busy logic (`aria-busy` + decorative spinner) and forwarded ref/attributes. `CardActionGrid` now renders `Button` with the exact same class token set, DOM (`span.min-w-0` label then spinner) and props as Phase 0A, so it is pixel-identical. The card-action ratchet baseline for `CardActionGrid.tsx` falls from 1 to 0. The new `specs/primitives.md` contract is Draft pending owner review; the plan item itself was approved in Q14/N-01.
- **Owner:** Product owner (Q14 primitive approval; N-01 in the approved plan).
- **Date:** 2026-12-27.
- **a11y/i18n impact:** Native `<button>` with required type; disabled/busy semantics; 44 px minimum both sizes; decorative spinner under reduced-motion policy; no copy/locale changes. No visible pixel/geometry change in card actions.
- **Success measure:** 12 `Button` unit tests red then green; existing `CardActionGrid` (3) and `CardActionConformance` (22) tests green; ratchet baselines lowered; card geometry Playwright (`CRD-36`-`CRD-45`) green; full `npm run verify` green.

## 2026-12-27 — Phase 5a visual gate and baseline approval protocol (§9.2, D7, N-13)

- **Problem:** visual baselines ran in no workflow, so a screenshot change could land without review; the plan requires a PR visual job, a `visual-change` label protocol and snapshot names that trace to a spec.
- **Decision:** add `scripts/check-visual-baseline-change.mjs` (requires the `visual-change` label and a `docs/ui-spec/` change or a `C3` note when `__screenshots__` images change); add the `visual-baseline-policy` and `visual-smoke` jobs to `.github/workflows/ui-agent.yml` using the pinned Playwright image; put `VIS-01 (UI-VISUAL-01 v1)` in each visual test title; write `docs/ui-spec/07-visual-qa.md` (Draft `UI-VISUAL-01`) with the four tiers, D7 protocol, gallery rule and budget plan.
- **Owner:** Product owner (Q2/Q8 approved in §19.1; plan N-13).
- **Date:** 2026-12-27.
- **a11y/i18n impact:** none; no product code changed.
- **Success measure:** `tests/governance/ui-visual-gate.test.ts` 10 passed; workflow YAML parses; `verify:governance` exit 0.

## 2026-12-27 — Phase 5b dev-only UI gallery (§9.1, Q8)

- **Problem:** contract components had no place to render from real source for component-level screenshots and reference shots; Q8 chose a custom dev-only gallery over Storybook.
- **Options:** Storybook devDependency; custom `gallery.html` entry; no gallery.
- **Decision:** add `gallery.html` → `src/gallery/main.tsx` → `GalleryApp.tsx` served only by Vite dev; render real components with theme, locale, direction, content length and state controls; keep `index.html` as the only production build entry and exclude `src/gallery/**` from coverage. Cover contract families 1–4 with non-portal components; record the portal/panel/live-card gaps in `07-visual-qa.md`.
- **Owner:** Product owner (Q8 approved in §19.1).
- **Date:** 2026-12-27.
- **a11y/i18n impact:** none in the shipped app; the gallery uses the real locale catalogues and mirrors with `dir` for `ar-SA`.
- **Success measure:** `tests/governance/ui-gallery.test.ts` 7 passed; `npm run build` emits no gallery files; dev render check has no errors.

## 2026-12-27 — Phase 5b quality-budget first measurements (§9.3, GAP-22)

- **Problem:** no quality-budget measurements existed for CLS, INP, LCP, long tasks, JS/wasm/image weight; plan §9.3 says measure first and commit thresholds only after two weeks.
- **Decision:** extend `tests/e2e/performance.spec.ts` with a measurement-only test over desktop, tablet and phone; classify resources into app shell JS, lazy voice assets, wasm, CSS and images; record the first run in `docs/ui-spec/07-visual-qa.md` and a receipt; do not assert or commit thresholds yet. Document that `.env.e2e` must be sourced before the preview build because a shell `VITE_SUPABASE_URL` overrides it.
- **Owner:** Product owner (plan §9.3 approved in §19.1).
- **Date:** 2026-12-27.
- **a11y/i18n impact:** none; test and docs only.
- **Success measure:** measurement test passes (1 passed, 1.3m); first numbers recorded in the receipt; no threshold in code.

## 2026-12-27 — Phase 6 agent enforcement: UI addendum and `ui-spec-conformance` playbook (§10)

- **Problem:** UI rules (change class, spec/scenario IDs, approved-spec stop rule, visual tier, UI receipt fields) were spread across the plan, the UI constitution and several skills; no single playbook or governance check enforced them.
- **Decision:** add `## UI change addendum` and `### UI change receipt additions` to `AGENTS.md` (plan §10.1–10.2); add `.agents/skills/ui-spec-conformance/SKILL.md` that extends `styling-ui-ux-a11y`, `ui-test-planning` and `ui-test-generation`; make `scripts/check-agent-docs.mjs` fail when the addendum marker, the skill pointer in `AGENTS.md`, or the skill file is missing. No new dependency, no runtime change.
- **Owner:** Product owner (plan §10 and Q2 approved in §19.1).
- **Date:** 2026-12-27.
- **a11y/i18n impact:** none; docs, skill and governance script only.
- **Success measure:** red check fails with three errors before the files exist; after the change `node scripts/check-agent-docs.mjs` is OK and `npm run verify:governance` passes (10 files / 60 tests). The pilot requirement (one real UI change with the new receipt) remains open.

## 2026-12-27 — Phase 6 lint additions and ratchet (N-09)

- **Problem:** no shared a11y lint rules or banned-pattern checks existed (plan §18.3 N-09); the code has 33 jsx-a11y violations, 50 `<button>` elements without `type`, one `window.confirm` and 23 physical direction classes.
- **Decision:** add the approved `eslint-plugin-jsx-a11y` devDependency (Q14). Enable its recommended rules that pass today (27) in `eslint.config.js`; keep the 7 rules with existing violations off there and count them, plus the banned patterns, in `scripts/check-ui-lint-ratchet.mjs` against `tests/governance/ui-lint-baseline.json`. A baseline raise needs an approved C3 note. `button-has-type` is tracked by the ratchet script (no new `eslint-plugin-react` dependency).
- **Owner:** Product owner (Q14 approved in §19.1).
- **Date:** 2026-12-27.
- **a11y/i18n impact:** none now; the rules prevent new violations. Fixing existing ones changes behavior and stays gated by §19.2.
- **Success measure:** ratchet red on zero baseline, green on current counts; `npm run lint` exit 0 with the 27 rules enabled.

## 2026-12-27 — Phase 6 pilot: card surface token migration (C1)

- **Problem:** Phase 6 exit criterion §10.3 needed one real UI change through the new playbook and receipt; `CardFrame` still used brand variables and default palette classes where semantic tokens now exist.
- **Options:** (a) wait for an owner-approved visible change; (b) migrate three roles whose semantic token values already equal the current classes, proving pixel identity.
- **Decision:** (b). Card background `bg-star-white dark:bg-gray-800` → `bg-surface-raised`; subtitle `text-immigo-gray-600 dark:text-gray-300` → `text-text-secondary`; dismiss icon `text-immigo-gray-500 dark:text-gray-400` → `text-text-muted`. All three are exactly equal in both themes (brand variables `--star-white`, `--immigo-gray-500/600` already flip to the same dark values). Brand-toned borders, eyebrow and title stay on the brand palette.
- **Owner:** Product owner (plan §5.5 order, Q10 token conformance; no impact note needed because the change is pixel-identical, §19.2).
- **Date:** 2026-12-27.
- **a11y/i18n impact:** none; same elements, roles, labels and focus order; light/dark and en-US/ar-SA rendered equal.
- **Success measure:** token ratchet falls to `dark` 856 / `palette` 830; before/after screenshots differ by at most 2/255 on font edges; receipt records the proof.

## 2026-12-28 — Phase 6 close-out and §16 report correction (docs only)

- **Problem:** Phase 6's three §10.3 exit criteria were all met by `51cf59d` (addendum/playbook/governance check), `ab629e2` (pilot card token migration) and `b588afd` (receipt addendum), but the status table still labeled Phase 6 `partial`, several `PROGRESS.md` rows still called approved specs Draft, and the §16 coverage report still listed contracts 2–4 as Draft.
- **Decision:** Correct the current-position statuses and §16 report to match the 2026-12-27 owner approvals (`2f84f28`); mark Phase 6 `done (exit criteria met; receipts)` and Phase 4-code `partial` with its open items. No code, test, spec status, registry or baseline changed.
- **Owner:** Product owner (owner asked to assess Phase 6 and approved the next steps on 2026-12-28).
- **Date:** 2026-12-28.
- **a11y/i18n impact:** none; docs only.
- **Success measure:** `node scripts/check-agent-docs.mjs` OK; `npm run verify:governance` exit 0; receipt `docs/receipts/2026-12-28-Phase6-closeout-receipt.md`.

## 2026-12-28 — Lint ratchet burn-down: explicit `type="button"` on untyped buttons

- **Problem:** the Phase 6 lint ratchet (`N-09`) carried `buttonNoType: 50` — 49 real `<button>` elements with no explicit `type` and one JSDoc mention. Untyped buttons default to `submit` inside a form, which is a latent bug class, and the ratchet baseline blocked progress toward a clean baseline.
- **Options:** leave the baseline at 50 pending a gated change; add `type="button"` mechanically to every untyped button; change buttons to the shared `Button` primitive (larger visible refactor).
- **Decision:** add `type="button"` to the 49 real buttons (all outside `<form>` elements, so no submit behavior changes) and correct the JSDoc mention; lower `buttonNoType` baseline 50 → 0. No visual, copy, keyboard, focus-order, theme, locale or RTL change. Remaining gated baseline stays at 33 jsx-a11y violations, 1 `window.confirm`, 23 physical direction classes.
- **Owner:** Product owner (owner approved the next-steps list on 2026-12-28, including lint ratchet burn-down; this unit is behavior-preserving under §19.2's non-gated class).
- **Date:** 2026-12-28.
- **a11y/i18n impact:** none; same roles, labels and focus order; explicit `type` is the jsx-a11y / HTML conformance fix. No locale or direction change.
- **Success measure:** `node scripts/check-ui-lint-ratchet.mjs` reports `buttonNoType 0/0`; `npm run lint`, `npm run typecheck:test`, `npx vitest run src/components` (66 files / 537 tests) and `npm run verify:governance` exit 0; receipt `docs/receipts/2026-12-28-lint-ratchet-button-type-receipt.md`.

## 2026-12-28 — Lint ratchet burn-down: redundant roles and logical direction utilities

- **Problem:** the lint ratchet carried two `jsx-a11y/no-redundant-roles` findings and 23 physical direction utility matches. Most physical matches resolve identically to logical utilities under the current direction contract; the rest would change rendered RTL or behavior.
- **Options:** convert all 23 (visible RTL changes, gated); convert only the direction-context-equivalent 21 plus remove two redundant roles (behavior- and a11y-tree-identical); leave the baseline untouched.
- **Decision:** remove `role="button"` from `ReasonChips`'s native `<button>` and `role="region"` from `InterviewReportContent`'s labelled `<section>`; promote `jsx-a11y/no-redundant-roles` into `eslint.config.js` and delete it from the ratchet baseline. Convert 21 physical utilities to logical equivalents in `AuthPage`, `CenterPanel`, `ConversationHub`, `AccountSettingsPage` and `MobileMenuOverlay` where the direction context makes the computed margins/padding/border identical in every locale. Leave `ChatInput.tsx` `pr-14` (RTL textarea) and `Button.tsx` spinner `border-r-transparent` in the baseline because converting them changes RTL rendering.
- **Owner:** Product owner (owner approved the next-steps list on 2026-12-28 including lint ratchet burn-down; this unit is pixel-identical / implicit-role-identical under §19.2).
- **Date:** 2026-12-28.
- **a11y/i18n impact:** none. Implicit roles unchanged (`button`, labelled `section` -> `region`); logical utilities resolve to the same physical sides in every supported locale; no copy or direction change.
- **Success measure:** `node scripts/check-ui-lint-ratchet.mjs` reports `jsx-a11y rules 6` and `physicalDirectionClass 2/2`; `npm run lint` enforces `no-redundant-roles`; `npm run verify:governance` exit 0; `npx vitest run src/components` 66 files / 537 tests passed; receipt `docs/receipts/2026-12-28-lint-ratchet-redundant-roles-and-logical-utilities-receipt.md`.

## 2026-12-28 — Token migration: analytics components to semantic tokens

- **Problem:** the Phase 1 token ratchet still carries 830 palette utilities and 856 `dark:` overrides; the analytics components use exact palette/`immigo-gray` pairs that duplicate semantic token values in both themes.
- **Options:** leave the baseline; migrate only exact light+dark pairs to semantic tokens (pixel-identical); migrate mismatched tone pairs (visible color change, owner-gated).
- **Decision:** migrate the 41 exact pairs in `MetricTile`, `CategoryMastery`, `ActivityCalendar`, `SessionAnalytics` and `ProgressPanel` to semantic token utilities (`bg-surface-raised`, `bg-surface-subtle`, `border-border-subtle`, `text-text-secondary`, `text-text-muted`) and lower the baseline `palette` 830 → 789 and `dark` 856 → 815. Pairs whose light or dark value differs from any semantic token (for example `text-immigo-gray-600 dark:text-gray-400`, `bg-immigo-gray-200 dark:bg-gray-700`, hover `bg-immigo-gray-50 dark:hover:bg-gray-700`) are left unchanged.
- **Owner:** Product owner (owner approved the next-steps list on 2026-12-28 including token migration; exact-value swap under §19.2's non-gated class).
- **Date:** 2026-12-28.
- **a11y/i18n impact:** none. Computed colors are identical in light and dark themes; no layout, copy, focus, state, locale or RTL change; accessibility tree unchanged.
- **Success measure:** `ui-token-ratchet.test.ts` 7 passed with exact totals 789/815; focused analytics 5 files / 33 tests and full components 66 files / 537 tests passed; `npm run lint`, `typecheck:test`, `build`, `verify:governance` exit 0; receipt `docs/receipts/2026-12-28-token-migration-analytics-receipt.md`.

## 2026-12-28 — Token migration: report card components to semantic tokens

- **Problem:** after the analytics migration the token ratchet carried 789 palette utilities and 815 `dark:` overrides; the four report card components (`cards/report`) use exact palette/`immigo-gray` pairs that duplicate semantic token values in both themes.
- **Options:** leave the baseline; migrate only exact light+dark pairs to semantic tokens (pixel-identical); migrate mismatched tone pairs (visible color change, owner-gated).
- **Decision:** migrate the 34 exact pairs in `ReportScorecard`, `ReportDecision`, `ReportOutcomes` and `InterviewReportContent` to semantic token utilities (`bg-surface-raised`, `bg-surface-subtle` hover, `border-border-subtle`, `text-text-secondary`, `text-text-muted`) and lower the baseline `palette` 789 → 755 and `dark` 815 → 781. Non-exact pairs (`text-immigo-gray-600 dark:text-gray-400`, `bg-star-white dark:bg-gray-900`, `bg-white/70`, `dark:bg-black/20`, emerald/rose/amber/blue palette pairs) are left unchanged.
- **Owner:** Product owner (owner approved the next-steps list on 2026-12-28 including token migration; exact-value swap under §19.2's non-gated class).
- **Date:** 2026-12-28.
- **a11y/i18n impact:** none. Computed colors are identical in light and dark themes; no layout, copy, focus, state, locale or RTL change; accessibility tree unchanged.
- **Success measure:** `ui-token-ratchet.test.ts` 7 passed with exact totals 755/781; focused report card suites 4 files / 54 tests and full components 66 files / 537 tests passed; `npm run lint`, `typecheck:test`, `build`, `verify:governance` exit 0; receipt `docs/receipts/2026-12-28-token-migration-report-cards-receipt.md`.

## 2026-12-28 — Token migration: top-level card components to semantic tokens

- **Problem:** after the report-card migration the token ratchet carried 755 palette utilities and 781 `dark:` overrides; the nine top-level card components use exact palette/`immigo-gray` pairs that duplicate semantic token values in both themes.
- **Options:** leave the baseline; migrate only exact light+dark pairs to semantic tokens (pixel-identical); migrate mismatched tone pairs (visible color change, owner-gated).
- **Decision:** migrate the 50 exact pairs in `ActivityInProgressBanner`, `CardFrame`, `CardSkeleton`, `DailyBriefCard`, `InterviewNotStartedCard`, `ReasonChips`, `ResumeInterviewCard`, `SessionSummaryCard` and `WelcomeBackCard` to semantic token utilities (`bg-surface-raised`, `bg-surface-subtle`, `hover:bg-surface-subtle`, `text-text-secondary`, `text-text-muted`) and lower the baseline `palette` 755 → 705 and `dark` 781 → 731. Non-exact pairs (`text-immigo-gray-600 dark:text-gray-200`, `text-immigo-gray-700 dark:text-gray-200`, `border-immigo-gray-200 dark:border-gray-600`, `dark:border-gray-700`, `bg-star-white dark:bg-gray-900`), alpha variants and palette pairs are left unchanged.
- **Owner:** Product owner (owner approved the next-steps list on 2026-12-28 including token migration; exact-value swap under §19.2's non-gated class).
- **Date:** 2026-12-28.
- **a11y/i18n impact:** none. Computed colors are identical in light and dark themes; no layout, copy, focus, state, locale or RTL change; accessibility tree unchanged.
- **Success measure:** `ui-token-ratchet.test.ts` 7 passed with exact totals 705/731; focused cards suites 14 files / 118 tests and full components 66 files / 537 tests passed; `npm run lint`, `typecheck:test`, `build`, `verify:governance` exit 0; receipt `docs/receipts/2026-12-28-token-migration-cards-receipt.md`.

## 2026-12-28 — Token migration: shell and panel components to semantic tokens

- **Problem:** after the top-level card migration the token ratchet carried 705 palette utilities and 731 `dark:` overrides; the app shell and panel components (`App`, `Header`, `LeftPanel`, `CenterPanel`, `RightPanel`, `ConversationHistory`, `MobileMenuOverlay`, `help/HelpPopover`) use exact palette/`immigo-gray` pairs that duplicate semantic token values in both themes.
- **Options:** leave the baseline; migrate only exact light+dark pairs to semantic tokens (pixel-identical); migrate mismatched tone pairs (visible color change, owner-gated).
- **Decision:** migrate the 74 exact pairs in `App`, `CenterPanel`, `ConversationHistory`, `Header`, `LeftPanel`, `MobileMenuOverlay`, `RightPanel` and `HelpPopover` to semantic token utilities (`bg-surface-raised`, `bg-surface-subtle`, `hover:bg-surface-subtle`, `bg-surface-canvas`, `border-border-subtle`, `border-border-strong`, `text-text-secondary`, `text-text-muted`) and lower the baseline `palette` 705 → 631 and `dark` 731 → 657. Non-exact pairs (`bg-immigo-gray-50/60 dark:bg-gray-900/40`, `hover:bg-immigo-gray-50 dark:hover:bg-gray-700`, `border-immigo-gray-200 dark:border-gray-600`, `border-immigo-gray-300 dark:border-gray-700`, `text-immigo-gray-500 dark:text-gray-300`, `bg-star-white dark:bg-gray-900`), alpha variants and palette pairs are left unchanged.
- **Owner:** Product owner (owner approved the next-steps list on 2026-12-28 including token migration; exact-value swap under §19.2's non-gated class).
- **Date:** 2026-12-28.
- **a11y/i18n impact:** none. Computed colors are identical in light and dark themes; no layout, copy, focus, state, locale or RTL change; accessibility tree unchanged.
- **Success measure:** `ui-token-ratchet.test.ts` 7 passed with exact totals 631/657; focused shell/panel/overlay suites 12 files / 156 tests and full components 66 files / 537 tests passed; `npm run lint`, `typecheck:test`, `build`, `verify:governance` exit 0; receipt `docs/receipts/2026-12-28-token-migration-shell-panels-receipt.md`.

## 2026-12-28 — Token migration: modals, overlays and settings to semantic tokens

- **Problem:** after the shell/panel migration the token ratchet carried 631 palette utilities and 657 `dark:` overrides; the modal, overlay, settings, activity and primitive components use exact palette/`immigo-gray` pairs that duplicate semantic token values in both themes.
- **Options:** leave the baseline; migrate only exact light+dark pairs to semantic tokens (pixel-identical); migrate mismatched tone pairs (visible color change, owner-gated).
- **Decision:** migrate the 92 exact pairs in `ApplicationSettingsModal`, `NotificationsPanel`, `HelpSupportModal`, `AudioDeviceSettings`, `InviteFriendsModal`, `FocusAreaCombobox`, `SubscriptionModal`, `ActivityExitDialog`, `EndedComposer`, `EnglishStageActions`, `Button` and `FontSizeSelector` to semantic token utilities (`bg-surface-raised`, `bg-surface-subtle`, `hover:bg-surface-subtle`, `border-border-subtle`, `border-border-strong`, `text-text-secondary`, `text-text-muted`) and lower the baseline `palette` 631 → 539 and `dark` 657 → 565. Non-exact pairs (`bg-star-white dark:bg-gray-700`, `bg-star-white dark:bg-gray-900`, `bg-immigo-gray-50 dark:bg-gray-800`, `hover:bg-immigo-gray-50 dark:hover:bg-gray-700`, `border-immigo-gray-200 dark:border-gray-600`, `dark:border-gray-600`, `text-immigo-gray-600/700 dark:text-gray-400`, `text-immigo-gray-700 dark:text-gray-300`), alpha variants and palette pairs are left unchanged. `Button.test.tsx` variant class assertions were updated from the old palette classes to `bg-surface-raised` / `bg-surface-subtle` (behavior unchanged).
- **Owner:** Product owner (owner approved the next-steps list on 2026-12-28 including token migration; exact-value swap under §19.2's non-gated class).
- **Date:** 2026-12-28.
- **a11y/i18n impact:** none. Computed colors are identical in light and dark themes; no layout, copy, focus, state, locale or RTL change; accessibility tree unchanged.
- **Success measure:** `ui-token-ratchet.test.ts` 7 passed with exact totals 539/565; focused modal/settings/activity suites 12 files / 79 tests and full components 66 files / 537 tests passed; `npm run lint`, `typecheck:test`, `build`, `verify:governance` exit 0; receipt `docs/receipts/2026-12-28-token-migration-modals-settings-receipt.md`.

## 2026-12-28 — Token migration: charts, reports and panels to semantic tokens

- **Problem:** after the modals/settings migration the token ratchet carried 539 palette utilities and 565 `dark:` overrides; the charts, reports and panels components use exact palette/`immigo-gray` pairs that duplicate semantic token values in both themes.
- **Options:** leave the baseline; migrate only exact light+dark pairs to semantic tokens (pixel-identical); migrate mismatched tone pairs (visible color change, owner-gated).
- **Decision:** migrate the 23 exact pairs in `ProgressCharts`, `SegmentBar`, `PanelSubsection`, `PanelStack`, `ReportFactsView` and `reportFactsSections` to semantic token utilities (`bg-surface-raised`, `bg-surface-subtle`, `border-border-subtle`, `border-border-strong`, `text-text-secondary`, `text-text-muted`) and lower the baseline `palette` 539 → 516 and `dark` 565 → 542. Non-exact pairs (`bg-immigo-gray-50 dark:bg-gray-800`, `dark:border-gray-600`, `text-immigo-gray-700 dark:text-gray-300`), alpha variants and palette pairs (art-blue, art-red, emerald) are left unchanged. `PanelSection.test.tsx` and `PanelSpacing.test.tsx` assertions were updated from `bg-star-white` to `bg-surface-raised` (behavior unchanged).
- **Owner:** Product owner (owner approved the next-steps list on 2026-12-28 including token migration; exact-value swap under §19.2's non-gated class).
- **Date:** 2026-12-28.
- **a11y/i18n impact:** none. Computed colors are identical in light and dark themes; no layout, copy, focus, state, locale or RTL change; accessibility tree unchanged.
- **Success measure:** `ui-token-ratchet.test.ts` 7 passed with exact totals 516/542; focused charts/reports/panels suites 8 files / 43 tests and full components 66 files / 537 tests passed; `npm run lint`, `typecheck:test`, `build`, `verify:governance` exit 0; receipt `docs/receipts/2026-12-28-token-migration-charts-reports-panels-receipt.md`.

## 2026-12-29 — Lint ratchet burn-down: `interactive-supports-focus` (radiogroup/menu focusability)

- **Problem:** the jsx-a11y `interactive-supports-focus` rule was disabled in `eslint.config.js` and counted 7 violations in `tests/governance/ui-lint-baseline.json`. Seven `<div>` containers with `role="radiogroup"` or `role="menu"` and a keyboard handler had no `tabIndex`, so keyboard users could not Tab to them.
- **Options:** leave the baseline; add `tabIndex={0}` to the 7 containers and enforce the rule at 0 (owner approved).
- **Decision:** add `tabIndex={0}` to the 4 radiogroups in `ApplicationSettingsModal.tsx` (theme, font size, mic mode, barge-in), the language menu in `LanguageSelector.tsx`, the onboarding learning-mode radiogroup in `LearningModeStep.tsx`, and the onboarding profile-question radiogroup in `ProfileQuestion.tsx`. Enable `jsx-a11y/interactive-supports-focus` at `error` in `eslint.config.js` and remove it from the ratchet baseline (jsx-a11y rules 6 → 5).
- **Owner:** Product owner (approved the §19.2 impact note on 2026-12-29: adds 7 keyboard tab stops; mouse/touch, screen-reader announcements and visuals unchanged).
- **Date:** 2026-12-29.
- **a11y/i18n impact:** positive for keyboard users (containers are now Tab-reachable, arrow keys move between options as before). No change to labels, roles, announcements, focus styling, layout, theme, locale or RTL.
- **Success measure:** `npx eslint src` exit 0 with the rule enabled; `node scripts/check-ui-lint-ratchet.mjs` OK (189 files; jsx-a11y rules 5); `npm run typecheck:test`, `npx vitest run src/components` (66 files / 537 tests), `npm run verify:governance`, `npm run build` exit 0; receipt `docs/receipts/2026-12-29-lint-ratchet-interactive-supports-focus-receipt.md`.

## 2026-12-29 — Lint ratchet burn-down: `no-noninteractive-tabindex` (Footer disclaimer exception)

- **Problem:** `jsx-a11y/no-noninteractive-tabindex` counted 1 violation at `Footer.tsx:66`, where the disclaimer `<p tabIndex={0}>` is intentionally keyboard-focusable so its marquee can reveal clipped text on focus (required by the approved `UI-SHELL-01` spec and protected by `Footer.test.tsx`).
- **Options:** keep behavior with a documented lint exception for focusable `<p>` (recommended); remove focusability (accessibility regression + spec change); convert the disclaimer to a real button with a keyboard action (larger scope, changes announcement).
- **Decision (owner approved option 1 on 2026-12-29):** keep the footer markup and behavior unchanged; enable `jsx-a11y/no-noninteractive-tabindex` at `error` with `{ tags: ['p'], roles: ['tabpanel'], allowExpressionValues: true }` in `eslint.config.js` and keep the same option in `eslint.a11y.config.js`; remove the rule from the ratchet baseline (jsx-a11y rules 5 → 4). Every non-`<p>` non-interactive element with a positive `tabIndex` still fails.
- **Owner:** Product owner (approved option 1 on 2026-12-29).
- **Date:** 2026-12-29.
- **a11y/i18n impact:** none; no markup, AT announcement, copy, layout, theme, locale or RTL change. Keyboard focusability of the footer disclaimer is preserved.
- **Success measure:** `npx eslint src` exit 0; `node scripts/check-ui-lint-ratchet.mjs` OK (189 files; jsx-a11y rules 4); `npm run typecheck:test`, `Footer.test.tsx` (8 tests), full `src/components` suite, `npm run verify:governance`, `npm run build` exit 0; receipt `docs/receipts/2026-12-29-lint-ratchet-footer-disclaimer-tabindex-receipt.md`.

## 2026-12-29 — Lint ratchet burn-down: modal backdrop clicks and Interview report Escape handler

- **Problem:** `click-events-have-key-events` (9) and `no-noninteractive-element-interactions` (9) flagged inner modal panels' `onClick={stopPropagation}` (and Progress report viewer's clickable dialog/panel) plus the Interview report card's inline `onKeyDown` Escape handler on a `<section>`; `no-static-element-interactions` counted 3 (including ProgressReportViewer line 90).
- **Options:** leave the baseline; refactor click wiring to backdrop target checks and move Escape handling to a native listener (behavior-preserving); remove keyboard/mouse behaviors or add dialog roles that change announcements.
- **Decision (owner approved 2026-12-29):** change the backdrop click handlers in HelpSupportModal, InviteFriendsModal, MobileMenuOverlay, NotificationsPanel, RightPanel, SubscriptionModal, HelpPopover and ProgressReportViewer to close only when `event.target === event.currentTarget`, removing the inner panels' `stopPropagation` click handlers. In ProgressReportViewer move `role="dialog"`, `aria-modal` and `aria-labelledby` to the inner `<section>` and make the wrapper `role="presentation"`. In InterviewReportContent keep the same guarded Escape behavior via `useCallback` close + a native `keydown` listener on the section ref, removing the JSX `onKeyDown`. Enforce `click-events-have-key-events` and `no-noninteractive-element-interactions` (remove from baseline), lower `no-static-element-interactions` 3 → 2. Remaining baseline: jsx-a11y 4 across 2 rules.
- **Owner:** Product owner (approved 2026-12-29).
- **Date:** 2026-12-29.
- **a11y/i18n impact:** none; same click/Escape behavior, same accessible names/roles (dialog role moved one DOM level in ProgressReportViewer; same label and content), no visual, focus, copy, theme, locale or RTL change.
- **Success measure:** `npx eslint src` exit 0; `node scripts/check-ui-lint-ratchet.mjs` OK (189 files; jsx-a11y rules 2); focused 11 files / 105 tests, full `src/components` suite and `npm run build` passed; receipt `docs/receipts/2026-12-29-lint-ratchet-modal-backdrop-clicks-receipt.md`.

## 2026-12-29 — Lint ratchet burn-down: `label-has-associated-control` (depth-3 wrapped labels)

- **Problem:** `jsx-a11y/label-has-associated-control` counted 2 violations at `HelpSupportModal.tsx:317` (Share diagnostics checkbox row) and `RightPanel.tsx:728` (learning-mode radio option cards) with the rule's default depth-2 text scan. Both labels wrap a real input and visible label text, but the text sits one wrapper level deeper.
- **Options:** leave the baseline; configure `{ depth: 3 }` for the rule (recommended, behavior-preserving); flatten both labels' markup (layout/visual regression risk); add duplicate `aria-label` (changes screen-reader announcement).
- **Decision (owner approved option 1 on 2026-12-29):** enable `jsx-a11y/label-has-associated-control` as `['error', { depth: 3 }]` in `eslint.config.js`, mirror the same option in `eslint.a11y.config.js`, and remove the rule from `tests/governance/ui-lint-baseline.json` (jsx-a11y rules 2 → 1; baseline 4 → 2 across 2 → 1 rule). The rule remains active for labels that lack a control or accessible text within 3 levels.
- **Owner:** Product owner (approved option 1 on 2026-12-29).
- **Date:** 2026-12-29.
- **a11y/i18n impact:** none; no markup, accessible name, announcement, copy, focus, layout, theme, locale or RTL change. Both inputs already expose their visible label text.
- **Success measure:** `npx eslint src` exit 0; `node scripts/check-ui-lint-ratchet.mjs` OK (189 files; jsx-a11y rules 1); `npm run typecheck:test`, full `src/components` suite, `npm run verify:governance` (10 governance files / 60 tests) and `npm run build` exit 0; receipt `docs/receipts/2026-12-29-lint-ratchet-label-depth-receipt.md`.

## 2026-12-29 — Lint ratchet burn-down: `no-static-element-interactions` (backdrop role and CardStage Escape listener)

- **Problem:** `jsx-a11y/no-static-element-interactions` counted 2 violations at `ActivityExitDialog.tsx:48` (dimmed backdrop `<div onMouseDown>` that cancels when the click target is the backdrop) and `CardStage.tsx:101` (`<section onKeyDown>` that dismisses an open card on Escape when `onDismiss` is provided).
- **Options:** leave the baseline; add `role="presentation"` to the decorative backdrop and move the same Escape logic to a native `keydown` listener on the same stage element (recommended, behavior-preserving); add an interactive role/keyboard support that changes semantics or announcements.
- **Decision (owner approved option 1 on 2026-12-29):** add `role="presentation"` to the `ActivityExitDialog` backdrop while keeping the same `onMouseDown` target check and busy guard; replace `CardStage`'s inline JSX `onKeyDown` with a native `keydown` listener attached to the same `<section>` ref via `useEffect` (same guarded callback: only Escape, only while open, only when `onDismiss` exists; `preventDefault` + `stopPropagation` + `onDismiss`). Remove the `no-static-element-interactions` override from `eslint.config.js` so the recommended rule enforces, and remove the rule from `tests/governance/ui-lint-baseline.json` (jsx-a11y baseline 2 → 0; rules 1 → 0).
- **Owner:** Product owner (approved option 1 on 2026-12-29).
- **Date:** 2026-12-29.
- **a11y/i18n impact:** none; same backdrop click cancellation (unless busy), same Escape dismissal scope and timing, same focus/layout/announcements, no copy, theme, locale or RTL change. The backdrop was already decorative; `role="presentation"` makes that explicit.
- **UI specs:** `UI-OVERLAY-01`, `UI-COMPOSER-01`, `UI-CARD-01`, `UI-A11Y-01` (all v1, Approved); scenarios `MOD-08`, `CTR-11`, `CTR-12`, `CRD-42`, `A11Y-01`.
- **Success measure:** `npx eslint src` exit 0; `node scripts/check-ui-lint-ratchet.mjs` OK (189 files; jsx-a11y rules 0); `npm run typecheck:test`, focused `ActivitySurfaces`/`CardStage` (2 files / 19 tests), full `src/components` suite, `npm run verify:governance` (10 governance files / 60 tests) and `npm run build` exit 0; receipt `docs/receipts/2026-12-29-lint-ratchet-static-interactions-receipt.md`.

## 2026-12-29 — Lint ratchet burn-down: `window.confirm` replaced by inline clear confirmation on collapsed RightPanel

- **Problem:** `window.confirm` counted 1 at `RightPanel.tsx:520`, where the collapsed right rail's Clear trash icon opened the browser's native blocking confirm popup. The expanded panel already uses the approved inline `role="group"` confirmation with heading, message, "Yes, clear", "Cancel", focus trap and Escape.
- **Options:** leave the baseline; reuse the existing inline confirmation by expanding the panel and focusing the Clear button on cancel (recommended); add a new modal confirmation dialog (deviates from `UI-OVERLAY-01`, which specifies clear confirmation as an inline group, not an overlay).
- **Decision (owner approved option 1 on 2026-12-29):** in `RightPanel`, `handleCollapsedClear` now guards the same empty/in-flight conditions, sets `showClearConfirm(true)` and calls `onToggleCollapse()` so the panel expands and shows the existing inline confirmation. Added a small focus-restore effect so Cancel/Escape returns focus to the Clear button once it re-mounts (the old direct focus call ran while that button was unmounted). Lowered `windowConfirm` baseline 1 → 0. Added 2 tests in `RightPanel.test.tsx` covering expand + inline confirmation without `window.confirm`, confirm clearing, cancel and focus return.
- **Owner:** Product owner (approved option 1 on 2026-12-29).
- **Date:** 2026-12-29.
- **UI specs:** `UI-OVERLAY-01` (v1, Approved), `UI-A11Y-01` (v1, Approved); scenarios `LFT-05`, `A11Y-01`.
- **a11y/i18n impact:** positive for accessibility and i18n — replaces the browser popup (browser-localized buttons, no page heading/focus management) with the in-page group already translated in all 4 locales, with focus trap, visible heading and Escape cancel. Visible change: clicking Clear on the collapsed rail expands the Controls panel to show the existing confirmation; confirming clears as before. No new copy, colors, components or tokens; dark/RTL unaffected (existing group behavior).
- **Success measure:** `npx eslint src` exit 0; `node scripts/check-ui-lint-ratchet.mjs` OK (189 files; jsx-a11y rules 0; windowConfirm 0/0); `npm run typecheck:test`, focused `RightPanel`/`PanelHeaders`/`RtlOverlays` (3 files / 65 tests), full `src/components` suite, `npm run verify:governance` (10 governance files / 60 tests) and `npm run build` exit 0; receipt `docs/receipts/2026-12-29-lint-ratchet-window-confirm-receipt.md`.

## 2026-12-29 — Lint ratchet burn-down: `physicalDirectionClass` (logical direction classes)

- **Problem:** `physicalDirectionClass` counted 2: `ChatInput.tsx:44` `pr-14` (with a paired physical `right-3` send button on line 55) and `Button.tsx:64` `border-r-transparent` on the busy spinner. These do not mirror in RTL; `ChatInput` is rendered only in the dev gallery (`UI-COMPOSER-01` open question notes no production importer), while `Button` is production-wide.
- **Options:** leave the baseline; switch to logical utilities (`pe-14` / `end-3`, `border-e-transparent`, recommended); keep physical classes with a C3 exception note.
- **Decision (owner approved option 1 on 2026-12-29):** change `ChatInput` textarea `pr-14` → `pe-14` and paired send button `right-3` → `end-3`; change `Button` busy spinner `border-r-transparent` → `border-e-transparent`; lower `physicalDirectionClass` baseline 2 → 0. Added a `Button.test.tsx` assertion that the spinner uses `border-e-transparent` and not `border-r-transparent`. Updated the Draft `primitives.md` recipe and the `composer-activity.md` Geometry/Direction notes to reflect the logical classes. All tracked ratchet counts are now 0.
- **Owner:** Product owner (approved option 1 on 2026-12-29).
- **Date:** 2026-12-29.
- **UI specs:** `UI-DIR-01` (v1, Approved), `UI-COMPOSER-01` (v1, Approved), `UI-PRIM-01` (Draft), `UI-A11Y-01` (v1, Approved); scenarios `I18N-02`, `I18N-03`, `I18N-04`, `CTR-01`, `CRD-42`, `A11Y-01` (exercised by focused suites; no browser E2E run for this item).
- **a11y/i18n impact:** LTR rendering pixel-identical (`pe`/`end` resolve to right, `border-e` to right border). In RTL the gallery composer send button and padding move to the trailing (left) edge as the Direction contract requires, and the reduced-motion Button spinner gap mirrors; spinning animation visually unchanged. No copy, size, color, token or layout change.
- **Success measure:** `npx eslint src` exit 0; `node scripts/check-ui-lint-ratchet.mjs` OK (189 files; jsx-a11y rules 0; physicalDirectionClass 0/0); `npm run typecheck:test`, focused `Button`/`ui-direction-contract`/`ui-gallery` (3 files / 22 tests), full `src/components` suite, `npm run verify:governance` (10 governance files / 60 tests) and `npm run build` exit 0; receipt `docs/receipts/2026-12-29-lint-ratchet-physical-direction-receipt.md`.

## Inherited decisions (precedent)

| Decision | Source | Rule |
|---|---|---|
| One card action layout (`CardActionGrid`) | Plan v4 §6 C-1 | Equal columns, 44 px minimum, primary first, mirrors in RTL. |
| Server owns numbers and prose | ADR 0003, 0006, 0010, 0013 | Client renders payload values; no readiness or pass-likelihood claims. |
| Global LTR, per-surface `dir` | Plan §2.3, Q6 | Do not flip the document direction; password fields force `dir="ltr"`. |
| Card precedence and dismissal rules | ADR 0007, F-19 invariants | Coordinator priority order; no duplicate state flags. |
| Ended/interrupted activity never shows active composer | ADR 0011 | Late sends rejected. |
| One feature or bug per change; no drive-by refactor | `docs/CHANGE_POLICY.md` | Characterisation tests before any refactor. |
