# Receipt — Phase 5b dev-only UI gallery

**Date:** 2026-12-27
**Branch:** `dev` (local only; not pushed)
**Plan items:** §9.1 UI gallery, §9.4 exit criteria (gallery covers contract components 1–4), §19.1 Q8 (custom dev-only gallery, no Storybook)

## Feature ID

F-18, F-19 (dev-only tooling; no product behavior change).

## Behavior change

None user-visible. Adds a dev-only entry at `/gallery.html` that renders shared components from their real source with theme, locale, direction, content length and state controls. It is not an entry of the production build and is excluded from coverage.

## Files changed

- `gallery.html` (new, root) — dev entry with `#root` and `/src/gallery/main.tsx`.
- `src/gallery/main.tsx` (new) — mounts `GalleryApp` with the real CSS and i18n.
- `src/gallery/GalleryApp.tsx` (new) — controls and previews for contract families 1–4.
- `vite.config.ts` — coverage excludes `src/gallery/**`; production build input unchanged (`index.html` only).
- `tests/governance/ui-gallery.test.ts` (new, 7 tests) — entry, real-source imports, coverage exclusion, controls, doc.
- `tests/governance/ui-token-ratchet.test.ts` — scans shipped source only; the dev-only `src/gallery` directory is skipped (its real components under `src/components` stay scanned). No baseline was raised or edited.
- `docs/ui-spec/07-visual-qa.md` — gallery marked built; coverage and gaps recorded.
- `docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`.

## Coverage by contract family

- **contract 1: card system** — `Button`, `CardFrame` (brief/resume/report tones, footer grid, Details, dismiss), `CardActionGrid` (3 and 4 actions, single column), `ReasonChips`, `ActivityInProgressBanner`.
- **contract 2: composer and activity** — `ChatInput`, `EndedComposer` (six situations), `ActivityExitButton` (three modes, with/without progress, busy), `ActivityExitDialog`.
- **contract 3: panel primitives** — `PanelLayoutProvider`, `PanelStack`, `PanelSection`, `PanelSubsection`, `HelpPopover`.
- **contract 4: overlays** — `PrivacyModal`, `TermsModal`, `AppLoadingOverlay`, `ActivityExitDialog` (one at a time in a bounded stage so focus traps do not stack).

Not yet in the gallery: portal overlays (`MicConsentModal`, `NotificationsPanel`, `MobileMenuOverlay`, settings/subscription/onboarding shells), full `CenterPanel`/`LeftPanel`/`RightPanel` compositions, payload-driven live cards and report/analytics charts.

## Tests added/updated

- `tests/governance/ui-gallery.test.ts` (7 tests), wired into `verify:governance`.
- `tests/governance/ui-visual-gate.test.ts` (10 tests) unchanged and green.

## Red evidence (test failed before)

With `gallery.html` and `src/gallery/` moved aside, `npx vitest run tests/governance/ui-gallery.test.ts` failed: `ENOENT` for `src/gallery/GalleryApp.tsx` (suite failed). Files restored; the same test then passed 7/7.

## Green evidence (commands + result)

- `npx vitest run tests/governance/ui-gallery.test.ts` → 7 passed.
- `npm run lint` → clean; `npm run typecheck:test` → clean.
- `npm run build` → built OK; `dist` has no `gallery.html` and no gallery code.
- Dev page check (`http://localhost:3000/gallery.html`, Chromium via Playwright script): title "ImmiGO UI gallery (dev only)", 5 sections, 5 controls, 35 buttons, `html.dark` toggles, `main dir` becomes `rtl` for `ar-SA`, zero page/console errors.
- `npm run verify:governance` → exit 0 (10 governance files, 60 tests passed). The token ratchet first failed by counting gallery dev chrome (`palette 856 > 833`, `dark 882 > 859`, `arb 101 > 96`); the ratchet now scans shipped source only and the baseline is unchanged.

## Not verified

- Targeted and nightly gallery screenshot tiers are not wired. No gallery snapshot baselines exist.
- The gallery was checked for render and controls only; no visual review of every preview was done.
- Gallery files are excluded from coverage; they have no unit test beyond static checks and the dev render check.

## Risk / rollback

Low. Revert the commit; nothing in the shipped app changes.

## Docs updated

`docs/ui-spec/07-visual-qa.md`, `PROGRESS.md`, decision log, this receipt.

## Open items

- Portal overlays, full panels/composer, live cards and charts are not in the gallery yet.
- Gallery sync/targeted tier waits on those components and on pinned Docker baselines.
- Quality-budget measurements (plan §9.3) remain open.
