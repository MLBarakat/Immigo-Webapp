---
id: UI-OVERLAY-01
title: Overlays
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: da7cae9
features: [F-01, F-08, F-10, F-11, F-16]
adrs: [0009]
sources:
  - src/hooks/useFocusTrap.ts
  - src/components/NotificationsPanel.tsx
  - src/components/MobileMenuOverlay.tsx
  - src/components/RightPanel.tsx
  - src/components/*Modal.tsx
  - src/components/onboarding/OnboardingShell.tsx
  - src/components/reports/ProgressReportViewer.tsx
  - src/components/AppLoadingOverlay.tsx
  - src/App.tsx
scenarios: [HDR-01, HDR-02, HDR-03, HDR-04, LFT-05, MOD-04, MOD-05, MOD-06, MOD-07, MOD-08, ONB-01, A11Y-01, CRD-42]
snapshots: []
supersedes: null
open_questions:
  - "Modal scrims vary (bg-black/60, bg-black/50, bg-deep-navy/45, bg-black/40 in help); confirm one scrim value or keep per-overlay values."
  - "Most overlays use `dir={isArabic ? 'rtl' : 'ltr'}` inline; align with the Phase 4 direction contract."
  - "Body scroll locking exists for HelpPopover mobile sheet but not for all modals; confirm whether every modal locks scroll."
---

# Overlays

**Purpose:** record how every modal, drawer and full-screen overlay behaves today: scrim, stacking, focus trap, close rules and scroll ownership.

**Owner / features:** F-01, F-08, F-10, F-11, F-16 (shell/header/legal/settings doors). This contract describes the current state; consolidation is a later C3 proposal.

## Inventory

| Overlay | Type | Size | Focus trap | Close rules |
|---|---|---|---|---|
| `WelcomeModal` (via `OnboardingShell`) | modal | full-screen onboarding shell | `useFocusTrap(true, dialogRef)` | Escape goes back/skips on allowed steps; blocked while saving |
| `ApplicationSettingsModal` | modal | desktop `max-w-2xl` / mobile full height | `useFocusTrap(isOpen)` | Escape, X (no backdrop close) |
| `AccountSettingsPage` | modal or full page (`max-w-4xl`) | `max-h-[90vh]` modal | `useFocusTrap(true)` | Escape and close X → `onNavigateBack` |
| `HelpSupportModal` | modal | mobile full screen, desktop `max-w-3xl` | `useFocusTrap(isOpen)` | Backdrop click, X, Escape |
| `InviteFriendsModal` | modal | mobile full screen, desktop `max-w-lg` | `useFocusTrap(isOpen)` | Backdrop click, X, Escape |
| `SubscriptionModal` | modal | `max-w-md` | `useFocusTrap(isOpen)` | Backdrop click, X, Escape |
| `PrivacyModal`, `TermsModal` | modal | `max-w-2xl`, `max-h-[80vh]` | `useFocusTrap(true)` | Escape, close X (no backdrop close) |
| `MicConsentModal` | modal | `max-w-md` | `useFocusTrap(true, overlayRef)` | Escape, X, Cancel (accept is explicit; no backdrop close) |
| `NotificationsPanel` | drawer (trailing side) | `w-full max-w-sm`, full height | `useFocusTrap(isOpen)` | Backdrop click, close X, Escape |
| `MobileMenuOverlay` | drawer (leading side, `lg:hidden`) | `w-4/5 max-w-sm`, full height | `useFocusTrap(true)` | Backdrop click, X, Escape |
| `ActivityExitDialog` | modal | `max-w-[420px]` | `useFocusTrap(true)` | Backdrop, Escape, Cancel; blocked while busy (see `composer-activity.md`) |
| `ProgressReportViewer` | modal | desktop `max-w-3xl` / mobile full-screen | `useFocusTrap(true)` | Escape, close button, backdrop click; first focus stop is Print / Save as PDF |
| `RightPanel` mode dialog | modal | `max-w-md` | `useFocusTrap(Boolean(modeDecision))` | Escape, backdrop click, Cancel; ignored while applying |
| `App` session-replaced | alertdialog | `max-w-md`, `z-critical` | `useFocusTrap(Boolean(sessionReplacementPending))` | No close or Escape by design; single acknowledge action |
| `HelpPopover` (mobile) | bottom sheet | `max-h-[70vh]` | `useFocusTrap(open && !isDesktop)` | Escape, close, scrim (see `panel-primitives.md`) |
| `AppLoadingOverlay` | blocking full-screen layer | `fixed inset-0` | none | no close; shown while loading |

All overlays except `AppLoadingOverlay` (`z-modal` normally), the mobile `HelpPopover` (`z-popover`) and the session-replaced `alertdialog` (`z-critical`) use the modal z-layer (`z-modal`; drawers and dialogs sit on a fixed inset-0 scrim). The `RightPanel` clear confirmation is an inline `role="group"` inside the Controls section, not an overlay.

## Shared anatomy and semantics

- Modal dialog container: `role="dialog"`, `aria-modal="true"`, `aria-labelledby="<id>-title"`, `tabIndex={-1}`, `outline-none`.
- Scrim: `fixed inset-0`, dark translucent layer. Clicking the scrim layer closes only when the overlay implements it.
- Draggable header: `ApplicationSettingsModal` header drags the modal on desktop (`touch-none select-none`); not present in other modals.
- Drawers: `NotificationsPanel` sits on the trailing edge; `MobileMenuOverlay` sits on the leading edge with explicit RTL/LTR positioning. Both are full-height flex columns with a scrolling middle region.

## Focus and stacking

- `useFocusTrap` keeps a stack of open traps; only the topmost handles Tab and reclaims stray focus. On activation it focuses the first focusable element (or the container) and restores the previously focused element (or the last pressed control) on deactivation.
- Multiple modals can stack; the newest is on top. Help popovers close when a modal opens (`helpPopoverRegistry`).
- On close, focus returns to the trigger (trap restore).

## Geometry

- Modals are centered (`items-center justify-center p-4`) except `ApplicationSettingsModal` (top-aligned on non-desktop, full-height) and `HelpSupportModal` / `InviteFriendsModal` (full screen on phones, centered from `sm`).
- Max widths in use: 420 px, 28 rem (`max-w-md`), 32 rem (`max-w-lg`), 42 rem (`max-w-2xl`), 48 rem (`max-w-3xl`), 56 rem (`max-w-4xl`).
- Scroll owner: long modal bodies (`main` in settings, legal and help modals) scroll inside the dialog; `ProgressReportViewer` scrolls its report body below its mobile sticky header, which is a sibling of the scroll container and does not overlap it; drawers scroll their nav/list region. The page behind is not locked consistently (open question).

## States

| State | Behaviour |
|---|---|
| Closed | Component returns `null` or is not rendered. |
| Open | Scrim + dialog; focus trapped; initial focus set. |
| Busy | Some dialogs disable actions and block close (exit dialog); settings show `saving` status. |
| Error | Inline `role="alert"` inside the dialog (settings, auth, consent, invite copy). |
| Loading | `AppLoadingOverlay` blocks the app with title, 5-bar waveform and hint. |

## Interaction and keyboard

- Escape closes every overlay that registers a key handler: exit dialog, mobile menu, application settings, welcome (back/skip only on allowed steps and blocked while saving), account settings, help popover (desktop non-modal and mobile sheet, both returning focus to the trigger), privacy, terms, subscription, invite, notifications, mic consent, `ProgressReportViewer`, the `RightPanel` mode dialog and the inline `RightPanel` clear-confirmation group. `AppLoadingOverlay` is a blocking layer with no close; the session-replaced `alertdialog` intentionally has no close or Escape path because the session must be acknowledged. Handlers are registered independently per overlay; Escape closing only the topmost layer of stacked overlays is not verified (open question).
- Backdrop click closes where implemented; clicking inside the dialog does not close (stopPropagation or target check). `ApplicationSettingsModal`, `PrivacyModal`, `TermsModal` and `MicConsentModal` do not close on backdrop click.

## Responsive

- Phone: several modals become full-screen (`HelpSupportModal`, `InviteFriendsModal`, `ApplicationSettingsModal`); drawers take `w-4/5` or `w-full max-w-sm`; `help` becomes a bottom sheet under 768 px.

## Light / dark

Modals use `bg-star-white dark:bg-gray-800` (some lack dark pairs in older components — flagged for Phase 1/4). Scrims stay dark in both themes.

## Direction

Several components set `dir` inline based on `i18n.language === 'ar-SA'`; `HelpPopover` uses `useDirection()`. Unify with Phase 4 §8.3.

## Accessibility

- Focus trap, initial focus, focus restore, `aria-modal`, labelled title, Escape where implemented.
- Close buttons carry `aria-label`; icon-only controls have labels.
- Touch targets: modal/drawer close X buttons use `min-h-11 min-w-11` (44 px, raised 2026-12-27); the D4 44×44 rule also applies to card frames.
- `AppLoadingOverlay` exposes `role="status"`, `aria-live="polite"` and `aria-busy="true"`; the global reduced-motion rule stops its wave animation.
- Desktop `HelpPopover` keeps focus on its trigger and portals the labelled dialog at the end of body; `src/components/help/__tests__/HelpPopoverDesktop.test.tsx` verifies `aria-controls`, heading/close/content reading order and untrapped Tab. Mobile sheet focus trap, Escape and body scroll lock are unit-tested separately.
- `ProgressReportViewer`'s mobile sticky header is a sibling of its scroll container, so focused report controls scroll clear of it (see `05-accessibility-contract.md` 2.4.11).

## Copy keys

Per-component namespaces (`common`, `conversation`, `settings`): `close`, `menu.*`, `notifications.*`, `help.*`, `invite.*`, `subscription.*`, `footer.*`, `mic consent`, `account.*`, `onboarding.*`. No hardcoded learner-facing strings.

## Scenarios and snapshots

HDR-01…HDR-04, LFT-05, MOD-04…MOD-08, ONB-01, A11Y-01, CRD-42. Visual baselines: none for overlays in `ui-acceptance.json` yet (VIS-01 covers key screens). Desktop `HelpPopover` keyboard reading order is covered by the dedicated unit test `HelpPopoverDesktop.test.tsx`; `CRD-33`/`CRD-34` cover the E2E open/Escape path.

## Prohibited patterns

- A new modal without `role="dialog"`, `aria-modal`, a labelled title and a focus trap.
- Stacking a second trap that fights the topmost one.
- Closing on backdrop click while a save is in flight.
- Adding a new scrim colour, radius or max-width without a C3 decision.
- Removing Escape/focus return from an existing overlay without a spec change.
