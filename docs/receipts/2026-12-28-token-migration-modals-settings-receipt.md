# Receipt — Token migration: modals, overlays and settings to semantic tokens

**Date:** 2026-12-28
**Branch:** `dev` (local only; not pushed)
**Plan items:** §5.3 design-token ratchet; §10.2 UI receipt; §19.1 Q10/Q14
**Feature ID:** n/a (design-token ratchet; protects all UI features, incl. F-01/F-02/F-04/F-05/F-06/F-08/F-10/F-11/F-12/F-15/F-17 overlay, settings, composer and primitive surfaces)

```text
Feature ID: n/a (design-token ratchet §5.3; protects all UI features)
Behavior change: none visible. Replaced 92 exact light+dark color-token pairs across 12 modal/overlay/settings/activity/primitive components with semantic token utilities whose computed RGB is identical in light and dark themes; removed the redundant dark: palette overrides. Updated Button.test.tsx class assertions from the old palette classes to the semantic utilities (behavior unchanged). No layout, spacing, copy, state, focus, theme, locale, RTL or accessibility-tree change.
Files changed:
  - src/components/ApplicationSettingsModal.tsx (20 pairs: raised 1, border-subtle 11, hover subtle 1, secondary 3, subtle 2, border-strong 2)
  - src/components/AudioDeviceSettings.tsx (10 pairs: border-subtle 4, raised 3, secondary 1, border-strong 2)
  - src/components/FocusAreaCombobox.tsx (7 pairs: border-strong 2, hover subtle 1, muted 3, border-subtle 1)
  - src/components/FontSizeSelector.tsx (1 pair: subtle 1)
  - src/components/HelpSupportModal.tsx (15 pairs: raised 3, border-subtle 4, secondary 1, hover subtle 3, border-strong 4)
  - src/components/InviteFriendsModal.tsx (9 pairs: subtle 2, raised 2, border-subtle 2, secondary 1, hover subtle 1, border-strong 1)
  - src/components/NotificationsPanel.tsx (16 pairs: raised 2, border-subtle 3, secondary 4, hover subtle 3, border-strong 2, muted 1, subtle 1)
  - src/components/SubscriptionModal.tsx (6 pairs: raised 1, hover subtle 1, secondary 3, subtle 1)
  - src/components/activity/ActivityExitDialog.tsx (2 pairs: raised 1, secondary 1)
  - src/components/activity/EndedComposer.tsx (2 pairs: subtle 1, secondary 1)
  - src/components/english/EnglishStageActions.tsx (2 pairs: secondary 1, border-strong 1)
  - src/components/ui/Button.tsx (2 pairs: raised 1, subtle 1)
  - src/components/ui/__tests__/Button.test.tsx (variant class assertions updated to bg-surface-raised / bg-surface-subtle)
  - tests/governance/ui-token-baseline.json (palette 631 -> 539, dark 657 -> 565)
  - docs/ui-spec/04-component-catalogue.md (regenerated; AudioDeviceSettings.tsx and EnglishStageActions.tsx has-spec no -> yes from this unit's decision-log entry)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-28-token-migration-modals-settings-receipt.md (this file)
Tests added/updated: Button.test.tsx variant class expectations updated to semantic tokens (behavior unchanged); no new tests (existing token ratchet and modal/settings/activity suites protect the behavior; baseline lowered only)
Red evidence (test failed before):
  Baseline lowered to palette 539 / dark 565 before editing source; npx vitest run tests/governance/ui-token-ratchet.test.ts -> exit 1:
    FAIL palette count does not exceed the baseline (539): palette: 631 exceeds baseline 539.
    FAIL dark count does not exceed the baseline (565): dark: 657 exceeds baseline 565.
    2 failed | 5 passed (7)
  After source migration and before updating Button.test.tsx, focused run failed 2 tests in Button.test.tsx:
    AssertionError: secondary has bg-star-white; AssertionError: tertiary has bg-immigo-gray-100.
Green evidence (commands + result):
  - npx vitest run tests/governance/ui-token-ratchet.test.ts -> 7 passed (measured totals palette 539, dark 565).
  - Focused npx vitest run src/components/__tests__/{ApplicationSettingsModal,AccountSettingsPage,FocusAreaCombobox,FontSizeSelector,HelpSupportModal,RtlOverlays,ConversationHub}.test.tsx src/components/activity/__tests__/{ActivitySurfaces,ActivityExitButton}.test.tsx src/components/english/__tests__/EnglishStageActions.test.tsx src/components/ui/__tests__/Button.test.tsx src/hooks/__tests__/useNotifications.test.tsx -> 12 files / 79 tests passed (after Button.test.tsx update).
  - npx vitest run src/components -> 66 files / 537 tests passed.
  - npm run lint -> exit 0.
  - npm run typecheck:test -> exit 0.
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date (20 specs, 161 scenarios); feature registry 19 features / 271 mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK (189 files; jsx-a11y rules 6; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2); 10 governance files / 60 tests passed.
  - npm run build -> exit 0 (tsc -p tsconfig.build.json && vite build).
Coverage delta: none (no logic or test coverage change)
Risk / rollback: low; every swap has exact light+dark color equality; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, docs/ui-spec/04-component-catalogue.md (generated), this receipt.
```

