---
id: UI-GEO-01
title: Layout and responsive geometry
status: Draft
owner: Product owner
reviewed: 2026-12-25
commit: da7cae9
features: [F-06, F-08, F-10, F-17, F-19]
adrs: [0007, 0009]
sources:
  - src/utils/layout.ts
  - src/hooks/useCardFit.ts
  - src/components/LeftPanel.tsx
  - src/components/RightPanel.tsx
  - src/components/CenterPanel.tsx
  - src/App.tsx
  - tests/ui-agent/fixtures/layoutAssertions.ts
scenarios: [CRD-01, CRD-02, CRD-30, CRD-31, CRD-32, CRD-35, MOB-01, MOB-02, MOB-03, MOB-04, LFT-07, CTR-10, A11Y-04]
snapshots: []
supersedes: null
open_questions:
  - "Panel widths are `23%` with `min-width: clamp(200px, 23vw, 420px)`; Q3 asks whether widths are a requirement or implementation detail. Confirm."
  - "Layout reads the height bucket once per mount (`readHeightBucket`); confirm that rotating a device does not re-bucket until reload."
  - "The 768 px desktop switch is used in App.tsx and HelpPopover; other components use `md:`/`lg:` classes; confirm all shell breakpoints are `md` = 768 px."
  - "Safe-area top padding is not applied; only the composer, report, help sheet and onboarding footer use `env(safe-area-inset-bottom)`. Confirm the top edge is out of scope."
---

# Layout and responsive geometry

**Purpose:** one place that records the workspace layout numbers that are true today: breakpoints, height buckets, panel defaults and widths, scroll owners, sticky regions, safe areas, card fit and z-layers (plan §6.4, GAP-07).

**Owner / features:** F-06/F-08/F-10/F-17/F-19; ADR 0007 (cards), ADR 0009 (panels). Values are read from the code at `da7cae9`.

## Shell variants

| Variant | Condition | Structure |
|---|---|---|
| Desktop workspace | viewport width ≥ 768 px (`useMediaQuery('(min-width: 768px)')`) | Header → three columns (left panel · centre · right panel) → Footer, inside `h-dvh overflow-hidden` |
| Mobile workspace | width < 768 px | Header (bell + hamburger) → one active tab (`resources` / `interview` / `controls`) → bottom 3-tab nav (`grid grid-cols-3`, `min-h-11` rows) → Footer |
| Auth page | signed out | `AuthPage` full page; no header/footer |
| Account deleted | after deletion | `AccountDeletedPage` full page (`min-h-dvh`) |
| Loading | before workspace render | `AppLoadingOverlay` fixed inset-0 |
| Session replaced / errors | app-level states | `fixed inset-0 z-critical` dialog or full-page `alert` views |

## Breakpoints

| Name | Value | Use |
|---|---|---|
| `sm` | 640 px | Card/report padding, footer text, `aria`/modal desktop variants (`sm:` classes) |
| `md` | **768 px** (canonical desktop, Q14) | Desktop workspace vs mobile tabs; desktop header nav; `HelpPopover` popover vs bottom sheet; `ApplicationSettingsModal` desktop layout |
| `lg` | 1024 px | `MobileMenuOverlay` hidden at `lg` (drawer is `lg:hidden`) |
| `xl` / `2xl` | 1280 / 1536 px | Tokens only; no shell layout switch |
| `min-[360px]` | 360 px | Mobile tab label size/gap step |
| max 639 px | base CSS | Inputs and textareas get font-size ≥ 16 px |

Approved test viewports (`tests/ui-agent/ui-acceptance.json`): desktop 1280×720, 1280×800, 1024×600; mobile 390×844, 360×640. Q9 also approved tablet, short landscape, 320 px and 1920 px checks; the extra widths (320, 1920) appear in specific card specs (CRD-29…CRD-32).

## Height buckets and panel defaults

`heightBucketForHeight(height)`: **tall** ≥ 780, **short** 640–779, **compact** 560–639, **veryShort** < 560. Height is read once per mount from `window.visualViewport?.height ?? window.innerHeight`.

Panel layout state: `{ v: 1, desktop: {...}, mobile: {...} }`, byte limit 4096. Defaults are computed at read time and never persisted (`src/utils/layout.ts`).

| Key | Desktop tall (≥780) | Desktop short (640–779) | Desktop compact (560–639) | Desktop veryShort (<560) | Mobile (any) |
|---|---|---|---|---|---|
| `left.open` / `right.open` | true / true | true / true | true / true | true / true | n/a (tabs) |
| `left.performance` | true | true | true | false | height ≠ veryShort |
| `left.knowledgeBank` | true | true | true | true | false |
| `left.sessionAnalytics` | true | false | false | false | false |
| `left.progress` | true | false | false | false | false |
| `left.questionMastery` | false | false | false | false | false |
| `left.dailyReports` | false | false | false | false | false |
| `left.studyBank` | false | false | false | false | false |
| `left.officialMedia` | false | false | false | false | false |
| `right.recommendedNextStep` | true | true | true | false | height ≠ veryShort |
| `right.learningModes` | true | true | false | true | false |
| `right.learnHow` | true | true | true | true | true |
| `right.questionBank` | true | false | false | false | false |
| `right.learningProfile` | false | false | false | false | false |
| `right.learningGoals` | false | false | false | false | false |
| `right.focusAreas` | true | false | false | false | false |
| `right.weeklyGoal` | true | false | false | false | false |
| `right.controls` | false | false | false | false | false |

