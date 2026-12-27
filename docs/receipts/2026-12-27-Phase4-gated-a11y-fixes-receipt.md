# Change receipt — Phase 4 gated accessibility fixes and overlay inventory sync

**Date:** 2026-12-27
**Branch / commits:** `dev`, commits `16e587e`, `4455c88`, `8b4582c`, `31cded7`, `fc00101`, `cb8cb30`, `2f73d06`, `12b7b14`, `97d602b`, `4e97b4a` (local only; not pushed)

```text
Feature ID: F-10 Accessibility and responsive layout (primary); F-01, F-06, F-08, F-11, F-12, F-17, F-19 touched through docs/specs. Contracts UI-A11Y-01, UI-OVERLAY-01, UI-PANEL-01, UI-DIR-01.
Behavior change: Implements the owner-approved Phase 4 gated accessibility fixes from plan §8.2/§19.2:
  1. Corrects stale Escape claims in the overlays contract (docs only).
  2. FocusAreaCombobox Backspace removes the last selected chip when the query is empty.
  3. Names WCAG 2.2 AA target and 44 px preferred / 24 px floor in docs/CONSTITUTION.md §1.5 (docs only).
  4. LanguageSelector menu: Enter/Space toggle, ArrowUp/Down/Home/End roving focus, selected-language initial focus, Escape close/focus return, outside pointerdown close.
  5. ApplicationSettingsModal theme/font-size/mic-mode/barge-in radiogroups reuse handleRadioGroupKeys with roving tabindex, type=button and group labels.
  6. Global prefers-reduced-motion policy in src/index.css; Footer marquee suppressed with transition none under reduce; AppLoadingOverlay exposes role=status, aria-live=polite, aria-busy=true.
  7. Header icon buttons/avatar, modal/drawer close controls and FocusAreaCombobox chips raised to 44 px targets (min-h-11/min-w-11 or h-11/w-11).
  8. AuthPage mode-appropriate autoComplete hints: name on sign-up; username (sign-in) vs email (sign-up); password already current-password/new-password.
  9. Focus-not-obscured: LeftPanel/RightPanel scroll containers reserve scroll-pt-12 under 44 px sticky headers; ConversationHistory log reserves scroll-pt-20 under the status island plus timer; A11Y-01 measures focused-control centers against these.
 10. Overlay inventory synced (ProgressReportViewer, RightPanel mode dialog, session-replaced alertdialog; Escape/backdrop/z-layer corrections) and dedicated desktop HelpPopover keyboard reading-order/focus/portal test added.
Files changed:
  - docs/CONSTITUTION.md
  - src/index.css (global reduced-motion block; generated token block LF)
  - src/components/AccountSettingsPage.tsx, AppLoadingOverlay.tsx, ApplicationSettingsModal.tsx, AuthPage.tsx, ConversationHistory.tsx, FocusAreaCombobox.tsx, Footer.tsx, Header.tsx, HelpSupportModal.tsx, InviteFriendsModal.tsx, LanguageSelector.tsx, LeftPanel.tsx, MicConsentModal.tsx, MobileMenuOverlay.tsx, NotificationsPanel.tsx, PrivacyModal.tsx, RightPanel.tsx, SubscriptionModal.tsx, TermsModal.tsx
  - src/components/__tests__/AppLoadingOverlay.test.tsx (new), ApplicationSettingsModal.test.tsx, AuthPage.test.tsx, ConversationHistory.test.tsx, FocusAreaCombobox.test.tsx, Footer.test.tsx, Header.test.tsx, LanguageSelector.test.tsx (new), PanelHeaders.test.tsx
  - src/components/help/__tests__/HelpPopoverDesktop.test.tsx (new)
  - tests/governance/ui-accessibility-contract.test.ts (extended red/green assertions)
  - tests/ui-agent/specs/features/a11y/a11y.spec.ts (A11Y-01 focus-obscured measurement)
  - docs/ui-spec/05-accessibility-contract.md, specs/overlays.md, specs/forms-settings.md, specs/shell.md, specs/panel-primitives.md, 03-layout-and-responsive.md, generated 04-component-catalogue.md / 06-traceability-index.md
  - docs/ui-spec/PROGRESS.md and this receipt
Tests added/updated:
  - FocusAreaCombobox: 3 Backspace chip-removal tests + 44 px chip assertion.
  - LanguageSelector.test.tsx: 6 menu keyboard/roving/Escape/outside-click tests.
  - ApplicationSettingsModal.test.tsx: 4 new tests (11 total) for all four radiogroups, wrap, Home/End, roving tabindex and Arabic RTL swap.
  - Footer.test.tsx: 8 tests (marquee enabled normally, suppressed under reduced motion, transition none); AppLoadingOverlay.test.tsx: 2 tests (null idle; status/busy semantics).
  - Header.test.tsx: 44 px target assertion over 8 header/avatar buttons; FocusAreaCombobox chip 44 px; governance source checks for header/close/chip classes.
  - AuthPage.test.tsx: mode-appropriate autocomplete assertion + governance source assertion.
  - PanelHeaders.test.tsx / ConversationHistory.test.tsx: scroll-pt-12 / scroll-pt-20 assertions; A11Y-01 E2E obscured-by visible sticky header / painted status-island-or-timer assertion.
  - HelpPopoverDesktop.test.tsx: 3 tests (focus stays trigger, aria-expanded/haspopup/aria-controls, portal body, no aria-modal; heading/Close/content reading order and untrapped Tab; Escape/close return focus, outside click leaves focus).
  - tests/governance/ui-accessibility-contract.test.ts extended for all gated evidence and overlay-inventory/desktop-help sync.
Red evidence (test failed before):
  - 4455c88: the 3 new FocusAreaCombobox Backspace tests failed before the handler was added.
  - 31cded7: new LanguageSelector tests failed 6/6 against prior baseline.
  - fc00101: 4 new ApplicationSettingsModal tests failed against prior baseline.
  - cb8cb30: with source changes stashed, 3 failed / 11 passed (Footer reduced-motion test, AppLoadingOverlay status test, governance CSS assertion).
  - 2f73d06: 3 failed / 18 passed (Header 44 px target, FocusAreaCombobox chip, governance source check).
  - 12b7b14: 2 failed / 5 passed (AuthPage autocomplete and governance assertion).
  - 97d602b: 3 failed / 44 passed (unit + governance scroll-padding evidence). First A11Y-01 run also false-positived on a full-width transparent wrapper; indicator refined to painted island/timer elements, then passed.
  - 4e97b4a: new governance overlay-sync test failed before docs sync; desktop HelpPopover test initially failed from a test bug (empty textContent for the icon-only Close button), fixed to read aria-label/textContent; no product defect found.
  - 16e587e and 8b4582c are docs-only corrections with no red product test.
Green evidence (commands + result):
  - Per-unit focused runs recorded in commit messages: FocusAreaCombobox 3 tests; LanguageSelector 6 tests; ApplicationSettingsModal 11 tests; Footer/AppLoadingOverlay 10 focused tests; Header/target tests 21 focused tests; AuthPage 7 focused tests; focus-not-obscured 47 focused tests (3 files) + governance 8 files; item 10 29 focused tests (5 files) + governance 8 files / 43 tests.
  - Item 9 Playwright A11Y-01 on ui-desktop against local dev (with .env.e2e sourced, E2E_BASE_URL=http://localhost:3000, --workers=1 --reporter=line --output=test-results/gated-a11y01) -> 1 passed (38.2s).
  - Item 10 Playwright CRD-33 and CRD-34 on ui-desktop against local dev (card-layout.spec.ts, --workers=1 --reporter=line --output=test-results/gated-crd33-34) -> 2 passed (31.0s).
  - Final npm run verify -> exit 0: governance (design tokens/catalogue/traceability current, feature registry warnings pre-existing, skipped-test and agent-doc checks OK; 8 governance files / 43 tests), db:verify, docs:db:check (up to date), lint, typecheck:test, test:coverage (213 test files passed, 1 skipped; 1,988 tests passed, 3 skipped -- pre-existing), test:perf (1 passed), production build OK.
Coverage delta: No thresholds changed. Final npm run verify overall 78.92% statements, 76.28% branches, 75.71% functions, 78.92% lines (prior recorded overall after direction contract: 78.66 / 75.99 / 75.36 / 78.66). New tests cover the changed branches in FocusAreaCombobox, LanguageSelector, ApplicationSettingsModal, Footer, AppLoadingOverlay, HelpPopover desktop path and scroll-padding assertions.
Risk / rollback: Visible changes are limited to keyboard behavior, ARIA/status semantics, 44 px target sizing, reduced-motion suppression, focus scroll padding and overlay docs/tests. Rollback is the per-unit commit on dev; commits are independent.
Docs updated: docs/CONSTITUTION.md; docs/ui-spec/05-accessibility-contract.md; docs/ui-spec/specs/overlays.md, forms-settings.md, shell.md, panel-primitives.md; docs/ui-spec/03-layout-and-responsive.md; generated 04-component-catalogue.md and 06-traceability-index.md; docs/ui-spec/PROGRESS.md.
```

