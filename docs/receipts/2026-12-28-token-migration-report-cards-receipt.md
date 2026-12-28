# Receipt — Token migration: report card components to semantic tokens

**Date:** 2026-12-28
**Branch:** `dev` (local only; not pushed)
**Plan items:** §5.3 design-token ratchet; §10.2 UI receipt; §19.1 Q10/Q14
**Feature ID:** n/a (design-token ratchet; protects all UI features, incl. F-19 Workspace Card System and F-06/F-08/F-17 report surfaces)

```text
Feature ID: n/a (design-token ratchet §5.3; protects all UI features)
Behavior change: none visible. Replaced 34 exact light+dark color-token pairs in 4 report card components with semantic token utilities whose computed RGB is identical in light and dark themes; removed the redundant dark: palette overrides. No layout, spacing, copy, state, focus, theme, locale, RTL or accessibility-tree change.
Files changed:
  - src/components/cards/report/ReportScorecard.tsx (15 pairs: raised 1, border-subtle 5, secondary 6, muted 3)
  - src/components/cards/report/ReportDecision.tsx (9 pairs: raised 2, border-subtle 2, secondary 4, muted 1)
  - src/components/cards/report/ReportOutcomes.tsx (5 pairs: border-subtle 2, secondary 2, muted 1)
  - src/components/cards/report/InterviewReportContent.tsx (5 pairs: border-subtle 1, secondary 3, hover subtle 1)
  - tests/governance/ui-token-baseline.json (palette 789 -> 755, dark 815 -> 781)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-28-token-migration-report-cards-receipt.md (this file)
Tests added/updated: none (existing token ratchet and report card suites protect the behavior; baseline lowered only)
Red evidence (test failed before):
  Baseline lowered to palette 755 / dark 781 before editing source; npx vitest run tests/governance/ui-token-ratchet.test.ts -> exit 1:
    FAIL palette count does not exceed the baseline (755): palette: 789 exceeds baseline 755.
    FAIL dark count does not exceed the baseline (781): dark: 815 exceeds baseline 781.
    2 failed | 5 passed (7)
Green evidence (commands + result):
  - npx vitest run tests/governance/ui-token-ratchet.test.ts -> 7 passed (measured totals palette 755, dark 781).
  - npx vitest run src/components/cards/report/__tests__/ReportDetails.test.tsx src/components/cards/__tests__/InterviewReportCard.test.tsx src/components/cards/__tests__/CardActionConformance.test.tsx src/components/cards/__tests__/CardHost.test.tsx -> 4 files / 54 tests passed.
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
| `border-immigo-gray-200 dark:border-gray-700` | `border-border-subtle` | `#E5E7EB` | `#374151` |
| `text-immigo-gray-600 dark:text-gray-300` | `text-text-secondary` | `#4B5563` | `#D1D5DB` |
| `text-immigo-gray-500 dark:text-gray-400` | `text-text-muted` | `#646B78` | `#9CA3AF` |
| `hover:bg-immigo-gray-100 dark:hover:bg-gray-700` | `hover:bg-surface-subtle` | `#F1F3F5` | `#374151` |

Both `bg-star-white` (`rgb(var(--star-white) / <alpha-value>)`, `#FFFFFF` in both themes) and Tailwind `bg-white` (`#FFFFFF`) resolve to the same light value as `surface.raised`, and `dark:bg-gray-800` (`#1F2937`) matches `surface.raised` dark. All semantic utilities compile through `rgb(var(--color-*) / <alpha-value>)` and the CSS vars flip under `html.dark`, which is the same class Tailwind's `darkMode: 'class'` uses. The removed `dark:` variants were redundant with the flipping values in both themes. Pairs with mismatched light or dark tones (including `text-immigo-gray-600 dark:text-gray-400`, `bg-star-white dark:bg-gray-900`, `bg-immigo-gray-200 dark:bg-gray-700`, `bg-white/70`, `dark:bg-black/20`, hover palette pairs such as `hover:bg-blue-50 dark:hover:bg-blue-950/40`) were intentionally left unchanged; they would require a visible color change and owner approval.

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-TOKENS-01` design tokens (generated doc, Draft label; canonical values in `src/styles/tokens.json`), `UI-CARD-01` v1 (Approved, reviewed 2026-12-27; features F-19), `UI-ANALYTICS-01` v1 (Approved, reviewed 2026-12-27; features F-06, F-08, F-17), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved).
- **Change class:** C1 (conformance) — semantic token migration with identical computed colors.
- **Component contracts followed:** `docs/ui-spec/01-design-tokens.md`, `docs/ui-spec/04-component-catalogue.md`, `docs/ui-spec/05-accessibility-contract.md`, `docs/ui-spec/specs/card-system.md`, `docs/ui-spec/specs/analytics-reports.md`.
- **Components reused:** `ReportScorecard`, `ReportDecision`, `ReportOutcomes`, `InterviewReportContent`; semantic token utilities `bg-surface-raised`, `bg-surface-subtle`, `border-border-subtle`, `text-text-secondary`, `text-text-muted`. No new component, variant or token.
- **Scenario IDs:** `UI-CARD-01` scenarios (`CRD-01` to `CRD-45` as listed in the spec, exercised through the existing card suites) and `UI-ANALYTICS-01` scenarios (`LFT-01` to `LFT-05`, `RGT-01`, `RGT-04`, `RGT-08`, `THM-01`, `I18N-03`); existing report card suites (`ReportDetails`, `InterviewReportCard`, `CardActionConformance`, `CardHost`) and workspace report/panel suites in the full `src/components` run; no scenario behavior changed. The specs' open questions remain open and were not decided here.
- **Viewports / themes / locales run:** no browser run needed; light and dark equivalence proven by exact color values above and existing jsdom unit suites. Theme classes avoid alpha modifiers so both variants resolve through the same CSS vars.
- **Before / after screenshots:** none; not a visible change. Color proof: table above; all 34 pairs match in both themes. Geometry proof: only color utility tokens changed; no size, spacing, layout, border-width or display class changed.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** no accessibility-tree, role, label, focus or keyboard change; existing suites pass. No axe run for a color-only token swap with identical values.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** token `palette` 789 → 755, `dark` 815 → 781 (34/34 removed); UI lint ratchet unchanged (jsx-a11y 31 across 6 rules, buttonNoType 0/0, windowConfirm 1/1, physicalDirectionClass 2/2).
- **Deviations and approved exceptions:** none.
- **Untested combinations:** Firefox and WebKit; Docker-rendered `VIS-01` baselines; forced-colors mode. No rendered difference is expected because computed colors are equal by value.

## Coverage delta

None. No production logic or test coverage changed.

## Risk / rollback

Low. Every replaced token has identical computed RGB in both themes; remaining mismatched pairs were left untouched. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining token baseline

- `palette` 755, `dark` 781, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115.
- Remaining exact pair candidates live in top-level `src/components/cards/` (50 pairs: `SessionSummaryCard` 17, `DailyBriefCard` 8, `InterviewNotStartedCard` 7, `WelcomeBackCard` 6, `ResumeInterviewCard` 5, `ActivityInProgressBanner` 2, `CardFrame` 2, `ReasonChips` 2, `CardSkeleton` 1) and other components (`RightPanel` 27, `ApplicationSettingsModal` 20, `NotificationsPanel` 16, `HelpSupportModal` 15, `Header` 14, `HelpPopover` 11, `AudioDeviceSettings` 10, `CenterPanel` 10, `ProgressCharts` 9, `InviteFriendsModal` 9, etc.) for follow-up C1 units.
