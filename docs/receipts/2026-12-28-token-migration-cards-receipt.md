# Receipt — Token migration: top-level card components to semantic tokens

**Date:** 2026-12-28
**Branch:** `dev` (local only; not pushed)
**Plan items:** §5.3 design-token ratchet; §10.2 UI receipt; §19.1 Q10/Q14
**Feature ID:** n/a (design-token ratchet; protects all UI features, incl. F-19 Workspace Card System)

```text
Feature ID: n/a (design-token ratchet §5.3; protects all UI features)
Behavior change: none visible. Replaced 50 exact light+dark color-token pairs in 9 top-level card components with semantic token utilities whose computed RGB is identical in light and dark themes; removed the redundant dark: palette overrides. No layout, spacing, copy, state, focus, theme, locale, RTL or accessibility-tree change.
Files changed:
  - src/components/cards/ActivityInProgressBanner.tsx (2 pairs: secondary 1, muted 1)
  - src/components/cards/CardFrame.tsx (2 pairs: subtle 1, secondary 1)
  - src/components/cards/CardSkeleton.tsx (1 pair: raised 1)
  - src/components/cards/DailyBriefCard.tsx (8 pairs: subtle 4, secondary 2, muted 2)
  - src/components/cards/InterviewNotStartedCard.tsx (7 pairs: subtle 3, secondary 3, muted 1)
  - src/components/cards/ReasonChips.tsx (2 pairs: raised 1, hover subtle 1)
  - src/components/cards/ResumeInterviewCard.tsx (5 pairs: subtle 1, secondary 2, muted 2)
  - src/components/cards/SessionSummaryCard.tsx (17 pairs: subtle 7, secondary 7, muted 3)
  - src/components/cards/WelcomeBackCard.tsx (6 pairs: raised 1, subtle 3, secondary 2)
  - tests/governance/ui-token-baseline.json (palette 755 -> 705, dark 781 -> 731)
  - docs/ui-spec/04-component-catalogue.md (regenerated; ReportOutcomes.tsx has-spec no -> yes from the prior decision-log entry)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-28-token-migration-cards-receipt.md (this file)
Tests added/updated: none (existing token ratchet and cards suites protect the behavior; baseline lowered only)
Red evidence (test failed before):
  Baseline lowered to palette 705 / dark 731 before editing source; npx vitest run tests/governance/ui-token-ratchet.test.ts -> exit 1:
    FAIL palette count does not exceed the baseline (705): palette: 755 exceeds baseline 705.
    FAIL dark count does not exceed the baseline (731): dark: 781 exceeds baseline 731.
    2 failed | 5 passed (7)
Green evidence (commands + result):
  - npx vitest run tests/governance/ui-token-ratchet.test.ts -> 7 passed (measured totals palette 705, dark 731).
  - npx vitest run src/components/cards -> 14 files / 118 tests passed.
  - npx vitest run src/components -> 66 files / 537 tests passed.
  - npm run lint -> exit 0.
  - npm run typecheck:test -> exit 0.
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date (20 specs, 161 scenarios); feature registry 19 features / 271 mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK (189 files; jsx-a11y rules 6; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2); 10 governance files / 60 tests passed.
  - npm run build -> exit 0 (tsc -p tsconfig.build.json && vite build; built in 36.70s).
Coverage delta: none (no logic or test coverage change)
Risk / rollback: low; every swap has exact light+dark color equality; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, docs/ui-spec/04-component-catalogue.md (generated), this receipt.
```

## Token equivalence proof

Values are from `src/styles/tokens.json`, the `:root` / `html.dark` CSS custom properties in `src/index.css`, and Tailwind's built-in gray palette.

| Before (light / dark) | After | Light (before = after) | Dark (before = after) |
|---|---|---|---|
| `bg-star-white dark:bg-gray-800` | `bg-surface-raised` | `#FFFFFF` | `#1F2937` |
| `bg-immigo-gray-100 dark:bg-gray-700` | `bg-surface-subtle` | `#F1F3F5` | `#374151` |
| `hover:bg-immigo-gray-100 dark:hover:bg-gray-700` | `hover:bg-surface-subtle` | `#F1F3F5` | `#374151` |
| `text-immigo-gray-600 dark:text-gray-300` | `text-text-secondary` | `#4B5563` | `#D1D5DB` |
| `text-immigo-gray-500 dark:text-gray-400` | `text-text-muted` | `#646B78` | `#9CA3AF` |

All semantic utilities compile through `rgb(var(--color-*) / <alpha-value>)` and the CSS vars flip under `html.dark`, which is the same class Tailwind's `darkMode: 'class'` uses. The removed `dark:` variants were redundant with the flipping values in both themes. Pairs with mismatched light or dark tones (including `text-immigo-gray-600 dark:text-gray-200`, `text-immigo-gray-700 dark:text-gray-200`, `border-immigo-gray-200 dark:border-gray-600`, `dark:border-gray-700`, `bg-star-white dark:bg-gray-900`, `bg-white/70`, `text-star-white/80`) were intentionally left unchanged; they would require a visible color change and owner approval. In `CardFrame`, `CardSkeleton` and `ReasonChips`, only the exact-pair utilities were swapped; the remaining non-exact border/text utilities in the same chunk were kept.