## Gated commit map

| # | Commit | Scope | Focused evidence |
|---|---|---|---|
| 1 | `16e587e` | Overlays Escape claim sync (docs) | Governance source checks for `HelpSupportModal`, `PrivacyModal`, `TermsModal`, `SubscriptionModal`, `InviteFriendsModal`, `NotificationsPanel`, `MicConsentModal` Escape handlers |
| 2 | `4455c88` | `FocusAreaCombobox` Backspace removes last chip when query empty | 3 new unit tests |
| 3 | `8b4582c` | Root constitution names WCAG 2.2 AA and 44 px preferred / 24 px floor | Docs/governance contract |
| 4 | `31cded7` | `LanguageSelector` menu keyboard navigation and roving focus | 6 new unit tests |
| 5 | `fc00101` | Settings radiogroups reuse `handleRadioGroupKeys` + roving tabindex | 4 new unit tests (11 total) |
| 6 | `cb8cb30` | Global reduced-motion policy, Footer marquee suppression, `AppLoadingOverlay` status semantics | 10 focused component tests + governance CSS/Footer/overlay assertions |
| 7 | `2f73d06` | 44 px header/avatar/modal-close/chip targets | 21 focused tests incl. Header 8 buttons + governance source checks |
| 8 | `12b7b14` | AuthPage mode-appropriate `autoComplete` | AuthPage unit + governance source assertion |
| 9 | `97d602b` | Focus-not-obscured scroll padding + A11Y-01 measurement | Unit/governance 47 focused tests; A11Y-01 passed (38.2s) |
| 10 | `4e97b4a` | Overlay inventory sync (`ProgressReportViewer`, RightPanel mode dialog, session-replaced) + desktop `HelpPopover` reading-order test | 29 focused tests (5 files); CRD-33/CRD-34 passed (31.0s) |

