---
id: UI-A11Y-01
title: Accessibility contract
status: Draft
owner: Product owner
reviewed: 2026-12-26
commit: 06fff2f
features: [F-01, F-06, F-08, F-10, F-11, F-12, F-17, F-19]
adrs: [0007, 0009]
sources:
  - docs/ui-spec/00-ui-constitution.md
  - docs/CONSTITUTION.md
  - docs/ui-spec/specs/overlays.md
  - src/styles/tokens.json
  - src/index.css
  - src/hooks/useFocusTrap.ts
  - src/hooks/useDraggableOverlay.ts
  - src/hooks/__tests__/useFocusTrap.test.tsx
  - src/components/LanguageSelector.tsx
  - src/components/Header.tsx
  - src/components/Footer.tsx
  - src/components/panels/PanelDisclosure.tsx
  - src/components/help/HelpPopover.tsx
  - src/components/FocusAreaCombobox.tsx
  - src/components/charts/SegmentBar.tsx
  - src/components/cards/CardStage.tsx
  - src/components/cards/CardFrame.tsx
  - src/components/cards/CardActionGrid.tsx
  - src/components/CenterPanel.tsx
  - src/components/activity/ActivityExitDialog.tsx
  - src/components/activity/ActivityExitButton.tsx
  - src/components/onboarding/radioGroupKeys.ts
  - src/components/onboarding/LearningModeStep.tsx
  - src/components/onboarding/ProfileQuestion.tsx
  - src/components/WelcomeModal.tsx
  - src/components/ApplicationSettingsModal.tsx
  - src/components/AccountSettingsPage.tsx
  - src/components/AuthPage.tsx
  - src/components/PasswordStrengthChecker.tsx
  - src/components/NotificationsPanel.tsx
  - src/components/MobileMenuOverlay.tsx
  - src/components/reports/ProgressReportViewer.tsx
  - src/components/AppLoadingOverlay.tsx
  - src/App.tsx
  - tests/ui-agent/specs/features/a11y/a11y.spec.ts
  - tests/governance/ui-accessibility-contract.test.ts
scenarios: [A11Y-01, A11Y-02, A11Y-03, A11Y-04, HDR-09, LFT-07, RGT-07, MOD-01, MOD-04, MOD-07, MOD-08, CTR-11, CRD-13, CRD-26, CRD-27, CRD-28, CRD-33, CRD-34, CRD-36, CRD-37, CRD-38, CRD-39, CRD-40, CRD-41, CRD-42, CRD-43, CRD-44, CRD-45, MOB-03, HDR-04, ONB-02, ONB-04]
snapshots: []
supersedes: null
open_questions:
  - "docs/CONSTITUTION.md §1.5 lists accessibility behaviors but does not name WCAG 2.2 AA; docs/ui-spec/00-ui-constitution.md does (owner Q9). Editing the root constitution is governance-sensitive; confirm whether to add the standard there."
  - "docs/ui-spec/specs/overlays.md says Privacy, Terms, Subscription, Invite, Notifications and MicConsent do not handle Escape, but every one of those components has an Escape handler. Decide whether to correct the stale overlay contract text (docs-only wording fix, still owner review)."
  - "docs/ui-spec/specs/forms-settings.md says Backspace in an empty FocusAreaCombobox search may remove the last chip; the component only handles ArrowUp, ArrowDown, Enter and Escape. Decide whether to add Backspace chip removal or correct the doc (behavior change is gated)."
  - "LanguageSelector exposes role=menu/menuitem but has no ArrowUp/Down, Home/End, Escape, roving tabindex or focus move into the menu. Decide the menu keyboard contract (gated)."
  - "ApplicationSettingsModal radiogroups (theme, font size, mic mode, barge-in) render role=radio buttons without arrow-key navigation or roving tabindex. Decide whether to reuse radioGroupKeys.ts (gated)."
  - "Focus-visible indicators are per-component utility classes, not one shared token or primitive; A11Y-01 samples the main journey only. Confirm focus appearance and whether a shared focus token is a C3 change."
  - "Focus Not Obscured by sticky panel headers, the floating status island, or sticky modal headers is not measured today; add a checklist/automation item and decide any scroll-padding/scroll-margin fix (gated)."
  - "Touch targets: header icon buttons (~40 px), the 36 px account avatar and p-2 modal close X buttons are below the 44 px preference but above the 24 px floor; compact FocusAreaCombobox chips are min-h-8 (~32 px). Decide whether to raise them (visible change, gated)."
  - "Reduced motion currently covers only .animate-pulse globally. animate-spin, animate-scale-in, the voice-status SVG animations, AppLoadingOverlay's inline wave and the Footer marquee have partial or no prefers-reduced-motion handling. Extending the global policy is a visible change, gated."
  - "AuthPage sign-up full name has no autoComplete=\"name\" and the email field uses autoComplete=\"username\" in both modes. Adding autocomplete hints changes DOM attributes (accessibility tree), gated."
  - "ProgressReportViewer has role=dialog/aria-modal on the backdrop wrapper and useFocusTrap/Escape, but is not listed in overlays.md. Decide whether the overlay inventory should include it (docs sync)."
  - "Escape handlers are registered independently by each overlay; useFocusTrap only arbitrates Tab/focus for the topmost trap. Stacked-overlay Escape closing only the topmost layer is not verified."
  - "Desktop HelpPopover leaves focus on its trigger and portals content at the end of body; keyboard reading order/announcement of the popover content has no dedicated test."
  - "AppLoadingOverlay (unused component, no importer) has no role=status/aria-busy and its inline wave animation has no reduced-motion guard; confirm retirement or fix. The active App loading branch uses role=alert aria-busy=true with animate-spin."
  - "The manual accessibility checklist (keyboard-only, NVDA, VoiceOver, 200% zoom, forced-colors) has not been run; it must be run per release and recorded in a receipt."
