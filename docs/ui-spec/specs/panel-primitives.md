---
id: UI-PANEL-01
title: Panel primitives
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: da7cae9
features: [F-06, F-08, F-10]
adrs: [0009]
sources:
  - docs/adr/0009-workspace-panel-foundation.md
  - src/components/panels/*.tsx
  - src/components/help/HelpPopover.tsx
  - src/utils/layout.ts
scenarios: [LFT-01, LFT-07, RGT-01, RGT-05, RGT-07, CRD-33, CRD-34, A11Y-02]
snapshots: []
supersedes: null
open_questions:
  - "Panel open defaults per device and height bucket live in src/utils/layout.ts; confirm the table in 03-layout-and-responsive.md is the requirement (plan §12 Q3)."
  - "HelpPopover positions by measuring the DOM; confirm flip/shift rules and the 768 px popover/sheet switch."
---

# Panel primitives

**Purpose:** one collapsible-section system and one contextual help surface for the left and right panels, with persisted open state.

**Owner / features:** F-06, F-08, F-10; ADR 0009. Layout state is owned by `App.tsx` through `PanelLayoutProvider`.

## Anatomy and semantics

- `PanelDisclosure` (shared base, not exported to features): `<section aria-labelledby>` → header row with a heading (`h2` or `h3`) wrapping a full-width toggle button (`aria-expanded`, `aria-controls` while open) and, as a sibling, an optional `HelpPopover` trigger. Body is mounted only while open. Toggling closes any open help popover (`closeAllHelpPopovers`).
- `PanelSection`: level-1 section, pale-blue surface (`bg-art-blue-50`, `rounded-2xl`, `p-3`), uppercase tracking title, default `h2`, `testIdPrefix="panel-section"`.
- `PanelSubsection`: level-2 surface (`bg-star-white`, 1 px border, `rounded-xl`, `p-2.5`), semibold title, default `h3`, `testIdPrefix="panel-subsection"`.
- `PanelStack`: the single child of a panel scroll container; renders truthy children in order with one `role="separator"` divider between adjacent items (never before first or after last).
- `PanelLayoutProvider` + `usePanelLayout`: supplies `isOpen(layoutKey)` and `toggle(layoutKey)`; state is `{ v: 1, desktop, mobile }`, positive keys only (`left.open`, `right.open` desktop only; section keys both), saved values only, defaults merged on read (`computeDefaultLayout`).
- `HelpPopover`: trigger button (44×44, `aria-label`, `aria-expanded`, `aria-haspopup="dialog"`, `aria-controls`) + portal. ≥ 768 px: placed popover (`w-72`, `z-popover`, flip/shift in visible viewport, recomputed on scroll/resize/visualViewport/content resize). < 768 px: bottom sheet (`max-h-[70vh]`, scrim, focus trap, body scroll lock).

## Variants

Section vs subsection surfaces; optional `help`; optional `stickyHeader` (`sticky top-0 z-panelHeader` with opaque header background); heading level 2 or 3.

## Tokens used (current classes)

`bg-art-blue-50`, `bg-star-white`, `border-immigo-gray-200`, `text-immigo-gray-600`, `text-art-blue-600/700`, `text-deep-navy`, `z-panelHeader` / `z-popover`, `rounded-xl/2xl`, dark pairs. No semantic `--color-*` token yet.

## Geometry

- Toggle row `min-h-[44px]`; help trigger 44×44; desktop popover 288 px wide (`w-72`, `max-w-sm`); mobile sheet full width, max 70 vh with `env(safe-area-inset-bottom)` padding.
- Panel scroll owner: the panel scroll container; `PanelStack` only lays out its children. Sticky header only when requested. The scroller reserves `scroll-pt-12` (48 px) so focused content scrolls clear of the 44 px sticky header; the mobile report header is outside its scroll container and does not overlap it.
- Help popover is fixed-position; it flips above/below and shifts left/right to stay inside the visible viewport.

## States

| State | Behaviour |
|---|---|
| Section open | Body mounted; `aria-expanded="true"`; chevron up; `aria-controls` points at body. |
| Section collapsed | Body not mounted; `data-[open=false]:py-0` removes bottom padding; chevron down. |
| Sticky header | Header sticks at top with opaque surface while content scrolls. |
| Help closed | Trigger `aria-expanded="false"`. |
| Help open (desktop) | Portal popover, flip/shift placement before paint, closes on Escape (focus returns to trigger) or outside click (focus stays). |
| Help open (mobile) | Portal bottom sheet with scrim, focus trap, body scroll lock; Escape/close button returns focus to trigger. |
| Registered close | Opening a modal or collapsing a panel/section closes the popover via `helpPopoverRegistry`. |
| Missing layout state | Default value for device class and height bucket; never persisted. |

## Interaction and keyboard

- Toggle is a native button; clicking Help never toggles the section.
- Help: Escape closes with focus return; outside click closes without moving focus; Tab is trapped only in the mobile sheet. On desktop the portal dialog keeps focus on the trigger; `src/components/help/__tests__/HelpPopoverDesktop.test.tsx` verifies `aria-controls`, heading/close/content reading order and untrapped Tab.
- Panel state changes persist through `usePanelLayout` only; no direct storage access in components.

## Responsive

- Panel layout switches by device class (`desktop` / `mobile`) and height bucket (`tall` ≥ 780, `short` 640–779, `compact` 560–639, `veryShort` < 560).
- `HelpPopover` switches at 768 px (canonical desktop breakpoint, Q14).

## Light / dark

Every surface, border, icon and hover has a `dark:` pair; sticky header uses the matching dark surface.

## Direction

`PanelDisclosure` uses `useDirection()` to set header row direction; help popover uses `dir={direction}` and direction-aware placement (`computePopoverPlacement`, `transformOriginFor`). Not yet fully tokenised for physical properties.

## Accessibility

- `<section aria-labelledby>` with a real heading element; button is the only control in the heading.
- Help trigger has a label, expanded state and popup dialog role; body headings are `h3` inside the popover.
- 44 px targets for toggle, help trigger and mobile sheet close. Focus trap and focus return follow `useFocusTrap`.
- Native `role="separator"` is `aria-hidden` in `PanelStack`.

## Copy keys

Section titles and help content are passed in by callers; framework copy: `workspace.help.optionsLabel`, `whenToUseLabel`, `goodToKnowLabel`, `closeLabel`.

## Scenarios and snapshots

LFT-01, LFT-07, RGT-01, RGT-05, RGT-07, CRD-33, CRD-34, A11Y-02. Desktop `HelpPopover` reading order is unit-tested in `src/components/help/__tests__/HelpPopoverDesktop.test.tsx`; `CRD-33`/`CRD-34` cover the E2E open/Escape path.

## Prohibited patterns

- Per-panel `useState` for expand state; direct `localStorage` use for panel layout; unknown layout keys.
- A second disclosure primitive or a second help affordance.
- Help trigger nested inside the toggle button.
- Body content rendered while collapsed.
- Separators before the first or after the last `PanelStack` child.