## Component catalogue note

`docs/ui-spec/04-component-catalogue.md` is generated. Its `has-spec` column is `yes` when a component's path or base name appears in any doc under `docs/ui-spec/`. The report-card decision-log entry cites `ReportOutcomes`, so the regenerated catalogue flips only that row (`no` -> `yes`). All nine top-level card components affected by this unit were already `has-spec: yes`. The catalogue is a generated file (non-gated).

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-TOKENS-01` design tokens (generated doc, Draft label; canonical values in `src/styles/tokens.json`), `UI-CARD-01` v1 (Approved, reviewed 2026-12-27; features F-19), `UI-GEO-01` v1 (Approved), `UI-A11Y-01` v1 (Approved).
- **Change class:** C1 (conformance) — semantic token migration with identical computed colors.
- **Component contracts followed:** `docs/ui-spec/01-design-tokens.md`, `docs/ui-spec/04-component-catalogue.md`, `docs/ui-spec/05-accessibility-contract.md`, `docs/ui-spec/specs/card-system.md`.
- **Components reused:** `ActivityInProgressBanner`, `CardFrame`, `CardSkeleton`, `DailyBriefCard`, `InterviewNotStartedCard`, `ReasonChips`, `ResumeInterviewCard`, `SessionSummaryCard`, `WelcomeBackCard`; semantic token utilities `bg-surface-raised`, `bg-surface-subtle`, `hover:bg-surface-subtle`, `text-text-secondary`, `text-text-muted`. No new component, variant or token.
- **Scenario IDs:** `UI-CARD-01` scenarios `CRD-01`, `CRD-02`, `CRD-03`, `CRD-05`, `CRD-06`, `CRD-07`, `CRD-08`, `CRD-09`, `CRD-10`, `CRD-13`, `CRD-14`, `CRD-15`, `CRD-16`, `CRD-26`, `CRD-30`, `CRD-36`, `CRD-37`, `CRD-38`, `CRD-39`, `CRD-40`, `CRD-41`, `CRD-42`, `CRD-43`, `CRD-44`, `CRD-45`, exercised through the existing cards suites (`ActivityInProgressBanner`/card tests, `CardFrame`, `DailyBriefCard`, `ReasonChips`, `ResumeAndNotStarted`, `SessionSummaryCard`, `WelcomeBackCard`, `CardActionConformance`, `CardHost`, `CardStage`, `CardLayering`, `ReportDetails`, `InterviewReportCard`) and the full `src/components` run; no scenario behavior changed. The spec's open questions remain open and were not decided here.
- **Viewports / themes / locales run:** no browser run needed; light and dark equivalence proven by exact color values above and existing jsdom unit suites. Theme classes avoid alpha modifiers so both variants resolve through the same CSS vars.
- **Before / after screenshots:** none; not a visible change. Color proof: table above; all 50 pairs match in both themes. Geometry proof: only color utility tokens changed; no size, spacing, layout, border-width or display class changed.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** no accessibility-tree, role, label, focus or keyboard change; existing suites pass. No axe run for a color-only token swap with identical values.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** token `palette` 755 → 705, `dark` 781 → 731 (50/50 removed); UI lint ratchet unchanged (jsx-a11y 31 across 6 rules, buttonNoType 0/0, windowConfirm 1/1, physicalDirectionClass 2/2).
- **Deviations and approved exceptions:** none.
- **Untested combinations:** Firefox and WebKit; Docker-rendered `VIS-01` baselines; forced-colors mode. No rendered difference is expected because computed colors are equal by value.

## Coverage delta

None. No production logic or test coverage changed.

## Risk / rollback

Low. Every replaced token has identical computed RGB in both themes; remaining mismatched pairs were left untouched. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, `docs/ui-spec/04-component-catalogue.md` (generated), this receipt.

## Remaining token baseline

- `palette` 705, `dark` 731, `arb` 96, `inline` 8, `rawZ` 3, `rawColor.total` 115.
- Remaining exact pair candidates live in other components (`RightPanel` 27, `ApplicationSettingsModal` 20, `NotificationsPanel` 16, `HelpSupportModal` 15, `Header` 14, `HelpPopover` 11, `AudioDeviceSettings` 10, `CenterPanel` 10, `ProgressCharts` 9, `InviteFriendsModal` 9, `LeftPanel` 6, `reports/reportFactsSections.tsx` 6, `SubscriptionModal` 6, `FocusAreaCombobox` 7, etc.) for follow-up C1 units; rescan for exact pairs before each unit.
