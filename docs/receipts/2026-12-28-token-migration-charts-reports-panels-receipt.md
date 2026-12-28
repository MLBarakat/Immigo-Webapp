# Receipt — Token migration: charts, reports and panels to semantic tokens

**Date:** 2026-12-28
**Branch:** `dev` (local only; not pushed)
**Plan items:** §5.3 design-token ratchet; §10.2 UI receipt; §19.1 Q10/Q14
**Feature ID:** n/a (design-token ratchet; protects all UI features, incl. F-06/F-08/F-10/F-17 analytics, card and panel surfaces)

```text
Feature ID: n/a (design-token ratchet §5.3; protects all UI features)
Behavior change: none visible. Replaced 23 exact light+dark color-token pairs across 6 charts/reports/panels components with semantic token utilities whose computed RGB is identical in light and dark themes; removed the redundant dark: palette overrides. Updated PanelSection.test.tsx and PanelSpacing.test.tsx assertions from bg-star-white to bg-surface-raised (behavior unchanged). No layout, spacing, copy, state, focus, theme, locale, RTL or accessibility-tree change.
Files changed:
  - src/components/charts/ProgressCharts.tsx (9 pairs: border-subtle 2, secondary 3, raised 1, border-strong 1, subtle 1, muted 1)
  - src/components/charts/SegmentBar.tsx (3 pairs: secondary 1, border-subtle 2)
  - src/components/panels/PanelSubsection.tsx (3 pairs: border-subtle 1, raised 2)
  - src/components/panels/PanelStack.tsx (1 pair: border-subtle 1)
  - src/components/reports/ReportFactsView.tsx (1 pair: border-subtle 1)
  - src/components/reports/reportFactsSections.tsx (6 pairs: border-subtle 1, secondary 2, subtle 2, muted 1)
  - src/components/panels/__tests__/PanelSection.test.tsx (assertion: bg-star-white -> bg-surface-raised)
  - src/components/panels/__tests__/PanelSpacing.test.tsx (assertion: bg-star-white -> bg-surface-raised)
  - tests/governance/ui-token-baseline.json (palette 539 -> 516, dark 565 -> 542)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-28-token-migration-charts-reports-panels-receipt.md (this file)
Tests added/updated: PanelSection.test.tsx and PanelSpacing.test.tsx class assertions updated to semantic tokens (behavior unchanged); no new tests (existing token ratchet and charts/reports/panels suites protect the behavior; baseline lowered only)
Red evidence (test failed before):
  Baseline lowered to palette 516 / dark 542 before editing source; npx vitest run tests/governance/ui-token-ratchet.test.ts -> exit 1:
    FAIL palette count does not exceed the baseline (516): palette: 539 exceeds baseline 516.
    FAIL dark count does not exceed the baseline (542): dark: 565 exceeds baseline 542.
    2 failed | 5 passed (7)
  After source migration and before updating panel tests, focused run failed 2 tests:
    AssertionError: expected '...bg-surface-raised...' to contain 'bg-star-white' (PanelSection.test.tsx, PanelSpacing.test.tsx).
Green evidence (commands + result):
  - npx vitest run tests/governance/ui-token-ratchet.test.ts -> 7 passed (measured totals palette 516, dark 542).
  - Focused npx vitest run src/components/charts/__tests__/{ProgressCharts,ProgressCharts.interaction,SegmentBar}.test.tsx src/components/panels/__tests__/{PanelDisclosurePreview,PanelSection,PanelStack,PanelSpacing}.test.tsx src/components/reports/__tests__/ReportArchive.test.tsx -> 8 files / 43 tests passed (after panel test assertion updates).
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
| `bg-star-white dark:bg-gray-800` | `bg-surface-raised` | `#FFFFFF` | `#1F2937` |
| `bg-immigo-gray-100 dark:bg-gray-700` | `bg-surface-subtle` | `#F1F3F5` | `#374151` |
| `border-immigo-gray-200 dark:border-gray-700` | `border-border-subtle` | `#E5E7EB` | `#374151` |
| `border-immigo-gray-300 dark:border-gray-600` | `border-border-strong` | `#DEE2E6` | `#4B5563` |
| `text-immigo-gray-600 dark:text-gray-300` | `text-text-secondary` | `#4B5563` | `#D1D5DB` |
| `text-immigo-gray-500 dark:text-gray-400` | `text-text-muted` | `#646B78` | `#9CA3AF` |