---

# Accessibility contract

**Purpose:** state the accessibility target and the rules every ImmiGO surface must meet, record what the code does today, and keep automated checks and the manual release checklist honest (plan §8.2, Q9).

**Owner / features:** F-10 Accessibility and responsive layout leads, with F-01 auth, F-06 reports, F-08 settings, F-11 account, F-12 notifications, F-17 onboarding and F-19 cards; ADRs 0007, 0009.

**Target:** **WCAG 2.2 AA** (Web Content Accessibility Guidelines 2.2, Level AA), owner-approved Q9. Touch targets: **44 px preferred**, **24 px floor**. `docs/ui-spec/00-ui-constitution.md` states this target; the root `docs/CONSTITUTION.md` §1.5 lists accessibility behaviors without naming the standard (open question; root governance edit needs approval).

This contract is **Draft** and describes the code at commit `06fff2f`. Where code and another doc disagree, the disagreement is listed under open questions; agents do not choose. Any visible fix is gated by plan §19.2.

## Conformance target

| Rule | Requirement | How it is checked / owned |
|---|---|---|
| Standard | WCAG 2.2 AA for every learner-facing surface in all four locales and both themes. | Axe scan `A11Y-03` (wcag2a, wcag2aa) plus the manual checklist below. |
| Automated floor | Axe finds **zero serious or critical** violations on the main screens; keyboard, name and reduced-motion checks stay green. | `A11Y-01`–`A11Y-04` in `tests/ui-agent/specs/features/a11y/a11y.spec.ts`. |
| Touch target | 44 px preferred; 24 px minimum floor (WCAG 2.2 Target Size 2.5.8). | Geometry tests for card/dialog grids (`CRD-13`, `CRD-36`–`CRD-45`); manual measurement for the rest until a primitive exists. |
| Semantic HTML and names | Native controls and landmarks first; every icon-only control has an accessible name; heading levels stay ordered. | `A11Y-02` aria snapshot and button-name scan; axe. |
| Keyboard and focus | Every action is keyboard reachable with visible focus and a predictable return path. | `A11Y-01` main journey; focus-trap and popover unit tests; per-component keyboard tables below. |
| Motion | `prefers-reduced-motion: reduce` removes non-essential motion while state remains visible by text, colour or ARIA. | `A11Y-04` during practice; policy and current gaps below. |
| Locale and direction | Accessibility must survive `dir=rtl` surfaces and the four locales; labels wrap, never clip. | Direction and locale scenarios listed in `02-direction-contract.md` and the test map below. |
| Release evidence | Manual checklist run per release and recorded in a receipt with assistive-tech versions, browser, OS and locale. | `docs/receipts/` (not yet run; see open questions). |

## WCAG 2.2 AA items

The 2.2 criteria that are easy to miss in component work, with today's state. "Above floor / below preference" is not a WCAG failure at 24 px, but raising targets is still a design decision.

