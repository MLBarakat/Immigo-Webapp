# ADR 0009 — Workspace Panel Foundation

## Status

**Partially implemented — see remediation plan.** Remediation plan: `docs/plans/ImmiGO_Iteration_38_Remediation_Plan.md`. Build design: `docs/plans/ImmiGO_Workspace_Layout_Learning_Controls_Build_Plan_FINAL.md`.

This ADR previously said "Accepted. Implemented in PR-1". That was not true. Iteration 38 failed its own gates (see the remediation plan, §0). Only the items in the verification table below are verified. Everything else in the Decision section is a target, not a fact.

## Date

2026-12-07 (original decision). Status corrected 2026-12-08.

## Deciders

ImmiGO product owner, implementation agent

## Context

The workspace left and right panels needed a consistent layering model, collapsible sections, persisted layout preferences across devices, and a rewritten contextual help popover. The previous implementation had:

- No persisted layout: `leftCollapsed`/`rightCollapsed` were local `useState` in `App.tsx`; section toggles were local state.
- A z-index scale where `modal 50 < popover 60`, which contradicts "popovers above cards, modals above popovers".
- Raw `z-*` values in many files.
- `HelpPopover` rendered inline (clipped by panel overflow), with a non-reactive `window.innerWidth` breakpoint.
- No icon registry: identity icons were duplicated across components.

## Decision (target design)

1. **Panel surfaces (§3.1):** `PanelSection` and `PanelSubsection` primitives, taking a `layoutKey` prop, reading state from the layout context, and keeping the help button a sibling (never nested) of the toggle button.
2. **Icon registry (§3.3):** `IDENTITY_ICONS` (globally unique) and `UTILITY_ICONS` (repeatable action glyphs), with a ratchet baseline that may only shrink.
3. **Layering (§3.2):** `panelHeader 10 < island 30 < card 40 < popover 55 < modal 60 < toast 70`, with a scan test for raw `z-[n]` values.
4. **Layout persistence (§3.4, §3.5):** positive keys `left.open` / `right.open` (desktop only; mobile uses tabs). Layout state is `{ v:1, desktop, mobile }`; each device class reads and writes only its own map. Defaults are merged per key at read time and are never stored. Writes use compare-and-swap on `workspace_layout_rev`; a 0-row update is a conflict.
5. **Storage:** migration `supabase/migrations/20261207000000_workspace_layout.sql` adds `workspace_layout jsonb` and `workspace_layout_rev integer` to `user_settings` (expand-only, with a rollback note). `workspace_layout*` is excluded from `settingsToRow`.

## Verification status (as of the R1 and R0 commits)

| Item | Status | Verified by |
|---|---|---|
| Layout defaults per device class × height bucket; positive `*.open` keys; mobile has no `*.open` keys | Implemented in R1 commit `4823132`. Pending merge. | `src/utils/__tests__/layout.test.ts` (63 focused tests green with the service and hook tests) |
| Shared `parseWorkspaceLayout` (object or string, never throws) | Implemented in R1 | `src/utils/__tests__/layout.test.ts`, `src/services/__tests__/userSettingsService.layout.test.ts` |
| CAS write: 0-row conflict retries; missing row deferred, not inserted; read or write error is a failure | Implemented in R1 | `src/services/__tests__/userSettingsService.layout.test.ts` |
| `settingsToRow` never includes `workspace_layout*` | Implemented in iteration 38, unchanged in R1 | `src/services/__tests__/userSettingsService.layout.test.ts` ("a stale whole-row upsert…") |
| Hook: per-key merge, account switch with no leak, coalescing, unmount flush, retry, remote merge | Implemented in R1 | `src/hooks/__tests__/useWorkspaceLayout.test.tsx` |
| Database migration and RLS on the new columns | Present. **Not verified** here: `npm run db:verify` and `npm run docs:db:check` need a local Supabase and were not run. | none |
| App wiring: panel collapse, Focus mode, first paint with both desktop panels open | Wired in R1. **No App-level test; not verified in a browser.** | none (hook-level only) |
| `PanelSection` / `PanelSubsection` primitives, `HelpPopover` rewrite, icon registry, z-index tokens | Code present from iteration 38. **Not verified against the plan** (R2/R3). | none for the plan's claims |
| Daily Brief redesign, Question Bank Mastery expand, Standard 10-answer trigger removal, catch-up report | **Reverted to iteration 37 in R0.** Not part of this ADR's current behavior. | see the R0 receipt |

## Consequences (current)

- Layout persistence exists in code as of R1. It has not been verified in a browser and is not yet merged.
- The iteration 38 layering, popover and icon claims are **not** verified; they stay in the remediation plan's R2/R3 scope.

## Alternatives considered

- Single shared layout across desktop and mobile: rejected, because it would force mobile into a scrolling wall.
- floating-ui for popover positioning: rejected, because it needs a new dependency and custom flip/shift is sufficient.
- Per-session layout: rejected, because the requirement is cross-device persistence per device class.

## Enforcement

- Tests listed in the verification table above.
- Governance: `npm run verify:governance` (see the R0 receipt for its result).
- Not yet enforced: the z-index scan test (R3), icon ratchet (R2), E2E viewport matrix (R3/R4), DB tests (R4).

## R3 verification (2026-12-09)

Verified by a named test or a recorded browser run:

| Item | Verified by |
|---|---|
| One z-index scale, critical 80 above toast; no raw z-index outside the allowlist | `src/__tests__/zIndexScale.test.ts` |
| Help popover placement flips and shifts at all four edges, RTL and LTR, visual-viewport aware | `src/components/help/__tests__/helpPositioning.test.ts` |
| Help popover focus rules, close-all on panel or section collapse, 44 px trigger, no nested paragraphs | `src/components/help/__tests__/HelpPopoverBehavior.test.tsx` |
| Help closes when a modal opens; help sheets do not count as modals | `src/components/help/__tests__/helpPopoverModalObserver.test.ts` |
| Mobile help sheet: scroll lock, focus return, scrim close | `src/components/help/__tests__/HelpPopoverMobile.test.tsx` |
| Structured help parity across four locales; Arabic script in ar-SA | `src/components/help/__tests__/helpContentParity.test.ts` |
| Banner slot above the island; card body scroll owner; RTL dismiss; sticky action row | `src/components/cards/__tests__/CardLayering.test.tsx`, `src/components/__tests__/CenterPanel.test.tsx` |
| Compact height bucket (560–639 px) starts Learning Modes collapsed | `src/utils/__tests__/layout.test.ts` |
| Browser: first-visit headers in viewport at 1280x800, 1280x700, 1024x600; collapse survives reload; popover stays in viewport; mobile Library tab | `tests/e2e/workspace-layout.spec.ts` (10 of 10 passed) |

Not verified yet: the modal leg of E-1.3, the daily-brief layering check (E-1.4), the ar-SA browser run, dark mode, and the second-context sync in E-1.2. The ar-SA help copy awaits native review.
