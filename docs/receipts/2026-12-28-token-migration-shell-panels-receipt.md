# Receipt — Token migration: shell and panel components to semantic tokens

**Date:** 2026-12-28
**Branch:** `dev` (local only; not pushed)
**Plan items:** §5.3 design-token ratchet; §10.2 UI receipt; §19.1 Q10/Q14
**Feature ID:** n/a (design-token ratchet; protects all UI features, incl. F-01/F-04/F-06/F-07/F-08/F-10/F-16/F-17/F-19 shell and panel surfaces)

```text
Feature ID: n/a (design-token ratchet §5.3; protects all UI features)
Behavior change: none visible. Replaced 74 exact light+dark color-token pairs across the app shell, panels and help popover with semantic token utilities whose computed RGB is identical in light and dark themes; removed the redundant dark: palette overrides. No layout, spacing, copy, state, focus, theme, locale, RTL or accessibility-tree change.
Files changed:
  - src/App.tsx (3 pairs: canvas 3)
  - src/components/CenterPanel.tsx (10 pairs: raised 3, border-subtle 2, secondary 3, muted 1, canvas 1)
  - src/components/ConversationHistory.tsx (2 pairs: border-strong 1, border-subtle 1)
  - src/components/Header.tsx (14 pairs: raised 1, hover subtle 7, secondary 6)
  - src/components/LeftPanel.tsx (6 pairs: raised 2, border-subtle 2, secondary 2)
  - src/components/MobileMenuOverlay.tsx (1 pair: border-subtle 1)
  - src/components/RightPanel.tsx (27 pairs: raised 3, border-subtle 6, subtle 3, border-strong 1, secondary 8, muted 6)
  - src/components/help/HelpPopover.tsx (11 pairs: raised 2, hover subtle 1, border-subtle 1, secondary 2, muted 5)
  - tests/governance/ui-token-baseline.json (palette 705 -> 631, dark 731 -> 657)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-28-token-migration-shell-panels-receipt.md (this file)
Tests added/updated: none (existing token ratchet and shell/panel/overlay suites protect the behavior; baseline lowered only)
Red evidence (test failed before):
  Baseline lowered to palette 631 / dark 657 before editing source; npx vitest run tests/governance/ui-token-ratchet.test.ts -> exit 1:
    FAIL palette count does not exceed the baseline (631): palette: 705 exceeds baseline 631.
    FAIL dark count does not exceed the baseline (657): dark: 731 exceeds baseline 657.
    2 failed | 5 passed (7)
Green evidence (commands + result):
  - npx vitest run tests/governance/ui-token-ratchet.test.ts -> 7 passed (measured totals palette 631, dark 657).
  - Focused npx vitest run src/__tests__/App.cardCharacterization.test.tsx src/components/__tests__/{CenterPanel,ConversationHistory,Header,MobileMenuOverlay,PanelHeaders,RightPanel}.test.tsx src/components/help/__tests__/{HelpPopover,HelpPopoverBehavior,HelpPopoverDesktop,HelpPopoverMobile,helpPopoverModalObserver}.test.ts* -> 12 files / 156 tests passed.
  - npx vitest run src/components -> 66 files / 537 tests passed.
  - npm run lint -> exit 0.
  - npm run typecheck:test -> exit 0.
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date (20 specs, 161 scenarios); feature registry 19 features / 271 mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK (189 files; jsx-a11y rules 6; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2); 10 governance files / 60 tests passed.
  - npm run build -> exit 0 (tsc -p tsconfig.build.json && vite build).
Coverage delta: none (no logic or test coverage change)
Risk / rollback: low; every swap has exact light+dark color equality; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## Token equivalence proof

Values are from `src/styles/tokens.json`, the `:root` / `html.dark` CSS custom properties in `src/index.css`, and Tailwind's built-in gray palette.

| Before (light / dark) | After | Light (before = after) | Dark (before = after) |
|---|---|---|---|
| `bg-star-white dark:bg-gray-800` / `bg-white dark:bg-gray-800` | `bg-surface-raised` | `#FFFFFF` | `#1F2937` |
| `bg-immigo-gray-100 dark:bg-gray-700` | `bg-surface-subtle` | `#F1F3F5` | `#374151` |
| `hover:bg-immigo-gray-100 dark:hover:bg-gray-700` | `hover:bg-surface-subtle` | `#F1F3F5` | `#374151` |
| `bg-immigo-gray-50 dark:bg-gray-900` | `bg-surface-canvas` | `#F9FAFB` | `#111827` |
| `border-immigo-gray-200 dark:border-gray-700` | `border-border-subtle` | `#E5E7EB` | `#374151` |
| `border-immigo-gray-300 dark:border-gray-600` | `border-border-strong` | `#DEE2E6` | `#4B5563` |
| `text-immigo-gray-600 dark:text-gray-300` | `text-text-secondary` | `#4B5563` | `#D1D5DB` |
| `text-immigo-gray-500 dark:text-gray-400` | `text-text-muted` | `#646B78` | `#9CA3AF` |