| Criterion | Requirement | Today in code | Status / gap |
|---|---|---|---|
| **Target Size (Minimum) 2.5.8** | Pointer target at least 24 × 24 CSS px, or sufficient spacing. Product goal is the 44 px preferred size. | Card actions, card dismiss, Details toggle, exit button, paused notice, mic and mobile menu rows use `min-h-11`/`h-11 w-11` (44 px). Header icon buttons use `p-2` with 24 px icons (~40 px); account avatar is `w-9 h-9` (36 px); many modal close buttons are `p-2` (~40 px); FocusAreaCombobox chips are `min-h-8` (~32 px). | Above the 24 px floor, below the 44 px preference. No automated min-24 scan exists outside card/dialog geometry. Raising them is a visible change, gated (plan N-05). |
| **Focus Not Obscured (Minimum) 2.4.11** | When a component receives keyboard focus it is not entirely hidden by author-created content. | `A11Y-01` checks a visible indicator on 70 Tab stops in the main desktop journey. Sticky panel headers (`sticky top-0 z-panelHeader`, opaque), the floating status island (`absolute top-0 z-island`) and sticky modal headers are not measured for obscuring a focused control. | Not verified. Manual checklist item; any `scroll-padding` / `scroll-margin` or layout fix is gated. |
| **Dragging Movements 2.5.7** | Any drag operation has a single-pointer alternative unless dragging is essential. | `useDraggableOverlay` adds optional pointer dragging to the header of `ApplicationSettingsModal`, `AccountSettingsPage` and `MicConsentModal`. It ignores pointer-downs on buttons, links, inputs, selects and textareas; no feature requires dragging and no content is drag-only. | No dragging alternative needed today. Keep the rule: never make an action drag-only. |
| **Consistent Help 3.2.6** | Help mechanisms that repeat on multiple pages appear in the same relative order. | Help & Support is in the desktop header nav on every workspace screen and as the Help & Support row in `MobileMenuOverlay` on mobile. Contextual `HelpPopover` triggers sit in individual panel headers beside the heading they explain. | Consistent today. Do not reorder or move Help & Support without a C2 proposal; contextual help is separate from the global help entry. |
| **Accessible Authentication (Minimum) 3.3.8** | No cognitive function test (remembering, transcribing, puzzle) is required to sign in; password managers and paste must work. | `AuthPage` has no CAPTCHA, paste block or cognitive test. Email uses `autoComplete="username"`, password uses `autoComplete="current-password"` (sign-in) or `autoComplete="new-password"` (sign-up). Account settings password fields use `autoComplete="new-password"` and `dir="ltr"`; delete confirmation uses `autoComplete="off"`. Sign-up full name has no `autoComplete="name"`, and the email field uses `autoComplete="username"` in both modes. | Password managers work. Adding `autoComplete="name"` / mode-specific email autocomplete changes DOM attributes; open question, gated. |
| Visible focus 2.4.7 / keyboard 2.1.1 | All controls reachable and operable by keyboard with visible focus. | Native `<button>`, `<input>`, `<textarea>`, `<select>`, `<summary>` and labelled radios are used widely. Custom widgets: `useFocusTrap`, `HelpPopover`, `FocusAreaCombobox`, onboarding radiogroups. Gaps are listed in the keyboard table (LanguageSelector menu keys, settings radiogroup arrows). | Main journey passes `A11Y-01`. Custom-widget gaps are open and gated. |
| Name, role, value 4.1.2 | Controls expose role, state and name. | `A11Y-02` checks header landmarks/names and that every visible button has a name; `role="switch"`, `role="radio"`, `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-checked`, `aria-selected`, `aria-activedescendant` are used in forms/settings. | Automated floor passes on the main screens; new controls must reuse these patterns. |
| Status messages 4.1.3 | Status messages are announced without moving focus. | `role="status"` plus `aria-live="polite"` for the toast and loading messages; `role="alert"` for errors; interview timer is `aria-live="off"` to avoid per-second announcements. `AppLoadingOverlay` (unused) has no status role. | Existing live regions work; see Dialog and overlay taxonomy and open questions. |
| Reflow / contrast / text | 1.4.3, 1.4.10, 1.4.11, 1.4.12 where AA applies. | Token contrast tests cover semantic token pairs; `A11Y-04` checks 200% zoom (640 × 360) and no horizontal overflow; `reflow320` is in the responsive matrix; force-colours mode is manual only. | Automated contrast + zoom floor; forced-colors not run. |

## Focus model

- **`useFocusTrap` is the single modal focus primitive** (`src/hooks/useFocusTrap.ts`). It keeps an `openTraps` stack; only the topmost trap handles Tab and reclaims focus when something outside steals it. Opening saves `document.activeElement` (falling back to the last pressed control when the browser did not focus the clicked button), moves focus to the first focusable element, wraps Tab and Shift+Tab inside the container, and on cleanup removes the trap and restores the saved focus.
- **If a container has no focusable element**, the hook does not call `focus()` on the container itself; it only registers the trap and outside-focus reclaim. Every current modal has at least one focusable control.
- **Escape is per overlay**, not owned by the hook: each overlay registers its own `keydown` handler. Busy states can block Escape (for example `ActivityExitDialog` while confirming and `WelcomeModal` while saving). Stacked-overlay Escape closing only the topmost layer is unverified.
- **Cards** (`CardStage`) do not use `useFocusTrap`: the chat layer is made `inert` and `aria-hidden`, focus moves to the card heading (`[data-card-heading]`) on open, Escape calls `onDismiss` only when the card offers dismissal, and focus returns to the composer when the stage closes. `CardFrame` is `role="dialog" aria-modal="false"`; Tab is not trapped inside the card.
- **Focus restoration on close:** `useFocusTrap` restores the trigger/previous focus; `HelpPopover` returns focus to its trigger on Escape/close and leaves focus in place on outside click; `RightPanel`'s clear-confirm group restores focus to the Clear button on cancel and on Escape.
- **No focus moves for status updates:** toast and live regions announce without stealing focus. Opening a modal while a card is open is arbitrated by the trap stack and `HDR-09` (mobile menu reclaims focus stolen by a card).

## Per-component keyboard tables

The tables record what the code does at the commit above. "Tab / Shift+Tab" covers focus order and wraparound where trapped; "Enter / Space" covers native button activation unless noted; "Escape" is listed even when not implemented. Gaps are open questions, not approved behavior.

### Shell and help

