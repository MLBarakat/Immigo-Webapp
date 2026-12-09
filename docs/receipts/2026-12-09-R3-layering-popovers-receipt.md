# R3 change receipt — layering, help popovers, structured help, card layering, compact layout bucket

Date: 2026-12-09
Code commit: `34f30ee` (local `dev`). Stacked on `b0a1635` (R2 receipt). R0, R1 and R2 are merged on `origin/dev`.
Feature ID: F-19 workspace card system, PR-1 layering and popovers (remediation R3).
Plan: `docs/plans/ImmiGO_Iteration_38_Remediation_Plan.md` §2 R3; design §3.2, §3.3.

## Owner decisions applied
- 1024×600 first visit: option 1. Learning Modes starts collapsed in the new `compact` bucket (560–639 px). Every top-level header now fits in the viewport at that size.
- Approved: `docs/features.json`, ADR 0009 and this receipt.
- ar-SA help copy is still pending native review (not blocking this receipt).

## Behavior change
- **Z-index scale** (`tailwind.config.js`): panelHeader 10, island 30, card 40, popover 55, modal 60, toast 70, critical 80 (new). Overlays use `z-modal`; the session-replaced overlay uses `z-critical`; the language dropdown uses `z-popover`; sticky panel headers use `z-panelHeader`; the progress-report viewer header uses `z-panelHeader`.
- **HelpPopover**: placement is a pure function (flip and shift in the visible viewport, visualViewport aware), computed in a layout effect (no first-paint jump). Escape and the close button return focus to the trigger; an outside click closes without moving focus. The trigger has a 44 px hit area. The mobile sheet locks body scroll. Labels are localized. The body is a `div`, not a `p`. A literal `0` is never rendered for an empty options list. Popovers close when a modal opens (MutationObserver), when a panel or section collapses (App and PanelDisclosure), and on Escape or outside click.
- **Structured help content** (`workspace.help.content.*`, four locales): Performance and Exports, USCIS Knowledge Bank, Recommended next step, and the migrated Learning Modes, Learning profile and Learning Goals popovers.
- **Card layering**: the banner slot is `relative z-card`; `max-sm:pt-16` is removed; dismiss uses `end-3`; the card body is the scroll owner (`min-h-0 flex-1 overflow-y-auto overscroll-contain`); the action row is sticky at the bottom.
- **Compact bucket**: `computeDefaultLayout` closes `right.learningModes` only in the compact bucket. Desktop short (640–779 px) is unchanged.

## Files
Source: `src/components/help/{HelpPopover.tsx,helpPositioning.ts,helpPopoverRegistry.ts,useHelpContent.ts}`, `src/components/panels/PanelDisclosure.tsx`, `src/components/{App.tsx,LeftPanel.tsx,RightPanel.tsx,CenterPanel.tsx}`, `src/components/cards/{CardFrame.tsx,CardActions.tsx}`, `src/utils/layout.ts`, `tailwind.config.js`, raw z-index sites (AccountSettings, ApplicationSettings, AppLoadingOverlay, HelpSupport, InviteFriends, LanguageSelector, MicConsent, MobileMenu, Notifications, Privacy, Subscription, Terms, OnboardingShell, ProgressReportViewer), four locale `conversation.json` files (insertions only).
Tests (new): `src/__tests__/zIndexScale.test.ts`, `src/components/help/__tests__/{helpPositioning.test.ts,HelpPopoverBehavior.test.tsx,helpPopoverModalObserver.test.ts,HelpPopoverMobile.test.tsx,helpContentParity.test.ts}`, `src/components/cards/__tests__/CardLayering.test.tsx`, `tests/e2e/workspace-layout.spec.ts`.
Tests (changed, with reason):
- `help/__tests__/HelpPopover.test.tsx`: `aria-controls` asserted null while closed and equal to the dialog id while open (plan R3.3: one target, only while open).
- `cards/__tests__/CardFrame.test.tsx`: asserts `max-sm:pt-16` is absent (removed hack).
- `__tests__/CenterPanel.test.tsx`: adds banner-slot `z-card` and `relative` assertions.
- `utils/__tests__/layout.test.ts`: compact bucket boundaries (639 compact, 640 short, 560 compact, 559 veryShort) and compact default (Learning Modes closed); `'compact'` added to the bucket loop.

## Gate results (clean clone of `34f30ee`, `.env` placeholders, local Supabase on 55321/55322, `.env.e2e` from the local stack)

| Command | Exit | Result |
|---|---|---|
| `npm ci` | 0 | |
| `npm run lint` | 0 | |
| `npm run typecheck:test` | 0 | |
| `npm run build` | 0 | |
| `npm run verify:governance` | 0 | |
| `npm run docs:db:check` | 0 | |
| `npm run db:verify` | 0 | |
| `npx vitest run --no-file-parallelism` (full) | 0 | 151 files passed, 1 skipped; 1297 tests passed, 2 skipped |
| `npm run test:perf` | 0 | |
| `npx vitest run tests/integration` | 0 | 5 files passed, 1 skipped; 25 tests passed, 2 skipped |
| `npx playwright test tests/e2e/workspace-layout.spec.ts --project=chromium` | 0 | 10 passed |

Deviation in method: the full vitest run uses `--no-file-parallelism`. Two earlier parallel runs on this machine failed with a Windows worker-kill `EPERM` and with two load-dependent migration timeouts. Both were investigated and the sequential run is clean. The default `npx vitest run` is not claimed as green here.

Browser coverage (`workspace-layout.spec.ts`, Chromium, local stack):
- E-1.1 first visit at 1280×800, 1280×700 and 1024×600: top-level headers inside the viewport; Learning Modes open at 640 px and taller, collapsed below (compact); Question bank open only at 780 px and taller.
- E-1.2 collapse survives reload at the same three desktop sizes.
- E-1.3 (partial) help popover near the panel stays inside the viewport at the same three sizes.
- Mobile 390×844: Library tab shows Performance & Exports open.

Screenshots: stored under `scratchpad` in the verification run, not committed.

## Not verified (not run in this receipt)
- E-1.3 modal leg (popover closes when a modal opens): covered by a unit test of the MutationObserver only.
- E-1.4 (daily-brief layering, the island and Focus not clickable through the card, composer visible): not run.
- ar-SA browser run and dark-mode screenshots: not run. The ar-SA help copy is pending native review.
- E-1.2 second browser context (realtime sync to a second device): not run.
- Keyboard Enter and Space in a real browser for the panel toggles: covered only by native-button checks in unit tests.

## Risk / rollback
Layering and popovers are presentation-only. The compact bucket changes defaults only for 560–639 px heights; saved layouts win over defaults. Rollback: `git revert 34f30ee`. The compact bucket can be removed without a migration.

## Docs updated
`docs/features.json` (F-19 invariants and test mappings for verified R3 claims), `docs/adr/0009-workspace-panel-foundation.md` (R3 verification section), this receipt.
