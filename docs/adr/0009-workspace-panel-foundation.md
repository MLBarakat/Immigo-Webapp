# ADR 0009 — Workspace Panel Foundation

## Status

Accepted. Implemented in PR-1 (Workspace Layout, Cards & Learning Controls).

## Date

2026-12-07

## Deciders

ImmiGO product owner, implementation agent

## Context

The ImmiGO workspace left/right panels needed a consistent visual layering model, collapsible sections, persisted layout preferences across devices, and a rewritten contextual help popover. The previous implementation had:

- No persisted layout: `leftCollapsed`/`rightCollapsed` were local `useState` in `App.tsx`; section toggles were local state; the right panel had no collapsible sections at all.
- Contradicted z-index scale: `tailwind.config.js` had `modal 50 < popover 60`, contradicting the requirement that popovers sit above cards but below modals.
- Raw `z-*` values scattered across 21 files (11 raw `z-50` usages).
- `HelpPopover` rendered inline (clipped by panel overflow), used `window.innerWidth < 640` (non-reactive, wrong breakpoint), and had a single `<p>` body too thin for explanation cards.
- No icon registry: identity icons (`Target`, `BookOpen`, `SlidersHorizontal`, etc.) were duplicated across components with no uniqueness enforcement.

## Decision

### 1. Layered panel surfaces (§3.1)

Two primitives in `src/components/panels/`:

- `PanelSection` — Level 1 main section: pale-blue region (`art-blue-50` light; `art-blue-900/10` dark), `rounded-2xl`, `p-3`, `gap-3` between sections, registry icon + chevron + optional help slot.
- `PanelSubsection` — Level 2 subsection: white surface (`star-white`/`gray-800`), `rounded-xl`, `shadow-sm` + tonal border, `p-2.5`, same header/chevron alignment.

Both expose `aria-expanded`/`aria-controls` header buttons with 44px hit area and focus ring, and read/write expansion through `useWorkspaceLayout` (§3.4).

### 2. Icon registry (§3.3)

`src/constants/iconRegistry.ts` exports:

- `IDENTITY_ICONS` — key → lucide component, globally unique (enforced by test).
- `UTILITY_ICONS` — allowlist of repeatable action glyphs (X, Chevron*, Download, etc.).
- Enforcement: registry identity values unique; source scan fails when a non-utility lucide icon is imported outside the registry; ratchet baseline (`iconRegistry.ratchet.json`) may only shrink.

### 3. Layering and portals (§3.2)

- `tailwind.config.js` z-index scale: `panelHeader 10 < island 30 < card 40 < popover 55 < modal 60 < toast 70`.
- Migrated raw `z-50` overlays to `z-modal`; panel sticky headers use `z-panelHeader`.
- Banner and sheet slots positioned with `z-card`; island and Focus button behind cards.
- Removed `max-sm:pt-16` hack from `CardFrame`.
- Card body is `overflow-y-auto min-h-0`; primary action row sticky at bottom.
- `HelpPopover` rewritten: portal-rendered via `createPortal(document.body)`, flip/shift collision handling at all four viewport edges, recomputed on scroll/resize/visualViewport/ResizeObserver, `max-height` with internal scroll, RTL-aware, reactive on `useMediaQuery('(min-width: 768px)')` (never `window.innerWidth`).
- Mobile (< 768px): bottom sheet with scrim, focus trap, safe-area padding.

### 4. Layout persistence (§3.4, §3.5)

Migration `20261207000000_workspace_layout.sql` adds `workspace_layout jsonb` + `workspace_layout_rev integer` to `user_settings` (expand-only, with rollback note, check constraint: null or JSON object ≤ 4096 bytes).

- `workspace_layout*` columns are **excluded from `settingsToRow`** so the existing whole-row upsert never overwrites them from a stale cache.
- `UserSettingsService.patchWorkspaceLayout()` does compare-and-swap: `update … set workspace_layout = merged, workspace_layout_rev = rev + 1 where user_id = :id and workspace_layout_rev = :rev`. On conflict (0 rows), refetch, re-merge, retry ≤ 3 times, then keep local value and show retry affordance.
- `useWorkspaceLayout` hook: reads local cache (`immigo.layout.v1:{userId}`) synchronously for first paint; reconciles with server on settings load (server wins per key unless local write pending); applies realtime updates from the existing `user_settings` channel; writes are optimistic, coalesced in 400ms window, queued in order, cancelled on sign-out/account switch.
- `computeDefaultLayout()` (pure, in `src/utils/layout.ts`): deterministic first-visit defaults per device class × height bucket per §3.5 table; defaults never re-applied after a key is saved.

### 5. `settingsToRow` write hygiene

`workspace_layout` and `workspace_layout_rev` are excluded from `settingsToRow` (`src/services/userSettingsService.ts`), proven by a test that a stale full-row upsert never includes them.

## Consequences

- Panel sections now collapse/expand and persist per device class; desktop↔desktop and phone↔phone sync via `user_settings` realtime channel.
- Popovers render above cards and panels; modals render above popovers.
- Help popovers are no longer clipped by panel overflow and use structured content (purpose, options, when-to-use, good-to-know).
- Identity icons are globally unique; utility glyphs repeat intentionally for consistent action affordances.
- Layout survives refresh and sign-in on the same device class; different device classes (desktop vs mobile) maintain independent layouts.

## Alternatives considered

- Single shared layout (desktop↔mobile): rejected — would force mobile into a scrolling wall.
- floating-ui for popover positioning: rejected — new dependency, not needed; custom flip/shift is sufficient.
- Per-session layout: rejected — requirement is cross-device persistence per device class.

## Enforcement

- Unit tests: `computeDefaultLayout` per §3.5 table row; `useWorkspaceLayout` save-wins/reconciliation/CAS; `settingsToRow` excludes `workspace_layout*`; icon registry uniqueness and source-scan ratchet; z-index token scale; no new raw `z-[0-9]` utilities.
- E2E (PR-1): every top-level header visible without panel scroll at 1280×800, 1280×700, 1024×600, 390×844 on first visit; popovers fully visible at viewport edges; popover closes when modal opens.