| Component | Tab / Shift+Tab | Enter / Space | Escape | Arrows / Home / End | Notes and gaps |
|---|---|---|---|---|---|
| `Header` controls | Native buttons in DOM order (language, font size, notifications, help, invite, settings, account, sign out); mobile shows notifications + menu. | Activates the focused button. | No handler. | None. | Icon buttons are ~40 px and avatar 36 px (below 44 preference, above 24 floor). |
| `LanguageSelector` | Trigger is a native button; menu items are native buttons reached by Tab once the menu is open (no roving tabindex). | Enter/Space toggles the menu on the trigger and selects the focused item. | No Escape handler; the menu stays open until an item is clicked, an outside pointerdown occurs or focus leaves by Tab. | No ArrowUp/Down, Home/End or focus move into the menu. | `role=menu`/`menuitem` is incomplete for keyboard; open and gated. |
| `FontSizeSelector` | Two native buttons in order; disabled at limits. | Decrease / increase font size. | None. | None. | Labels come from the locale files; disabled state uses `disabled` + `opacity-40`. |
| `Footer` disclaimer and legal links | Disclaimer `<p tabIndex={0}>` is a Tab stop before Terms and Privacy buttons; inside the modal, focus is trapped. | Enter/Space opens Terms or Privacy; disclaimer marquee starts on focus. | Modals close on Escape; the footer itself has no Escape. | None. | Marquee transition is not `prefers-reduced-motion` guarded and has no pause control (plan N-12); open and gated. |
| `PanelDisclosure` | Toggle is a single native button inside the heading; Tab reaches the optional `HelpPopover` trigger next; body controls follow when open. | Enter/Space toggles `aria-expanded` and mounts/unmounts the body. | None. | None. | `aria-controls` points at the body only while open; `LFT-07` covers persistence. |
| `HelpPopover` trigger and popover | Trigger is a 44 px native button (`aria-haspopup="dialog"`, `aria-expanded`). Desktop popover is non-modal and does not trap Tab; mobile sheet traps Tab. | Enter/Space opens the popover/sheet. | Escape closes and returns focus to the trigger (both desktop and mobile). | None. | Desktop leaves focus on the trigger and portals content at the end of body; keyboard reading order of desktop content is unverified. Outside click closes without moving focus. |
| `FocusAreaCombobox` | Selected-chip remove buttons are Tab stops before the search input; the listbox uses `aria-activedescendant` so options are not Tab stops. | Enter on the input selects the active enabled option; chip buttons remove with Enter/Space. | Escape clears the query, resets the active option and closes the list. | ArrowDown/ArrowUp move the active option (clamped, no wrap); Home/End, ArrowLeft/Right and Backspace chip removal are not implemented. | `forms-settings.md` says Backspace may remove the last chip; that is a docs/code disagreement (open). |
| `SegmentBar` | Each SVG segment with `tabIndex=0` is a Tab stop; `role="img"` wrapper has the summary `aria-describedby`. | No activation. | None. | None; segments are independent focus stops, not a composite widget. | Focus shows the `role="tooltip"`; legend and optional `Show as table` `<details>` give a non-graph path (`<summary>` handles Enter/Space). |

### Cards and composer

| Component | Tab / Shift+Tab | Enter / Space | Escape | Arrows / Home / End | Notes and gaps |
|---|---|---|---|---|---|
| `CardStage` / `CardFrame` | Heading receives focus on open (`tabIndex={-1}`); Tab moves through card controls in DOM order (header dismiss, body, Details toggle, footer actions). Chat behind is `inert` and `aria-hidden`. | Native controls activate; Details/Back toggle switches body view. | Escape calls `onDismiss` only when the card provides dismissal; busy states block actions. | None. | No `useFocusTrap`; Tab is not confined to the card and can move to surrounding chrome. `aria-modal="false"`. Focus returns to the composer on close. |
| `CardActionGrid` | One native button per action, equal columns, max 3 per row; Tab order follows DOM order. | Enter/Space invokes the action; disabled actions are skipped. | Not handled by the grid (card/stage handles Escape). | None. | `aria-busy` and a spinner show busy; spinner uses `motion-safe:animate-spin`. All targets 44 px (`CRD-36`–`CRD-45`). |
| `CenterPanel` composer | Textarea is a Tab stop; Send is a native 44 px button; exit/mic/voice controls follow DOM order. | Enter sends; Shift+Enter inserts a newline; Enter in the textarea does not open a newline path. Send click sends. | No composer-specific Escape; an open card handles Escape. Disabled/locked states expose `aria-disabled` and `role=status` announcements. | None in the textarea. | Send is disabled when empty/disabled; enter-to-send while an IME composition is active is not guarded. |
| `ActivityExitButton` | Single 44 px button; ring is decorative/progress with `aria-describedby`. | Enter/Space opens the exit dialog. | Opens dialog; Escape in dialog means keep going. | None. | Busy state shows spinner (`animate-spin` with `motion-reduce:animate-none`) and `aria-busy`. |
| `ActivityExitDialog` | Focus trap puts initial focus on the first action; Tab wraps inside the dialog; confirm and cancel are native buttons. | Enter/Space confirms or cancels. | Escape cancels when not busy; blocked while busy. | None. | Backdrop click also cancels when not busy; focus returns to the exit trigger via `useFocusTrap`. |
| `InterviewPausedNotice` | Resume and 44 px dismiss buttons are Tab stops in order; `role="status"` announces the notice. | Resume continues; dismiss hides it. | None. | None. | Focus after dismiss is not explicitly returned anywhere; open question for manual check. |
| `VoiceHub` | Mic is a 44 px button in `role="region"`; error/status lines are not focus stops. | Enter/Space toggles voice capture; first use opens `MicConsentModal`. | Mic consent modal closes on Escape (cancel) and returns focus. | None. | Status updates use `role=alert`/`role=status`; pulsing and waveform animations are mostly not `motion-reduce` guarded. |