## Token equivalence proof

Values are from `src/styles/tokens.json`, the `:root` / `html.dark` CSS custom properties in `src/index.css`, and Tailwind's built-in gray palette.

| Before (light / dark) | After | Light (before = after) | Dark (before = after) |
|---|---|---|---|
| `bg-star-white dark:bg-gray-800` / `bg-white dark:bg-gray-800` | `bg-surface-raised` | `#FFFFFF` | `#1F2937` |
| `bg-immigo-gray-100 dark:bg-gray-700` | `bg-surface-subtle` | `#F1F3F5` | `#374151` |
| `hover:bg-immigo-gray-100 dark:hover:bg-gray-700` | `hover:bg-surface-subtle` | `#F1F3F5` | `#374151` |
| `border-immigo-gray-200 dark:border-gray-700` | `border-border-subtle` | `#E5E7EB` | `#374151` |
| `border-immigo-gray-300 dark:border-gray-600` | `border-border-strong` | `#DEE2E6` | `#4B5563` |
| `text-immigo-gray-600 dark:text-gray-300` | `text-text-secondary` | `#4B5563` | `#D1D5DB` |
| `text-immigo-gray-500 dark:text-gray-400` | `text-text-muted` | `#646B78` | `#9CA3AF` |

All semantic utilities compile through `rgb(var(--color-*) / <alpha-value>)` and the CSS vars flip under `html.dark`, which is the same class Tailwind's `darkMode: 'class'` uses. The removed `dark:` variants were redundant with the flipping values in both themes. Pairs with mismatched light or dark tones (including `bg-star-white dark:bg-gray-700`, `bg-star-white dark:bg-gray-900`, `bg-immigo-gray-50 dark:bg-gray-800`, `hover:bg-immigo-gray-50 dark:hover:bg-gray-700`, `border-immigo-gray-200 dark:border-gray-600`, `dark:border-gray-600`, `text-immigo-gray-600/700 dark:text-gray-400`, `text-immigo-gray-700 dark:text-gray-300`), alpha variants (`dark:bg-gray-900/40`, `dark:hover:bg-gray-700/50`) and palette pairs (emerald/amber/art-blue/art-red) were intentionally left unchanged; they would require a visible color change and owner approval. Where a chunk mixed exact and non-exact utilities (e.g. `NotificationsPanel` reminder input, `HelpSupportModal` inputs with `bg-star-white dark:bg-gray-700`, `FocusAreaCombobox` chip and combobox), only the exact pairs were swapped and the unmatched background/border/text utilities were kept.

## Component catalogue note