All semantic utilities compile through `rgb(var(--color-*) / <alpha-value>)` and the CSS vars flip under `html.dark`, which is the same class Tailwind's `darkMode: 'class'` uses. The removed `dark:` variants were redundant with the flipping values in both themes. Pairs with mismatched light or dark tones (including `bg-immigo-gray-50/60 dark:bg-gray-900/40`, `hover:bg-immigo-gray-50 dark:hover:bg-gray-700`, `border-immigo-gray-200 dark:border-gray-600`, `border-immigo-gray-300 dark:border-gray-700`, `text-immigo-gray-500 dark:text-gray-300`, `bg-star-white dark:bg-gray-900`), alpha variants (`bg-white/70`, `text-star-white/80`, `dark:text-gray-100`) and palette pairs (rose/emerald/blue/indigo) were intentionally left unchanged; they would require a visible color change and owner approval. Where a chunk mixed exact and non-exact utilities (e.g. `RightPanel` focus ring rows, `CenterPanel` translucent island, `ConversationHistory` hover row), only the exact pairs were swapped.

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-TOKENS-01` design tokens (generated doc, Draft label; canonical values in `src/styles/tokens.json`), `UI-SHELL-01` v1 (Approved, reviewed 2026-12-27; features F-01, F-10, F-16), `UI-PANEL-01` v1 (Approved, reviewed 2026-12-27; features F-06, F-08, F-10), `UI-OVERLAY-01` v1 (Approved, reviewed 2026-12-27; features F-01, F-08, F-10, F-11, F-16), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved).
- **Change class:** C1 (conformance) — semantic token migration with identical computed colors.
- **Component contracts followed:** `docs/ui-spec/01-design-tokens.md`, `docs/ui-spec/04-component-catalogue.md`, `docs/ui-spec/05-accessibility-contract.md`, `docs/ui-spec/specs/shell.md`, `docs/ui-spec/specs/panel-primitives.md`, `docs/ui-spec/specs/overlays.md`.
- **Components reused:** `Header`, `LeftPanel`, `CenterPanel`, `RightPanel`, `ConversationHistory`, `MobileMenuOverlay`, `HelpPopover` and the `App.tsx` workspace shell; semantic token utilities `bg-surface-raised`, `bg-surface-subtle`, `hover:bg-surface-subtle`, `bg-surface-canvas`, `border-border-subtle`, `border-border-strong`, `text-text-secondary`, `text-text-muted`. No new component, variant or token.
- **Scenario IDs:** `UI-SHELL-01` (`AUTH-04`, `HDR-01` to `HDR-04`, `LGL-01`, `MOB-01`, `THM-01`, `A11Y-02`), `UI-PANEL-01` (`LFT-01`, `LFT-07`, `RGT-01`, `RGT-05`, `RGT-07`, `CRD-33`, `CRD-34`, `A11Y-02`), `UI-OVERLAY-01` (`HDR-01` to `HDR-04`, `LFT-05`, `MOD-04` to `MOD-08`, `ONB-01`, `A11Y-01`, `CRD-42`), exercised through the existing shell/panel/overlay suites and the full `src/components` run; no scenario behavior changed. The specs' open questions remain open and were not decided here.
- **Viewports / themes / locales run:** no browser run needed; light and dark equivalence proven by exact color values above and existing jsdom unit suites. Theme classes avoid alpha modifiers so both variants resolve through the same CSS vars.
- **Before / after screenshots:** none; not a visible change. Color proof: table above; all 74 pairs match in both themes. Geometry proof: only color utility tokens changed; no size, spacing, layout, border-width or display class changed.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** no accessibility-tree, role, label, focus or keyboard change; existing suites pass. No axe run for a color-only token swap with identical values.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** token `palette` 705 → 631, `dark` 731 → 657 (74/74 removed); UI lint ratchet unchanged (jsx-a11y 31 across 6 rules, buttonNoType 0/0, windowConfirm 1/1, physicalDirectionClass 2/2).
- **Deviations and approved exceptions:** none.
- **Untested combinations:** Firefox and WebKit; Docker-rendered `VIS-01` baselines; forced-colors mode. No rendered difference is expected because computed colors are equal by value.

## Coverage delta

None. No production logic or test coverage changed.

## Risk / rollback

Low. Every replaced token has identical computed RGB in both themes; remaining mismatched pairs were left untouched. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining token baseline

- `palette` 631, `dark` 657, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115.
- Remaining exact pair candidates: modals/overlays/settings (`ApplicationSettingsModal` 20, `NotificationsPanel` 16, `HelpSupportModal` 15, `AudioDeviceSettings` 10, `InviteFriendsModal` 9, `FocusAreaCombobox` 7, `SubscriptionModal` 6, `ActivityExitDialog` 2, `EndedComposer` 2, `EnglishStageActions` 2, `Button` 2, `FontSizeSelector` 1), charts/reports/panels (`ProgressCharts` 9, `reportFactsSections` 6, `SegmentBar` 3, `PanelSubsection` 3, `PanelStack` 1, `ReportFactsView` 1). Rescan for exact pairs before each unit.
