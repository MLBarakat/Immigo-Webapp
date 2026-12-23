Feature IDs: F-09 (i18n and RTL), F-10 (accessibility and responsive layout), F-04 (recommendation reason text via `reasonParams`), F-12 (feedback, notifications), F-11 (Account settings contrast) — Phase 4 UI matrix coverage.

Behavior changes (product, `src/`), all found by the new specs:
- `src/utils/reasonParams.ts`, `src/constants/focusCategories.ts` (`getFocusCategoryLabel`), `src/components/onboarding/LearningModeStep.tsx`: a list of category ids is turned into a comma-separated list of names, so "These topics are new: {{categoryIds}}." no longer shows a raw placeholder (UIF-0004). Onboarding's mode step now also passes the params through `safeReasonParams`.
- Light-theme contrast: `RightPanel.tsx` (2 labels), `NotificationsPanel.tsx` (2), `CenterPanel.tsx` (1) use `text-immigo-gray-600` instead of `-500` (UIF-0005).
- `src/index.css`: `.liquid-wave` honours `prefers-reduced-motion` (UIF-0006); dark-theme overrides for `text-star-white/80` and the footer disclaimer (UIF-0007).
- `ImmiGOLabel.tsx`, `FontSizeSelector.tsx`, `AccountSettingsPage.tsx`: `dark:` text colours (UIF-0007).
- No schema, auth, API contract or protected-behaviour change.

Approved by the owner in this phase: dev-server warm-up (`tests/e2e/global-setup.ts`), `@axe-core/playwright` dev dependency, committed `toHaveScreenshot` baselines from a pinned Docker image (new `ui-visual` project in `playwright.config.ts`).

Files changed:
- Specs: `features/locale/locale.spec.ts` (I18N-01/02/03, 4 locales, desktop and phone), `features/locale/rtl-dark.spec.ts` (ONB-04, CRD-15), `features/a11y/a11y.spec.ts` (A11Y-01…04), `features/theme/theme.spec.ts` (THM-01), `features/center/feedback.spec.ts` (CTR-08), `features/mobile/keyboard.spec.ts` (MOB-03), RES-03 appended to `features/resilience/resilience.spec.ts`, `visual/visual.spec.ts` + 10 baselines in `visual/__screenshots__/`.
- Harness: `fixtures/i18nAssertions.ts` (new), `fixtures/uiTest.ts` (locale-neutral sign-in wait), `fixtures/apiMocks.ts` (mode-switch and session-start replies no longer repeat the focus reply).
- Unit test: `src/utils/__tests__/reasonParams.test.ts` (new, mapped to the learning-modes feature in `docs/features.json` and `docs/FEATURES.md`).
- Registry/docs: `ui-acceptance.json` (15 scenarios to `passing`, VIS-01 included), `README.md` (visual and accessibility sections), report `tests/ui-agent/reports/2026-12-23-phase4/`.

Red evidence:
- `reasonParams.test.ts`: 3 of 5 failed before the change (list not joined; i18next left the placeholder), green after.
- I18N-01 failed on the raw `{{categoryIds}}` in en-US and es-ES (`results/phase4/loc.log`), green after the fix.
- A11Y-03 failed on contrast (daily brief, notifications, settings); A11Y-04 failed on `fill-wave`; THM-01 dark failed with 26 contrast findings (`results/phase4/a11y.log`, `p4a.log`); each green after its fix.
- Harness defects found by red runs and fixed in the harness, not in assertions: English-only sign-in wait for non-English personas; `getByRole('dialog')` also matches the Daily Brief card (`role="dialog"`, non-modal); CTR-08 expected an app alert for an invalid email but native `type=email` validation stops the form first (assertion changed to the real behaviour, noted as UIF-0011).
- Footer: my first dark-theme fix changed a class that `Footer.test.tsx` pins; `verify` caught it, I reverted the class and fixed the colour in CSS instead. The test is unchanged.

Green evidence (commands actually run, local Supabase only):
- Full `ui-desktop`+`ui-mobile` run with `--retries=1`: 130 passed, 0 flaky, 0 failed, 44.4 min → `tests/ui-agent/results/phase4/full-run-5.log`.
- `ui-visual` in the pinned image `mcr.microsoft.com/playwright:v1.65.2-jammy`: write run (4 passed), compare run (4 passed).
- `npm run verify`: all stages passed except `test:perf` (computePlan p95 54–71 ms vs 50 ms budget on a loaded machine; passes intermittently; no `amplify/` change; passed in the earlier verify). `tests/ui-agent/results/phase4/verify-6.log`.
- `check-ui-traceability`: only PRC-05 reported as still planned for phase 4.

Open: UIF-0008 (CardSkeleton unused), UIF-0009 (Arabic `html dir=ltr`, owner decision), UIF-0010 (English category names in Arabic), UIF-0011 (unreachable invalid-email message). About 70 other places still use `text-immigo-gray-500` as a text colour (about 2:1 on white); axe did not reach them on the scanned screens.

Owner decisions needed: PRC-05 (hint use and attempt count are written only by the server turn; the UI mock engine does not write them, so a UI test would test the mock; propose `waived` with the server tests as cover, or approve a different approach), UIF-0009, the grey-500 token, `test:perf` flake.

Not run: WebKit/Firefox, English-stage Skip/Start, Phases 5 and 6.
