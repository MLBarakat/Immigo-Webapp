---
id: UI-PRIM-01
title: Shared primitives (Phase 1B)
status: Draft
owner: Product owner
reviewed: 2026-12-27
commit: 2f84f28
features: [F-01, F-06, F-08, F-10, F-11, F-17, F-19]
adrs: [0007, 0009]
sources:
  - src/components/ui/Button.tsx
  - src/components/ui/__tests__/Button.test.tsx
  - src/components/cards/CardActionGrid.tsx
  - src/components/cards/__tests__/CardActionGrid.test.tsx
  - src/components/cards/__tests__/CardActionConformance.test.tsx
  - tests/governance/card-action-ratchet.test.ts
  - tests/governance/ui-token-ratchet.test.ts
scenarios: [CRD-13, CRD-36, CRD-37, CRD-38, CRD-39, CRD-40, CRD-41, CRD-42, CRD-43, CRD-44, CRD-45]
snapshots: []
supersedes: null
open_questions:
  - "Owner review of this new Phase 1B contract is pending; it is Draft, not Approved. The plan item itself was approved in Q14/N-01."
  - "Only Button is built in this unit; Dialog, TextField/Select/Textarea, Chip, Spinner and InlineError remain pending."
  - "The lg size recipe is defined and unit-tested but has no consumer yet; its first migration needs before/after visual proof."
  - "Button keeps the current card-action palette utilities to stay pixel-identical; semantic-token migration and focus-token unification remain separate owner-reviewed changes."
  - "Linking this spec from docs/features.json uiSpecs is pending explicit owner approval (protected registry)."
---

# Shared primitives (Phase 1B)

**Purpose:** one native button implementation for the whole product so button variants, busy/disabled semantics and keyboard behavior cannot drift again (plan §18.3 N-01, Q14). `CardActionGrid` is now a thin layout over `Button`; its rendered DOM, classes and behavior are unchanged.

**Owner / features:** Product owner; shared across features. This unit's consumer is F-19 Workspace Card System; the accessibility rules come from `UI-A11Y-01` (F-10 primary).

**Anatomy and semantics**

- `Button` (`src/components/ui/Button.tsx`) renders one native `<button>` element. It never renders a `div` or a custom role.
- `type` is required: `'button' | 'submit' | 'reset'`. Omitting it is a TypeScript error; component tests lock that requirement. In `CardActionGrid` every action passes `type="button"`.
- Props: required `type`; optional `variant` (default `'primary'`), `size` (default `'md'`), `busy` (default `false`), `disabled`, `className`, `children`; all other native button attributes are forwarded. `ref` is forwarded to the `<button>`.
- `busy` sets `disabled` (the button cannot be clicked), sets `aria-busy="true"`, and appends a decorative `<span aria-hidden="true">` spinner after the children. `disabled` alone sets native `disabled` without `aria-busy` or a spinner.
- `CardActionGrid` keeps the `CardAction` shape: `label`, `onClick`, optional `id`, `variant` (defaults to `tertiary`), `disabled`, `busy`, `ariaLabel`. The label is wrapped in `<span class="min-w-0">` inside `Button`; rows are up to 3 equal columns with `--card-action-count` and `data-columns`, identical to Phase 0A.

**Variants**

`ButtonVariant`: `primary`, `secondary`, `tertiary`, `destructive`.

| Variant | Classes |
|---|---|
| `primary` | `bg-art-blue-600 text-star-white hover:bg-art-blue-700 border-transparent` |
| `secondary` | `bg-star-white text-art-blue-700 border-art-blue-200 hover:bg-art-blue-50 dark:bg-gray-800 dark:text-art-blue-200 dark:border-art-blue-700 dark:hover:bg-gray-700` |
| `tertiary` | `bg-immigo-gray-100 text-immigo-gray-700 border-immigo-gray-200 hover:bg-immigo-gray-200 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600 dark:hover:bg-gray-600` |
| `destructive` | `bg-status-review text-star-white hover:opacity-90 border-transparent` |

`ButtonSize`: `md` (default, 44 px card-action recipe) and `lg` (roomier padding and small text, still ≥44 px). No new variant or token was added; these are the Phase 0A card-action recipes plus one roomier size for later migrations.

**Tokens used (current classes; semantic token migration is Phase 1)**

Shared base: `flex items-center justify-center rounded-xl border font-bold leading-tight whitespace-normal break-words focus:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500 disabled:cursor-not-allowed disabled:opacity-60`.

