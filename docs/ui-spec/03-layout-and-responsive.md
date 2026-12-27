---
id: UI-GEO-01
title: Layout and responsive geometry
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: ccd030f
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
  - tests/ui-agent/ui-acceptance.json
  - tests/ui-agent/schemas/ui-acceptance.schema.json
  - tests/governance/ui-responsive-matrix.test.ts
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

## Named viewports (Q11)

`tests/ui-agent/ui-acceptance.json` keeps the five original entries and adds the Q11 named viewports; the optional `viewportCategories` field assigns the target matrix to four surfaces instead of every scenario. `tests/governance/ui-responsive-matrix.test.ts` locks the names, sizes, category assignments and this page.

| Name | Sizes (width x height) | Purpose |
|---|---|---|
| `desktop` | 1280 x 720, 1280 x 800, 1024 x 600 | Original desktop baseline (kept) |
| `mobile` | 390 x 844, 360 x 640 | Original phone baseline (kept) |
| `tabletPortrait` | 768 x 1024 | Tablet portrait; 768 px is the canonical `md` desktop switch |
| `tabletLandscape` | 1024 x 768 | Tablet landscape; 1024 px is the `lg` boundary, height 768 px is the short bucket |
| `shortLandscape` | 844 x 390 | Phone in landscape; height 390 px is the `veryShort` bucket |
| `largeDesktop` | 1920 x 1080 | Wide desktop (panels stay percentage based; card stays max 540 px) |
| `reflow320` | 320 x 568 | 320 CSS px reflow check (WCAG 1.4.10) |

Category assignment (`viewportCategories` in `tests/ui-agent/ui-acceptance.json`; every surface targets every named viewport):

| Surface | Existing scenario categories assigned |
|---|---|
| Shell and panels | Header, Left panel, Right panel, Mobile, Locale, Theme, Accessibility |
| Cards | Cards |
| Composer | Centre, Interview, Practice/Study, Onboarding |
| Overlays | Auth, Settings, Header, Legal, Privacy, Resilience |

**Current automation:** the registry rows are a target matrix, not a claim that every category runs at every viewport. Existing Playwright coverage includes card geometry at desktop and 320 px (CRD-29-32, CRD-36-45), mobile at 390 x 844 and 360 x 640 (MOB-01-04), and 200% zoom at 640 x 360 (A11Y-04). Tablet portrait/landscape, short landscape and 1920 rows still need their focused geometry checks; those are open items and new checks are non-gated tests unless they expose a visible defect.

## On-screen keyboard and visual viewport

- `HelpPopover` measures `window.visualViewport` (falling back to the layout viewport) and repositions on viewport resize/scroll, so an open on-screen keyboard shifts the sheet/popover into the visible area.
- `readHeightBucket()` samples `window.visualViewport?.height ?? window.innerHeight` once per mount; the shell uses `h-dvh`/`100dvh` and the composer uses `env(safe-area-inset-bottom)` padding.
- The composer is a `shrink-0` region at the bottom of the centre column and cards never cover it. MOB-03 sets 390 x 420 (keyboard-sized) and asserts the focused composer and Send are fully inside the viewport.
- **Rule:** with an on-screen keyboard open, the focused field and its primary submit control must remain inside the visual viewport without horizontal scrolling. Modal/sheet bodies scroll in their own `overflow-y-auto` region; the workspace page never scrolls.
- **Known gap (open question):** only `HelpPopover` subscribes to `visualViewport` resize; the composer/forms rely on layout viewport resizing, and landscape left/right safe-area insets are not handled.

## Long-string expansion

- All learner copy comes from the four locale files (`en-US`, `es-ES`, `fr-FR`, `ar-SA`). Locale scenarios I18N-01/I18N-02/I18N-03, ONB-04, CRD-15/26/27/28/29/44 check for leaked keys/placeholders, horizontal overflow and clipped controls on desktop and phone.
- Card actions use equal grid columns and wrap (`whitespace-normal break-words`); they are never content-width buttons. Required cards fit by using the `useCardFit` tiers (hide optional `data-p` blocks) and only the Interview Report body may scroll (D-7).
- **Rule:** a longer Spanish, French or Arabic string must wrap and grow inside its control or region; it must not clip, ellipsize interactive labels, force horizontal page scrolling or hide a required control. Where copy cannot fit, use the existing fit tier or body-scroll pattern; do not add truncation as a fix without a C2 proposal.
- No hardcoded per-component character budgets are enforced today; the locale length budget is the geometry rule above (fit and no clipped controls at the named viewports). Any explicit character budget would be a new copy decision.