All semantic utilities compile through `rgb(var(--color-*) / <alpha-value>)` and the CSS vars flip under `html.dark`, which is the same class Tailwind's `darkMode: 'class'` uses. The removed `dark:` variants were redundant with the flipping values in both themes. Pairs with mismatched light or dark tones (including `bg-immigo-gray-50 dark:bg-gray-800`, `dark:border-gray-600` where the light side is a mismatch, `text-immigo-gray-700 dark:text-gray-300`), alpha variants and palette pairs (art-blue, art-red, emerald) were intentionally left unchanged; they would require a visible color change and owner approval. Where a chunk mixed exact and non-exact utilities (e.g. `reportFactsSections` L87 `bg-immigo-gray-50 dark:bg-gray-800`, `ProgressCharts` ring row with `dark:bg-gray-700` only), only the exact pairs were swapped and the unmatched utilities were kept.

## Component catalogue note

`docs/ui-spec/04-component-catalogue.md` was already up to date for these components (all `has-spec: yes`); no regeneration was required by this unit. `node scripts/generate-ui-inventory.mjs --check` passed.

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-TOKENS-01` design tokens (generated doc, Draft label; canonical values in `src/styles/tokens.json`), `UI-ANALYTICS-01` v1 (Approved, reviewed 2026-12-27; features F-06, F-08, F-17), `UI-CARD-01` v1 (Approved, reviewed 2026-12-27; features F-19), `UI-PANEL-01` v1 (Approved, reviewed 2026-12-27; features F-06, F-08, F-10), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved).
- **Change class:** C1 (conformance) — semantic token migration with identical computed colors.
- **Component contracts followed:** `docs/ui-spec/01-design-tokens.md`, `docs/ui-spec/04-component-catalogue.md`, `docs/ui-spec/05-accessibility-contract.md`, `docs/ui-spec/specs/analytics-reports.md`, `docs/ui-spec/specs/card-system.md`, `docs/ui-spec/specs/panel-primitives.md`.
- **Components reused:** `ProgressCharts`, `SegmentBar`, `PanelSubsection`, `PanelStack`, `ReportFactsView`, `reportFactsSections`; semantic token utilities `bg-surface-raised`, `bg-surface-subtle`, `border-border-subtle`, `border-border-strong`, `text-text-secondary`, `text-text-muted`. No new component, variant or token.
- **Scenario IDs:** `UI-ANALYTICS-01` scenarios (`LFT-01` to `LFT-05`, `RGT-01`, `RGT-04`, `RGT-08`, `THM-01`, `I18N-03`), `UI-CARD-01` chart surfaces, `UI-PANEL-01` scenarios (`LFT-01`, `LFT-07`, `RGT-01`, `RGT-05`, `RGT-07`, `CRD-33`, `CRD-34`, `A11Y-02`), exercised through the existing charts/reports/panels suites and the full `src/components` run; no scenario behavior changed. The specs' open questions remain open and were not decided here.
- **Viewports / themes / locales run:** no browser run needed; light and dark equivalence proven by exact color values above and existing jsdom unit suites. Theme classes avoid alpha modifiers so both variants resolve through the same CSS vars.
- **Before / after screenshots:** none; not a visible change. Color proof: table above; all 23 pairs match in both themes. Geometry proof: only color utility tokens changed; no size, spacing, layout, border-width or display class changed.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** no accessibility-tree, role, label, focus or keyboard change; existing suites pass. No axe run for a color-only token swap with identical values.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** token `palette` 539 → 516, `dark` 565 → 542 (23/23 removed); UI lint ratchet unchanged (jsx-a11y 31 across 6 rules, buttonNoType 0/0, windowConfirm 1/1, physicalDirectionClass 2/2).
- **Deviations and approved exceptions:** none.
- **Untested combinations:** Firefox and WebKit; Docker-rendered `VIS-01` baselines; forced-colors mode. No rendered difference is expected because computed colors are equal by value.

## Coverage delta

None. No production logic or test coverage changed.

## Risk / rollback

Low. Every replaced token has identical computed RGB in both themes; remaining mismatched pairs were left untouched. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining token baseline

- `palette` 516, `dark` 542, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115.
- All exact light+dark palette/`immigo-gray` pairs identified by the scanner across `src/` have now been migrated; only non-exact tone mismatches, alpha variants and palette pairs remain (owner-gated C2/C3). Token migration burn-down is complete.
