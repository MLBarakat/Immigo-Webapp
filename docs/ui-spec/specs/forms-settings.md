---
id: UI-FORM-01
title: Forms and settings
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: da7cae9
features: [F-01, F-08, F-11]
adrs: [0009]
sources:
  - src/components/AccountSettingsPage.tsx
  - src/components/ApplicationSettingsModal.tsx
  - src/components/AuthPage.tsx
  - src/components/FocusAreaCombobox.tsx
  - src/components/PasswordStrengthChecker.tsx
scenarios: [AUTH-01, AUTH-02, AUTH-03, MOD-01, MOD-02, MOD-03, MOD-09, RGT-07, RGT-10, A11Y-03]
snapshots: []
supersedes: null
open_questions:
  - "Combobox search input uses min-h-8 (~32 px) and listbox options min-h-10 (~40 px), above the 24 px floor but below the 44 px preference (Q9); chips were raised to min-h-11. Confirm whether remaining controls need raising (gated)."
  - "AccountSettingsPage can render as a modal or a full page; confirm which entry points use each presentation."
  - "AuthPage uses physical `left`/`right` icons for inputs; confirm alignment under the Phase 4 direction contract."
---

# Forms and settings

**Purpose:** record auth, account and application settings, the focus-area combobox and the password strength feedback: fields, dirty/save states, validation and direction rules.

**Owner / features:** F-01 (auth), F-08 (settings), F-11 (account). No client-side correctness decisions: server/API outcomes show as messages.

## Anatomy and semantics

- `AuthPage` (`startInSignUp` prop): logo, login/sign-up switch, email (`autoComplete="username"` sign-in, `autoComplete="email"` sign-up), password (visibility toggle; `current-password`/`new-password` by mode), optional full name (`autoComplete="name"`), language, US state, timezone display, password strength checker and terms consent on sign-up, error `role="alert"`, submit button (`data-testid="auth-submit"`), terms/privacy modals.
- `AccountSettingsPage`: modal (`max-w-4xl`, `max-h-[90vh]`) or page; header close; views: profile (name/email read-only where disabled, state/timezone, save), security (new + confirm password, visibility toggles with `aria-controls`), connections, delete account (type `DELETE` to enable, danger styling). Password inputs use `dir="ltr"`, `autoComplete="new-password"`; messages are `role="status"`; submits disable while saving (`opacity-60`).
- `ApplicationSettingsModal`: desktop centered `max-w-2xl max-h-[85vh]`, draggable header; mobile full height. Header: title + live message area (`error` is `role="alert"`, saving is `role="status"`), close X. Sections: appearance theme (`role="radiogroup"` with `role="radio"` buttons `aria-checked`), language, font size, voice selection and voice preview, audio devices, each with a setting row and optional `role="switch"` (`aria-checked`). Escape closes; changes apply through `applyChanges` (draft state).
- `FocusAreaCombobox`: label + selected chips (`aria-label` remove button) + search input (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant`) + `role="listbox"` (`aria-multiselectable="true"`) with `role="option"` rows (`aria-selected`, `aria-disabled`). The "all focus areas" option is exclusive; selecting a single area clears "all"; limit disables unselected options.
- `PasswordStrengthChecker`: hidden when empty; `aria-live="polite"` wrapper; 5-segment strength bar, strength label, rules checklist with Check/X icons and coloured text from `PASSWORD_RULES`.

## Variants

Account settings modal vs page; application settings desktop vs mobile; auth login vs sign-up; combobox single/multi selection and limit state; strength levels weak → very strong.

## Tokens used (current classes)

Blue/gray palettes (`bg-art-blue-600`, `text-immigo-gray-600`, `border-immigo-gray-300`, `bg-star-white`), red for errors/delete (`art-red-*`), strength colours (red/orange/yellow/lime/emerald), `rounded-md/xl/2xl`, `max-w-*`, `z-modal`. No semantic `--color-*` token yet; Phase 1 migration pending.

## Geometry

- Settings modal: `max-w-2xl`, `max-h-[85vh]` desktop; full height mobile; body scrolls (`main overflow-y-auto`).
- Account modal: `max-w-4xl`, `max-h-[90vh]`; body scrolls.
- Auth page: full-page form; no modal.
- Combobox input `min-h-8` (32 px); removable chips `min-h-11` (44 px); listbox option rows are full-width buttons with `min-h-10` (40 px).
- Password strength: bar `h-1.5`, 5 equal segments.

## States

| State | Behaviour |
|---|---|
| Default | Fields editable; submit enabled where valid. |
| Dirty / draft | Application settings keep a draft and apply changes through handlers; no explicit unsaved banner. |
| Saving | Submit disabled (`opacity-60`), saving text/status shown; settings header shows `saving` status. |
| Validation error | Message / `role="alert"`: auth wrong password, sign-up password rules, account password min length/mismatch, delete requires exact `DELETE`, combobox limit disables options. |
| Success | `role="status"` message (e.g. profile saved, password updated, sign-up success). |
| Disabled | Read-only email, disabled submit while saving/deleting, disabled combobox/option at limit, disabled chips. |
| Empty | Password strength renders nothing; combobox shows no selection when empty. |

## Interaction and keyboard

- Native form submit (Enter in fields) on auth/account forms; buttons are native buttons.
- Combobox: ArrowUp/ArrowDown move the active option, Enter selects, Escape closes the list, Backspace in an empty search removes the last selected chip (implemented in `FocusAreaCombobox`), clicking an option selects it, chip remove buttons are focusable.
- Modal keyboard: Escape closes application/account settings; focus trap per `useFocusTrap` (topmost trap only).
- Visibility toggles: buttons with `aria-label` (`show`/`hide`) and `aria-controls`.
- Switches and radios: `role="switch"`/`role="radio"` with `aria-checked`, native button activation.

## Responsive

- Desktop modal and mobile full-height modal for application settings; account modal vs page via container classes; auth form is a single column on all widths.
- Phone inputs use ≥ 16 px font size via the base CSS rule.

## Light / dark

Application settings has dark pairs on surfaces and rows; auth page and account settings use the current light-first classes with partial dark pairs — flagged for Phase 1/4.

## Direction

- Password fields force `dir="ltr"` (Q6); auth/account/settings containers set `dir` inline from the Arabic language check; combobox uses `useDirection()` with logical padding.
- Auth input icons use physical `left-4` / `pr-*`; flagged for Phase 4 §8.3.

## Accessibility

- Labels on every field; error/status live regions; `role="alert"` for errors.
- Focus trap in modals; focus restore.
- Combobox implements the ARIA combobox list pattern (expanded/controls/activedescendant, listbox, options).
- Password strength is announced through a polite live region with icon + text, never colour alone.
- Touch targets: primary buttons are large; FocusAreaCombobox chips are 44 px (`min-h-11`); the search input stays 32 px and listbox options 40 px (open question against 44 px preference).

## Copy keys

`common` namespace: `auth.*`, `account.*`, `settings/app title/appearance/theme/...`, `password.*`, `focusAreas.*`, `passwordVisibility.*`, `close`. All four locales must stay in sync.

## Scenarios and snapshots

AUTH-01…AUTH-03, MOD-01…MOD-03, MOD-09, RGT-07, RGT-10, A11Y-03.

## Prohibited patterns

- Password fields without `dir="ltr"`; changing document direction.
- Client-side password rule that differs from `PASSWORD_RULES`/`isPasswordValid`.
- Enabling delete without the exact confirmation word; closing settings while saving.
- Hardcoded strings or a fifth locale.
- New settings controls without a C3 decision and a contract update.