## UI addendum (plan §10.2)

- **Spec IDs / versions:** `UI-A11Y-01`, `UI-OVERLAY-01`, `UI-PANEL-01`, `UI-DIR-01` remain **Draft** pending owner review; no status or owner changed. `docs/CONSTITUTION.md` §1.5 now names WCAG 2.2 AA and touch-target sizes. No registry/schema/API/auth/RLS changes.
- **Component contracts followed:** accessibility contract keyboard tables, dialog taxonomy and reduced-motion policy; overlays inventory and Escape/backdrop rules; panel primitives; forms/settings contract. `docs/GLOSSARY.md` content rules remain reported findings only.
- **Viewports/themes/locales run:** unit tests run `en-US` (Arabic RTL exercised in `ApplicationSettingsModal` tests and existing `RtlOverlays` tests). Playwright `A11Y-01` on desktop against local dev; `CRD-33` at 1280×800 and `CRD-34` at 390×844 in the `ui-desktop` project. Light theme only; no dark-theme Playwright run.
- **Before/after screenshots:** none; no existing screenshot/baseline was modified and `playwright-report/` was untouched.
- **Baseline review outcome:** no visual baseline changes.
- **Automated / manual a11y results:** automated unit, governance, `A11Y-01` and `CRD-33`/`CRD-34` runs passed as listed. **Manual accessibility passes were not run:** human keyboard-only journey, NVDA/VoiceOver, 200% zoom, forced-colors, reduced-motion human pass and touch-target spot check remain open per the contract checklist.
- **Ratchet deltas:** none weakened; governance assertions were extended. Existing 3 skipped tests preserved.
- **Open items:** manual checklist not run; Draft contracts and journey specs await owner review; gated copy fixes (error-shape rewrite, verb-led labels, length-budget shortening from `docs/GLOSSARY.md`) remain findings only; Footer marquee pause control (plan N-12) and 10 px disclaimer review remain open; remaining compact controls outside N-05 (desktop HelpPopover close, notification row actions, audio refresh, combobox search input/listbox options, legacy ChatInput send) stay in the manual spot check; stacked-overlay Escape closing only the topmost layer remains unverified; dedicated direction E2E scenarios still missing for listed surfaces.
- **Gated items not implemented:** footer pause control, copy changes, focus-token unification, new primitives/recipes, direction wiring, and any further visible UI change require a §19.2 impact note.