### Overlays, forms and reports

| Component | Tab / Shift+Tab | Enter / Space | Escape | Arrows / Home / End | Notes and gaps |
|---|---|---|---|---|---|
| `WelcomeModal` / onboarding steps | `useFocusTrap` on the onboarding dialog; within each step only the selected radio has `tabIndex=0` (roving tabindex). | Enter/Space selects a radio; Back/Next native buttons advance; Back returns to the previous step. | Escape goes back/skips only where allowed; blocked while a save is pending. | `handleRadioGroupKeys` in `radioGroupKeys.ts`: ArrowLeft/Right follow reading direction (`isRtl` swaps them), ArrowUp/Down move backwards/forwards, Home/End jump to first/last; the group wraps. | `radioGroupKeys.ts` has no direct unit test today; onboarding scenarios cover the flow. Answer state is preserved across steps. |
| `ApplicationSettingsModal` | Focus trap; Tab visits header close, theme/radiogroups, language, font size, voice, audio device controls, footer actions. | Native buttons and `role="switch"` toggle with Enter/Space; `role="radio"` buttons select the clicked/focused option with Enter/Space. | Escape closes the modal (unless a blocking save state applies); keeps last saved settings. | Radiogroups do not implement Arrow key navigation or roving tabindex; every radio button is a separate Tab stop. | Open question: reuse `radioGroupKeys.ts` (gated). `role=status`/`role=alert` live area is in the header. |
| `AccountSettingsPage` | Focus trap in modal mode; Tab walks profile fields, security fields, connections, delete confirmation; empty-page mode keeps native order. | Native inputs and buttons; password visibility buttons toggle; delete enabled only after typing DELETE; Escape closes and calls `onNavigateBack`. | Escape closes modal/page via `onNavigateBack`. | None; native select/inputs for state and timezone. | Password inputs are `dir="ltr"` with `autoComplete="new-password"`; messages use `role="status"`/`role="alert"`. |
| `AuthPage` | Native form order: full name (sign-up), email, password, visibility button, language select, consent checkbox, submit, mode switch. | Enter submits from fields; Space toggles checkbox/password visibility; visibility button has `aria-label` and `aria-controls`. | None. | Native select arrows for language; no custom widgets. | Full name lacks `autoComplete="name"`; email uses `autoComplete="username"` for both modes (open, gated). `PasswordStrengthChecker` is `aria-live="polite"` with labelled rules. |
| `PasswordStrengthChecker` | Not a separate Tab stop; the surrounding password field is the stop. | No activation. | None. | None. | `aria-live="polite"` wrapper announces strength segments and rule checklist; icons are decorative. |
| `NotificationsPanel` | Modal drawer with `useFocusTrap`; Tab cycles close, list actions, Mark all, Clear all, reminder switch, time field and rows. | Native buttons toggle read state; `role="switch"` toggles reminders with Enter/Space. | Escape closes and returns focus to trigger. | Native time/input controls use their own arrows. | Backdrop click and close X also close. The contract's `overlays.md` Escape statement is stale (open doc question). |
| `MobileMenuOverlay` | Modal drawer with `useFocusTrap`; rows are native buttons; `HDR-09` verifies focus is reclaimed if a card steals it. | Enter/Space activates the row and closes the menu. | Escape closes and returns focus to the menu trigger. | None. | Backdrop click and close X close; anchor side mirrors in RTL. |
| `ProgressReportViewer` | Modal wrapper has `role=dialog aria-modal=true` and `useFocusTrap`; print and close buttons are first focus stops; report body scrolls inside. | Enter/Space prints or closes; `<details>/<summary>` toggles tables with native keyboard support. | Escape closes. | Native controls; no custom arrow widgets. | Not listed in `overlays.md` inventory (open docs sync). Backdrop click closes. |
| `HelpSupportModal`, `InviteFriendsModal`, `SubscriptionModal`, `PrivacyModal`, `TermsModal`, `MicConsentModal` | Modal dialogs with `role=dialog aria-modal=true`, labelled title, `useFocusTrap`; Tab wraps inside. | Native buttons; Help FAQ uses `<details>`/`<summary>`; feedback choices are native buttons. | Every one of these components has an Escape handler (HelpSupport, Invite, Subscription, Privacy, Terms, MicConsent) and restores focus via the trap. | None. | `overlays.md` says several of them currently do not handle Escape; that is a docs/code disagreement (open). Modal close X buttons are ~40 px (above floor, below preference). |
| `RightPanel` clear confirmation and mode dialog | Clear confirms in an inline `role="group"` with `useFocusTrap`; mode decision is a modal dialog with `useFocusTrap`. Tab wraps in each. | Native buttons confirm/cancel or choose resume/start new. | Escape cancels clear or closes the mode dialog unless a request is in flight; clear returns focus to Clear. | None. | `role="group"` is not `aria-modal`; focus is trapped only while the confirm group is mounted. |
| `App` loading, toast and session-replaced states | Loading branch uses `role="alert" aria-busy="true"`; toast is a non-focusable `role="status" aria-live="polite"` (4 s auto-dismiss); session-replaced `role="alertdialog" aria-modal="true"` has `useFocusTrap`. | Session-replaced action is the only focus stop and activates with Enter/Space; toast has no action. | Session-replaced has no close/Escape path by design (session must be acknowledged); toast has no Escape. | None. | `AppLoadingOverlay` (no importer) lacks status semantics and reduced motion; active loading branch spinner uses `animate-spin` without `motion-reduce`. |