- `md`: `min-h-11 gap-1.5 px-2.5 py-2 text-center text-[13px]`
- `lg`: `min-h-11 gap-2 px-4 py-3 text-center text-sm`
- Busy spinner: `inline-block h-4 w-4 shrink-0 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent`

Palette utilities are the existing `art-blue-*`, `immigo-gray-*`, `star-white`, `status-review` and `gray-*` classes; no raw hex or arbitrary color was added. The token ratchet totals are unchanged because the recipe moved from `CardActionGrid` to `Button`.

**Geometry**

- Both sizes have `min-h-11` (44 px). In `CardActionGrid`, `md` keeps the exact previous recipe: full grid cell width, 12 px radius, 13 px bold label, two-line wrapping, equal columns and 44 px minimum height.
- `lg` adds padding (`px-4 py-3`) and `text-sm` but keeps the 44 px minimum target. It has no consumer yet, so no rendered geometry is claimed for it.

**States**

| State | Behaviour |
|---|---|
| Default | Native button with chosen `type`, variant and size; visible focus ring on `focus-visible`. |
| Hover | Variant hover class (`hover:bg-*` or `hover:opacity-90`); `lg`/`md` use the same variant recipe. |
| Focus | `focus:outline-none focus-visible:ring-2 focus-visible:ring-art-blue-500`; no hidden focus indicator. |
| Disabled | Native `disabled`, `disabled:cursor-not-allowed disabled:opacity-60`, no click events, no spinner, `aria-busy` absent. |
| Busy | Same disabled treatment plus `aria-busy="true"` and the decorative spinner. Label remains visible. |
| Card action grid busy | `CardActionGrid` passes `busy`; clicking does not fire `onClick`; existing CardActionGrid test covers it. |

**Interaction and keyboard**

- Native `<button>`: Enter and Space activate when focused and enabled; disabled/busy buttons are skipped in Tab order by the browser's native `disabled` handling.
- `type` is explicit so buttons inside forms never accidentally submit; `type="submit"` and `type="reset"` are passed through and unit-tested.
- The grid itself does not handle keys; card/stage Escape handling is unchanged (see `UI-A11Y-01`).
- Click handler forwarding, `aria-label` forwarding and ref forwarding are unit-tested.

**Responsive**

- `CardActionGrid` layout rules are unchanged: at most 3 per row, lone leftover action spans the row, `singleColumn` forces one column (`!grid-cols-1`), and `md` labels wrap instead of clipping.
- `Button` adds no width rule; consumers control width. The card grid stretches every button to its cell.

**Light / dark**

All four variants carry their existing paired light/dark classes; `secondary` and `tertiary` include dark backgrounds/borders/text, `primary` and `destructive` rely on the same existing palette colors as before. No visible theme change.

**Direction**

`Button` uses logical classes only (`gap`, `px`, `py`, centered text) and inherits the document/surface direction; no physical left/right or `ml/mr` classes. RTL row mirroring remains owned by the existing grid and card host (`UI-DIR-01`).

**Accessibility**

- Native button role with an accessible name from its content or `aria-label`.
- Required `type`; disabled/busy state exposed natively (`disabled`) and busy additionally via `aria-busy`; spinner is `aria-hidden` and never the only busy cue (the label stays visible and `aria-busy` is present).
- 44 px minimum target for both sizes; visible `2 px` focus ring token color.
- Reduced-motion: spinner uses `motion-safe:animate-spin`; the global `prefers-reduced-motion` policy also stops animation and the busy text/ARIA state remains. Matches `UI-A11Y-01`.

**Copy keys**

None. `Button` takes already-translated children; `CardActionGrid` takes labels from its callers. No new copy.

**Scenarios and snapshots**

Behaviour: `CRD-13`, `CRD-36`–`CRD-45` (card action rows/geometry) exercise the migrated `CardActionGrid`; unit: `src/components/ui/__tests__/Button.test.tsx` (12 tests) and `src/components/cards/__tests__/CardActionGrid.test.tsx`; governance: card-action ratchet baseline for `CardActionGrid.tsx` is now `0`. Snapshots: none registered yet; no baseline changed.

**Prohibited patterns**

- Rendering a `<button>` without a `type` in new shared UI code; new hand-rolled button recipes instead of `Button` once a consumer family is migrated.
- Adding a new variant, size, token or color without a C3 decision.
- Using `<div role="button">` or an anchor for an action; hiding busy state in animation alone; removing the native `disabled` attribute in favour of CSS only.
- Changing `CardActionGrid`'s rendered classes, labels, row grouping or keyboard behavior during the primitive migration.
- Marking this contract Approved or linking it in `docs/features.json` without owner review.