`docs/ui-spec/04-component-catalogue.md` is generated. Its `has-spec` column is `yes` when a component's path or base name appears in any doc under `docs/ui-spec/`. This unit's decision-log entry cites `AudioDeviceSettings` and `EnglishStageActions`, so the regenerated catalogue flips those two rows (`no` -> `yes`). The catalogue is a generated file (non-gated).

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-TOKENS-01` design tokens (generated doc, Draft label; canonical values in `src/styles/tokens.json`), `UI-OVERLAY-01` v1 (Approved, reviewed 2026-12-27; features F-01, F-08, F-10, F-11, F-16), `UI-FORM-01` v1 (Approved, reviewed 2026-12-27; features F-01, F-08, F-11), `UI-COMPOSER-01` v1 (Approved, reviewed 2026-12-27; features F-02, F-04, F-05, F-15), `UI-PANEL-01` v1 (Approved), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved).
- **Change class:** C1 (conformance) — semantic token migration with identical computed colors.
- **Component contracts followed:** `docs/ui-spec/01-design-tokens.md`, `docs/ui-spec/04-component-catalogue.md`, `docs/ui-spec/05-accessibility-contract.md`, `docs/ui-spec/specs/overlays.md`, `docs/ui-spec/specs/forms-settings.md`, `docs/ui-spec/specs/composer-activity.md`, `docs/ui-spec/specs/panel-primitives.md`.
- **Components reused:** `ApplicationSettingsModal`, `NotificationsPanel`, `HelpSupportModal`, `AudioDeviceSettings`, `InviteFriendsModal`, `FocusAreaCombobox`, `SubscriptionModal`, `ActivityExitDialog`, `EndedComposer`, `EnglishStageActions`, `Button`, `FontSizeSelector`; semantic token utilities `bg-surface-raised`, `bg-surface-subtle`, `hover:bg-surface-subtle`, `border-border-subtle`, `border-border-strong`, `text-text-secondary`, `text-text-muted`. No new component, variant or token.
- **Scenario IDs:** `UI-OVERLAY-01` (`HDR-01` to `HDR-04`, `LFT-05`, `MOD-04` to `MOD-08`, `ONB-01`, `A11Y-01`, `CRD-42`), `UI-FORM-01` (`AUTH-01` to `AUTH-03`, `MOD-01` to `MOD-03`, `MOD-09`, `RGT-07`, `RGT-10`, `A11Y-03`), `UI-COMPOSER-01` (`CTR-01` to `CTR-04`, `CTR-11`, `CTR-12`, `PRC-06`, `CRD-22`, `CRD-24`, `CRD-42`, `MOD-08`), exercised through the existing modal/settings/activity suites and the full `src/components` run; no scenario behavior changed. The specs' open questions remain open and were not decided here.
- **Viewports / themes / locales run:** no browser run needed; light and dark equivalence proven by exact color values above and existing jsdom unit suites. Theme classes avoid alpha modifiers so both variants resolve through the same CSS vars.
- **Before / after screenshots:** none; not a visible change. Color proof: table above; all 92 pairs match in both themes. Geometry proof: only color utility tokens changed; no size, spacing, layout, border-width or display class changed.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** no accessibility-tree, role, label, focus or keyboard change; existing suites pass. No axe run for a color-only token swap with identical values.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** token `palette` 631 → 539, `dark` 657 → 565 (92/92 removed); UI lint ratchet unchanged (jsx-a11y 31 across 6 rules, buttonNoType 0/0, windowConfirm 1/1, physicalDirectionClass 2/2).
- **Deviations and approved exceptions:** none.
- **Untested combinations:** Firefox and WebKit; Docker-rendered `VIS-01` baselines; forced-colors mode. No rendered difference is expected because computed colors are equal by value.

## Coverage delta

None. No production logic or test coverage changed.

## Risk / rollback

Low. Every replaced token has identical computed RGB in both themes; remaining mismatched pairs were left untouched. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, `docs/ui-spec/04-component-catalogue.md` (generated), this receipt.

## Remaining token baseline

- `palette` 539, `dark` 565, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115.
- Remaining exact pair candidates: charts/reports/panels (`ProgressCharts` 9, `reportFactsSections` 6, `SegmentBar` 3, `PanelSubsection` 3, `PanelStack` 1, `ReportFactsView` 1) for the final C1 unit. Rescan for exact pairs before it.