## Dialog and overlay taxonomy

One definition per surface type with focus entry and return rules. `useFocusTrap` and `HelpPopover` behavior are the reference implementation.

| Type | Definition | Focus entry | Focus return / dismissal | Examples |
|---|---|---|---|---|
| **Modal dialog** | `role="dialog"` (or `role="alertdialog"`) with `aria-modal="true"`, a labelled title and `useFocusTrap`; background is inert to interaction and Tab wraps inside. | First focusable control (or the container's designated focus target); `CardStage` is the non-modal card exception. | Escape when implemented, close/action button or backdrop click closes; `useFocusTrap` restores the trigger/previous focus. Dragging a dragged modal header is optional and never the only way to use it. | `ApplicationSettingsModal`, `AccountSettingsPage`, `HelpSupportModal`, `InviteFriendsModal`, `SubscriptionModal`, `PrivacyModal`, `TermsModal`, `MicConsentModal`, `NotificationsPanel`, `MobileMenuOverlay`, `ActivityExitDialog`, `WelcomeModal`/`OnboardingShell`, `ProgressReportViewer`, RightPanel mode dialog, session-replaced `alertdialog`. |
| **Non-modal popover** | `HelpPopover` at ≥ 768 px: `role="dialog"`, no `aria-modal`, no focus trap, positioned by measurement and closed by outside click, Escape, a modal opening, or section collapse. | Focus stays on the trigger; opening does not move focus into the popover. | Escape and the close button close and return focus to the trigger; outside click closes without moving focus; Tab is not trapped. | Desktop `HelpPopover` panels. |
| **Bottom sheet** | `HelpPopover` below 768 px: portal dialog anchored to the bottom with a scrim, focus trap and body scroll lock. | Trap puts focus on the first focusable control in the sheet; Tab wraps inside. | Escape, close button and scrim close; focus returns to the trigger via `useFocusTrap`/explicit focus. | Mobile `HelpPopover` sheet. |
| **Disclosure** | An in-flow control that shows/hides content without a dialog: `PanelDisclosure` (`aria-expanded`, `aria-controls`) or native `<details>/<summary>`. | Focus stays on the toggle; opened content enters the normal Tab order. | Toggle again closes; no focus return is needed because focus never left the toggle. | Panel sections, Daily Brief details, report facts tables. |
| **Toast** | Non-blocking transient status rendered in a fixed layer (`z-toast`), `role="status"` and `aria-live="polite"`, no focusable content. | Never takes focus. | Auto-dismisses after 4 s; no close control and no Escape; the same message is announced live. | App saved-next-step toast (`workspace.cards.startedToast`). |
| **Live region** | An existing DOM region that announces status/error text changes without moving focus: `role="status"`/`aria-live="polite"` for progress, `role="alert"` for errors, `aria-live="off"` for high-frequency timers. | Never takes focus. | Stays until its state changes or the component unmounts; errors remain in the DOM while relevant. | Status island, composer-locked notice, interview paused notice, voice loading/status, `PasswordStrengthChecker`, form errors, `role=alert` blocks. |

**Card surface (special case):** `CardFrame` uses `role="dialog" aria-modal="false"` with the chat layer inert, heading focus on open and composer focus on close, but no `useFocusTrap`. It is not a modal dialog and is not listed in the taxonomy above; its Tab behavior is in the keyboard table.

## Reduced motion policy

Source of truth: `src/styles/tokens.json` motion tokens (`instant 0ms`, `fast 150ms`, `base 200ms`, `slow 300ms`, easing `standard`/`emphasized`; `reducedMotion: "Decoration stops; state cues stay visible by colour and text."`) and the CSS variables `--motion-duration-instant`, `--motion-duration-fast`, `--motion-duration-base`, `--motion-duration-slow`. New motion uses these tokens; `prefers-reduced-motion: reduce` is the user override.

**Policy:** under `prefers-reduced-motion: reduce`, looping and movement animations stop (or become static) and transitions that move/scale are removed. State cue animations may stop only when the same state is still exposed by visible text, colour, iconography and/or ARIA (`role="status"`, `aria-live`, `aria-busy`, `aria-label`). Decoration stops without needing a replacement. No component may rely on animation alone to convey state, error, progress or focus.

| Animation / motion | Where it appears | Classification | Current reduced-motion behaviour | Required alternative / action |
|---|---|---|---|---|
| `animate-pulse` | Status island dots (`listening`, `processing`, `speaking`, `preparing`), `AnimatedStatusButton` rings, `VoiceHub` mic pulse, loading avatar, `CardSkeleton`, `LearningModeStep` loading skeleton | **State cue** (loading / active voice state) | Globally stopped by the only rule in `src/index.css`: `@media (prefers-reduced-motion: reduce) { .animate-pulse { animation: none; } }`. | Keep colour + text/ARIA state (`role="status"`, `aria-live`, `aria-label`); verify skeleton/loading announcements in the manual pass. |
| `animate-spin` | Spinner in `CardActionGrid`, `ActivityExitButton`, `InterviewReportContent` loader, `FocusOnboardingCard`, `WelcomeModal`, `RightPanel`, `App` loading branch | **State cue** (busy/loading) | Partial: `CardActionGrid` uses `motion-safe:animate-spin`; `ActivityExitButton` uses `motion-reduce:animate-none`; the other spinners are not covered by the global rule. | Busy/loading must remain exposed by `aria-busy`, disabled state or visible loading text; extend the global rule (gated). |
| `animate-exit-ring` | `ActivityExitButton` conic progress ring | **State cue** (activity progress) | `motion-safe:animate-exit-ring motion-reduce:hidden`; progress also described by `aria-describedby`. | Keep the progress text/description; the hidden ring is acceptable because the numeric description remains. |
| `.liquid-wave`, `.waveform-bar`, `.gravity-particle`, `.intro-hourglass`, `.orb`, `.intro-orb`, `.orb-surface`, `.intro-error` | `AnimatedStatusButton` voice/status icon animations | **State cue** in part (voice state) / decoration | Only `.liquid-wave` has `motion-reduce:animate-none`; the other classes have no reduced-motion guard. | State also comes from the mic `aria-label`/status text; stop the decorative motion under reduce (gated). |
| `animate-scale-in` | `PrivacyModal`, `TermsModal`, `MicConsentModal` entrance | **Decoration** (one-shot entrance) | No reduced-motion guard. | May stop under reduce; dialog still appears in place (gated). |
| Footer disclaimer marquee (JS `translateX` transition) | `Footer` when disclaimer overflows and is focused/hovered | **Decoration** (text scroll) | No `motion-reduce` guard; no pause control. | Stop transform under reduce; keep full text reachable (focusable element/scroll); plan N-12 notes the missing pause control and 10 px text (gated). |
| Transitions (`transition-*`, `status-enter-active`, `duration-*`) | Hover/colour transitions across components; `CenterPanel` island toggles; action hover | **Decoration** (mostly colour/opacity; some transform/scale) | Six components use `motion-reduce:transition-none`; most do not. Movement/scale transitions (for example `active:scale-95`, `group-hover:scale-110`) are not globally neutralized. | Transition colour/opacity may remain; transform/scale movement stops under reduce. Use motion tokens; extend the global rule (gated). |
| Inline `wave` keyframes | `AppLoadingOverlay` (component with no importer) | **State cue** if mounted (loading) | No reduced-motion rule; no status/aria-busy role. | If kept, give it status semantics and stop the wave under reduce; otherwise retire (open question). |

**Current test limitation:** `A11Y-04` emulates `reducedMotion: 'reduce'`, starts practice mode and asserts no running `CSSAnimation` remains. That covers animations mounted in that state, not spinners/modals/voice visuals/Footer marquee in other states. Extending the global reduced-motion rule is a visible change and is gated.

## Manual accessibility checklist

Axe is the automated floor, not a substitute for these passes. **Status: not run** (no manual pass has been recorded for this contract as of 2026-12-26). Run per release and record browser, OS, assistive-tech versions, persona, locale, viewport and results **recorded in a receipt** under `docs/receipts/`.

- [ ] **Keyboard-only** pass on all five journeys (onboarding/first activity, interview, practice/study, daily return, interruption/recovery): reach every control with Tab/Shift+Tab, activate with Enter/Space, close dialogs with Escape, verify visible focus at every stop, no focus traps outside modals, focus returns to the trigger, card stage focus enters heading and returns to composer, LanguageSelector/combobox/settings radios behave as documented.
- [ ] **NVDA** (Windows, latest stable) screen-reader pass on the five journeys: landmarks/headings, button/link names, dialog names/descriptions, live announcements for status/errors/toast, switch/radio/combobox state, form labels and password-manager fields.
- [ ] **VoiceOver** (macOS/iOS, latest stable) screen-reader pass on the five journeys: rotor navigation, dialog focus containment, aria-live announcements, touch exploration and swipe order, RTL Arabic spot check.
- [ ] **200% browser zoom** (and 320 CSS px reflow) on desktop and phone viewports: no page horizontal scroll, text wraps, primary controls remain visible, sticky headers/status island do not obscure the focused control.
- [ ] **forced-colors** (Windows High Contrast / `forced-colors: active`): borders, focus indicators, icons, charts/segment bars, selected states and disabled states remain distinguishable; images/icons have text alternatives.
- [ ] **Reduced-motion** pass with `prefers-reduced-motion: reduce`: every state cue still has a visible non-motion cue and no looping/entrance/marquee motion runs unintentionally.
- [ ] **Touch-target spot check** against 44 px preferred / 24 px floor on header, modal close X, chips and settings radiogroups (known gaps listed in open questions).

## Test map

- **Playwright accessibility scenarios (`tests/ui-agent/specs/features/a11y/a11y.spec.ts`):**
  - `A11Y-01` keyboard-only main journey: 70 Tab stops reach header controls and the composer, every stop has a computed focus indicator (`:focus-visible` + outline/box-shadow), no repeated focus stickiness, Shift+Tab works.
  - `A11Y-02` aria snapshot of header landmarks/names and a name scan of every visible button.
  - `A11Y-03` axe scan with `wcag2a` and `wcag2aa` tags on workspace with Daily Brief, mode picker, notifications, application settings and account settings; **zero serious or critical** violations is the gate.
  - `A11Y-04` reduced motion during practice (no running `CSSAnimation`) and 200% zoom at 640 × 360 (no horizontal overflow, Daily Brief in viewport, header control reachable).
- **Focused keyboard/focus coverage in existing scenarios:** `HDR-09` (mobile menu reclaims focus), `LFT-07` (panel disclosure persistence), `RGT-07` (combobox add/remove/limit), `MOD-01`/`MOD-04`/`MOD-07`/`MOD-08` (settings and modal flows), `CTR-11` (exit button/dialog), `CRD-13`/`CRD-36`–`CRD-45` (card target geometry), `CRD-26`–`CRD-28` and `CRD-33`/`CRD-34` (RTL keyboard reach and HelpPopover), `MOB-03` (keyboard doesn't cover composer), `ONB-02`/`ONB-04` (onboarding steps/RTL).
- **Unit coverage:** `src/hooks/__tests__/useFocusTrap.test.tsx` (first control, Tab/Shift+Tab wrap, topmost trap, outside focus reclaim, restore, Safari last-pressed fallback), `src/components/__tests__/FocusAreaCombobox.test.tsx` (active descendant and keyboard selection), `src/components/help/__tests__/HelpPopover*.test.tsx` (keyboard/Escape/focus and mobile sheet), `src/components/cards/__tests__/CardStage.test.tsx`, `src/components/onboarding/radioGroupKeys.ts` (implementation exists; no direct unit test yet).
- **Governance coverage:** `tests/governance/ui-accessibility-contract.test.ts` locks this contract's front matter, `A11Y-01`–`A11Y-04` links, required sections, taxonomy, keyboard rows, motion classification, checklist wording and referenced code evidence.
- **Gaps not automated yet:** manual NVDA/VoiceOver/forced-colors/200% zoom checklist, focus-not-obscured measurement, wider target-size scan, LanguageSelector menu keys, settings radiogroup arrows, global reduced-motion coverage, Backspace combobox behavior and Escape checks for every modal.

## Open questions and gated work

- **Root constitution:** add WCAG 2.2 AA to `docs/CONSTITUTION.md` §1.5, or keep the standard only in `00-ui-constitution.md`? Root governance edit needs approval.
- **Escape doc mismatch (open):** `docs/ui-spec/specs/overlays.md` says Privacy, Terms, Subscription, Invite, Notifications and MicConsent "currently do not" handle Escape, and that MicConsent cannot be dismissed by Escape. Code has an Escape handler in every one of those components. Decide whether to correct the overlay contract text (docs-only, owner review); do not silently edit code in this unit.
- **FocusAreaCombobox Backspace mismatch (open):** `forms-settings.md` says Backspace may remove the last chip as implemented; `FocusAreaCombobox.tsx` has no Backspace handler. Decide whether to add chip removal or correct the doc (behavior change gated).
- **LanguageSelector menu keys (gated):** add ArrowUp/Down, Home/End, Escape and roving tabindex/initial focus; current behavior is Tab-only.
- **Settings radiogroup arrows (gated):** reuse `radioGroupKeys.ts` or accept Tab-per-radio; theme, font size, mic mode and barge-in groups are affected.
- **Focus appearance and obscuring (gated):** unify focus tokens/primitives and verify sticky headers/status island never cover a focused control; add `scroll-padding`/`scroll-margin` only if needed.
- **Target sizes (gated):** raise header icon buttons, avatar, modal close X and compact chips toward 44 px (all currently above 24 px floor).
- **Reduced motion extension (gated):** replace the single `animate-pulse` media rule with a general policy driven by motion tokens covering spin/scale/voice SVG/status transitions/marquee and remove or fix unused `AppLoadingOverlay`.
- **Auth autocomplete (gated):** add `autoComplete="name"` to sign-up full name and mode-appropriate email autocomplete.
- **Overlay inventory sync (docs):** add `ProgressReportViewer` to `specs/overlays.md`; record stacked-overlay Escape behavior once tested.
- **Desktop HelpPopover keyboard reading order:** verify/announce content without moving focus; add a scenario if needed.
- **Manual checklist:** not run; required per release and recorded in a receipt.

## Prohibited patterns

- Shipping a new control without a keyboard path, accessible name, visible focus and a 44 px preferred target (never below the 24 px floor).
- Using `animation` as the only indication of loading, listening, speaking, progress, success or error.
- Removing or weakening axe serious/critical gating, `A11Y-01`–`A11Y-04`, or the manual checklist requirement to get a release green.
- Adding a custom menu, radiogroup, combobox or dialog without the keyboard pattern in this contract (and `radioGroupKeys.ts` / `useFocusTrap` reuse where applicable).
- Moving focus on a toast/live-region update, or trapping focus in a non-modal popover or card.
- Making an action drag-only or hiding a required control behind pointer-only dragging.
- Treating an open question in this document as approved behavior, or silently fixing the `overlays.md` / `forms-settings.md` discrepancies without owner review.
- Relying on axe alone for WCAG 2.2 AA conformance or claiming a manual pass that was not run.
