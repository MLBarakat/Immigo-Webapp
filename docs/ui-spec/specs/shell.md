---
id: UI-SHELL-01
title: Application shell
status: Draft
owner: Product owner
reviewed: 2026-12-25
commit: da7cae9
features: [F-01, F-10, F-16]
adrs: [0009]
sources:
  - src/components/Header.tsx
  - src/components/Footer.tsx
  - src/components/AppLoadingOverlay.tsx
  - src/components/AccountDeletedPage.tsx
  - src/components/AuthPage.tsx
scenarios: [AUTH-04, HDR-01, HDR-02, HDR-03, HDR-04, LGL-01, MOB-01, THM-01, A11Y-02]
snapshots: []
supersedes: null
open_questions:
  - "Header icon buttons are p-2 with 24 px icons (~40 px), below the 44 px preferred target (Q9); decide whether to raise them (visible change, gated)."
  - "AppLoadingOverlay has no role/status/aria-busy and no reduced-motion rule; confirm the intended semantics before Phase 3/4."
  - "Footer disclaimer marquee is a focus-triggered scroll; confirm the reduced-motion treatment."
---

# Application shell

**Purpose:** header, footer, loading overlay, account-deleted page and the auth page frame around the workspace.

**Owner / features:** F-01 (auth entry), F-10 (header/footer/notifications), F-16 (loading/account state).

## Anatomy and semantics

- `Header` (`header`): leading logo (`alt=app.logoAlt`) + `ImmiGOLabel`; desktop nav (`hidden md:flex`) with `LanguageSelector`, `FontSizeSelector`, notifications bell (badge count, `9+` max, `aria-label` unread count), Help & Support, Invite friends, Application settings, account button (initials, `w-9 h-9`), sign out (red). Mobile nav (`md:hidden`): notifications bell + hamburger `aria-label=header.openMenu` that opens `MobileMenuOverlay`. Every icon-only button has `aria-label` and/or `title`.
- `Footer` (`footer`): deep-navy bar with the disclaimer (focus/hover marquee only when the text overflows), copyright year, Terms and Privacy buttons that open `TermsModal` / `PrivacyModal`.
- `AppLoadingOverlay`: returns `null` when not loading; otherwise `fixed inset-0` dark translucent layer with title, 5-bar waveform animation and hint text.
- `AccountDeletedPage`: full-page `main`, `dir` from the Arabic language check, centered `max-w-md` card with check icon, title, body and two actions (create account → primary, sign in → secondary). Shown after account deletion.
- `AuthPage` frame: full-page auth form (details in `forms-settings.md`).

## Variants

Header authenticated (desktop/mobile nav); footer on all main screens; deleted page (create/sign-in); loading overlay before workspace render.

## Tokens used (current classes)

`bg-star-white`, `bg-deep-navy`, `text-star-white`, `border-immigo-gray-300`, blue/red palettes, `text-3xl` brand label, `rounded-full` icon buttons, logo `h-10 w-10`. No semantic `--color-*` token yet.

## Geometry

- Header: full-width flex row, `p-4`, bottom 2 px border; logo 40×40; icon buttons `p-2` (~40 px), account button 36×36.
- Footer: `py-2 px-3 sm:px-4`, inner `max-w-5xl`; disclaimer `flex-1 min-w-0 truncate`, copyright and legal buttons `shrink-0`.
- Loading overlay: full viewport, centered column, waveform bar container `h-10`.
- Account-deleted card: `max-w-md`, `p-8`; buttons full width in a column.
- Scroll owner: page body scrolls; header and footer are `flex-none` (`shrink-0`) around the workspace content.

## States

| State | Behaviour |
|---|---|
| Authenticated desktop | Full nav; bell badge only when unread count > 0. |
| Authenticated mobile | Bell + hamburger; other actions live in `MobileMenuOverlay`. |
| Signed out / auth | Auth page; header/footer are not shown. |
| Loading | `AppLoadingOverlay` visible; no interaction behind it. |
| Account deleted | `AccountDeletedPage` replaces the app. |
| Notification badge | Count 1–9 or `9+`; accessible label carries the count. |

## Interaction and keyboard

- All header/footer controls are native buttons with labels; logo image has alt text.
- Footer disclaimer is focusable (`tabIndex={0}`) so its marquee can start on focus; terms/privacy open modals with focus trap.
- Mobile menu overlay opens from the hamburger and closes per `overlays.md`.

## Responsive

- Breakpoint 768 px (`md:`): desktop nav above, mobile nav below. Footer uses smaller text below `sm`. Account-deleted card is centered at all widths.

## Light / dark

Header uses `bg-star-white dark:bg-gray-800`; footer is deep navy in both themes with a special dark text override for `text-immigo-gray-300`; loading overlay dark in both themes.

## Direction

- Logo and header are LTR in the document; footer text follows document direction.
- `MobileMenuOverlay` sets `dir` and side explicitly from the Arabic check; `AccountDeletedPage` sets `dir` on `main`.

## Accessibility

- Landmarks: `header`, `footer`, `main`; buttons have accessible names; logo has alt text.
- Live/label checks: notification count label; loading overlay currently lacks live semantics (open question).
- Touch targets: header buttons ~40 px, mobile menu rows `p-3` (~48 px); 44 px preference not fully met in the header (open question).
- Reduced motion: footer marquee is JS-driven and not yet `motion-reduce` guarded (open question).

## Copy keys

`common` namespace: `app.logoAlt`, `header.*`, `notifications.unreadCount`, `footer.*`, `menu.*`, `loading.*` (conversation), `account.delete.goodbye.*`.

## Scenarios and snapshots

AUTH-04, HDR-01…HDR-04, LGL-01, MOB-01, THM-01, A11Y-02.

## Prohibited patterns

- A second header or footer; duplicate sign-out or settings controls in the header.
- Hardcoded learner-facing copy; removing the legal links or the disclaimer.
- Hiding the header on auth or deleted pages without a spec change.
- Changing header/footer geometry without the UI-impact gate.