## Widths

| Region | Current width |
|---|---|
| Left / right panel (open, desktop) | `width: 23%`, `min-width: clamp(200px, 23vw, 420px)`, `flex-basis: 23%`, `flex-shrink: 1` |
| Left / right panel (collapsed, desktop) | `56px` rail with expand and shortcut icons |
| Left / right panel (mobile tab) | `width: 100%`, `min-width: 0`, no max |
| Centre panel | `flex: 1`, `min-width: 0`, `min-height: 0` |
| Centred card | `max-width: 540px`, `max-height: 100%`; stage padding `p-3` (12 px) |
| Fill card | full stage width and height |
| Card action grid | up to 3 equal columns, 8 px gap (`space-y-2` between rows), `min-height: 44px` per button |
| Modals | 420 px, 28, 32, 42, 48, 56 rem (see `specs/overlays.md`) |
| Mobile drawers | `w-4/5 max-w-sm` (menu), `w-full max-w-sm` (notifications) |

## Scroll owners and sticky regions

| Region | Scroll owner | Notes |
|---|---|---|
| Page / workspace shell | none (`h-dvh overflow-hidden`) | App never scrolls the page; regions scroll internally |
| Left / right panel | `[data-testid="panel-scroll"]` (`overflow-y-auto overscroll-contain p-3`) | `PanelStack` only lays out; one divider between sections |
| Panel top header | sticky inside panel (`sticky top-0 z-panelHeader`, opaque background) | Desktop panels only |
| Section header (`stickyHeader` prop) | `sticky top-0 z-panelHeader` | Used by `left.performance` and `left.knowledgeBank` |
| Centre conversation list | `ConversationHistory` list (`flex-1 overflow-hidden min-h-0`) | Floating status island overlays the top; jump-to-latest button |
| Card stage body | `CardFrame` body (`overflow-y-auto` only when `scrollAllowed`) | Only the Interview Report may scroll (D-7) |
| Composer area | none (`shrink-0`, bottom of centre panel, `pb-[env(safe-area-inset-bottom)]`) | Never covered by cards |
| Footer | none (`shrink-0` at the bottom of the workspace) | Deep-navy bar |
| Modals / sheets | modal body (`max-h-[…vh] overflow-y-auto`) | See `specs/overlays.md` |
| Mobile workspace | active tab content scrolls in its own region | Bottom nav `shrink-0` |

## Card fit (useCardFit)

- Available height = stage height − 24 px breathing room (`cardAvailableHeight`).
- Tiers are tried in order 0 → 1 → 2; the first tier whose measured natural height fits is used; otherwise tier 2.
- `scrollAllowed` (report only) always keeps tier 0 and fill mode; overflow is recorded but the body scrolls.
- Mode is `fill` when the tier > 0 or the card is ≥ 55% of the available height; otherwise `center`. No card → `center`/none.
- A new `cardKey` resets the tier to 0 before measuring; ResizeObserver remeasures on stage/card resize.

## Sticky and safe-area handling

- Sticky: panel top header and opt-in section headers (`top-0`, `z-panelHeader`), inside the panel scroll container only.
- Floating status island: `absolute inset-x-0 top-0 z-island`, pointer-events-none, overlays the chat (not the card) and slides up when hidden.
- Safe area: `env(safe-area-inset-bottom)` padding on the composer container, `InterviewReportContent`, `HelpPopover` mobile sheet and `OnboardingShell` footer. Top/left/right safe-area insets are not handled (open question).
- Touch targets: 44 px preferred, 24 px floor (Q9). Known gaps listed in component contracts (header icon buttons, compact chips, modal close X).

## Z-layers

From `tokens.json` / `src/index.css`: `panelHeader` 10, `island` 30, `card` 40, `popover` 55, `modal` 60, `toast` 70, `critical` 80. Card stage scrim and wrapper use `z-card`; toasts are `z-toast`; the session-replaced dialog is `z-critical`.

## Geometry test fixtures

Existing helpers in `tests/ui-agent/fixtures/layoutAssertions.ts`: `expectNoHorizontalOverflow`, `cardScrollMetrics`, `expectCardFitsViewport`, `expectStageBlurOnChatOnly`, `boundingBoxOf`, `expectCenteredIn`.

Existing geometry coverage: card stage and actions (`card-action-geometry.spec.ts` CRD-36…CRD-45, `card-layout.spec.ts` CRD-26…CRD-35, `crd.spec.ts` CRD-13), mobile (`mobile.spec.ts` MOB-01…MOB-04), layout defaults (`layout.test.ts`), card fit (`useCardFit.test.tsx`), focus trap (`useFocusTrap.test.tsx`).

**Per-shell-variant fixture:** desktop, mobile and auth coverage exists; tablet/short-landscape/1920 shell variants still need one geometry check each (open item, not started).

## Prohibited patterns

- A new shell breakpoint that does not use the approved tokens (768 px canonical desktop); changing panel defaults without updating `layout.ts`, its tests and this contract.
- A second scroll owner in the same region; letting cards cover the composer; scrolling the page shell.
- A card action below 44 px; a new z-index outside the token scale.
- Adding a fixed pixel panel width without a Q3 owner decision.