## 200% zoom and reflow

- A11Y-04 runs at 640 x 360 (200% zoom at 1280 px width) and asserts no horizontal overflow on the workspace and mode picker, the Daily Brief inside the viewport, and the header control reachable.
- `reflow320` adds 320 x 568 to the named viewport matrix for the WCAG 1.4.10 reflow width; existing card specs cover 320 px card fit (CRD-30-32).
- The user font-size setting scales the root font size from 80% to 125% (`html[data-font-size]`), on top of browser zoom.
- **Rule:** at 200% browser zoom and at 320 CSS px, no page-level horizontal scroll is allowed; text wraps, primary actions remain reachable, and only intentional data views (report body/tables) may scroll internally. The extended viewport rows still need their automated geometry checks.

## One-handed reach

- On phone widths the workspace is a single scrolling tab between the top header and the fixed bottom 3-tab navigation (`min-h-11` rows); the composer sits at the bottom of the centre panel; card actions live in the `CardFrame` footer slot (D11) rather than the clipped body.
- Exit control is a floating button on the active activity; the primary action comes first in reading order in card action grids.
- **Rule:** primary phone actions (composer/Send, Start/Begin, card primary action, bottom navigation) must be reachable in the lower thumb zone without horizontal reach; in RTL the same physical positions mirror logically. This is a design rule and manual checklist item; no automated one-handed metric exists.

## Inputs below 640 px

`src/index.css` applies `font-size: max(16px, 1rem) !important` to inputs, textareas and selects under `@media (max-width: 639px)`, preventing focus-zoom on mobile browsers. CRD-35 checks the phone composer is at least 16 px. Do not override this rule with a smaller text size in component classes.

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
- Focus scroll padding: both panel scroll containers use `scroll-pt-12` (48 px), clearing the 44 px sticky section header; the conversation log uses `scroll-pt-20` (80 px), clearing the status island plus interview timer.
- Floating status island: `absolute inset-x-0 top-0 z-island`, pointer-events-none, overlays the chat (not the card) and slides up when hidden.
- ProgressReportViewer mobile header is `sticky top-0 z-panelHeader`, but is a sibling of the report scroll container (`flex-1 overflow-y-auto`), so it does not overlay scrolling report content.
- Safe area: `env(safe-area-inset-bottom)` padding on the composer container, `InterviewReportContent`, `HelpPopover` mobile sheet and `OnboardingShell` footer. Top/left/right safe-area insets are not handled (open question).
- Touch targets: 44 px preferred, 24 px floor (Q9). Header icon buttons, account avatar, modal close X and FocusAreaCombobox chips are 44 px; remaining compact controls are listed in component contracts.

## Z-layers

From `tokens.json` / `src/index.css`: `panelHeader` 10, `island` 30, `card` 40, `popover` 55, `modal` 60, `toast` 70, `critical` 80. Card stage scrim and wrapper use `z-card`; toasts are `z-toast`; the session-replaced dialog is `z-critical`.

## Geometry test fixtures

Existing helpers in `tests/ui-agent/fixtures/layoutAssertions.ts`: `expectNoHorizontalOverflow`, `cardScrollMetrics`, `expectCardFitsViewport`, `expectStageBlurOnChatOnly`, `boundingBoxOf`, `expectCenteredIn`.

Existing geometry coverage: card stage and actions (`card-action-geometry.spec.ts` CRD-36…CRD-45, `card-layout.spec.ts` CRD-26…CRD-35, `crd.spec.ts` CRD-13), mobile (`mobile.spec.ts` MOB-01…MOB-04), layout defaults (`layout.test.ts`), card fit (`useCardFit.test.tsx`), focus trap (`useFocusTrap.test.tsx`).

**Per-shell-variant fixture:** desktop, mobile and auth coverage exists; the named viewport matrix is committed in the registry and this contract, but tablet portrait/landscape, short landscape and 1920 shell geometry checks are still open items (not started).

## Prohibited patterns

- A new shell breakpoint that does not use the approved tokens (768 px canonical desktop); changing panel defaults without updating `layout.ts`, its tests and this contract.
- A second scroll owner in the same region; letting cards cover the composer; scrolling the page shell.
- A card action below 44 px; a new z-index outside the token scale.
- Adding a fixed pixel panel width without a Q3 owner decision.
- Removing or overriding the below-640 px 16 px input rule; adding ellipsis/truncation to learner copy or interactive labels; relying on layout-viewport-only resize where a focused field can be obscured by the on-screen keyboard.
