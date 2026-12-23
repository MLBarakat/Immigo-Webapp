# UI Agent Phase 4 run report (matrix, accessibility, locale, theme, visual)

**Branch:** `dev` after `3101515` plus the Phase 4 changes committed with this report. Local Supabase only; Playwright-managed `vite --mode e2e`, now warmed up before the first test.
**Full run:** `npx playwright test --project=ui-desktop --project=ui-mobile --workers=1 --retries=1 --reporter=json,line` — 130 tests, 44.4 min: **130 passed, 0 flaky, 0 failed** (`tests/ui-agent/results/phase4/full-run-5.log`).
**Visual run (Docker):** `PW_VISUAL_WS=ws://127.0.0.1:3100/ npx playwright test --project=ui-visual --workers=1` — 4 tests / 10 screenshots. Baselines were written once with `--update-snapshots`, then compared in a second run: 4 passed.

## Verdict: PASS, with two scenarios still open
- 15 Phase 4 scenarios now `passing`: ONB-04, CRD-15, CTR-08, MOB-03, A11Y-01…04, I18N-01…03, THM-01, RES-03, VIS-01 (and the earlier Phase 3 set).
- **PRC-05 is not automated** (needs an owner decision, see below). `check-ui-traceability --phase 4` therefore reports it as still planned.
- `npm run verify`: everything passed (191 unit test files, lint, typecheck, governance, DB checks) except the final `test:perf` budget test (recommendation `computePlan` p95 ≤ 50 ms), which measured 54–71 ms on 3 of 4 reruns while the machine was loaded by other applications and passed on one rerun. No file under `amplify/` changed. It passed in the earlier `verify-4` run. Treated as an environment flake, not fixed or loosened.

## Findings
| ID | Sev | Scenario | Status |
|---|---|---|---|
| UIF-0004 | P2 | I18N-01 | fixed: `{{categoryIds}}` was shown raw in the recommendation reason (every locale) |
| UIF-0005 | P2 | A11Y-03 | fixed for the 5 flagged elements: ~2:1 grey text in the Right panel, notifications and empty state |
| UIF-0006 | P2 | A11Y-04 | fixed: `.liquid-wave` ignored `prefers-reduced-motion` |
| UIF-0007 | P2 | THM-01 | fixed: dark theme logo, A-/A+, Daily Brief labels, footer disclaimer, Delete account tab |
| UIF-0008 | P3 | RES-03 | open: `CardSkeleton` is unused; the plan expected a skeleton |
| UIF-0009 | P3 | I18N-02 | open, owner decision: Arabic keeps `html dir=ltr` on purpose, the plan expected `rtl` |
| UIF-0010 | P3 | CRD-15 | open: category names and a few card strings stay English in the Arabic UI |
| UIF-0011 | P3 | CTR-08 | open: the app's own invalid-email message is unreachable behind native `type=email` validation |

Every fixed finding has a test that failed first: the unit test `reasonParams.test.ts` (3 of 5 red), and the Playwright scenarios above were red in their first full run before each fix.

## Harness changes
- `globalSetup` warms the dev server for `ui-*` runs (approved), `signInThroughUi` waits on locale-neutral elements, mock mode-switch reply no longer repeats the focus-answer text (the double "Your session is ready." bubble was a mock artifact: the real server sends different text for each step).
- New `ui-visual` Playwright project (approved): platform-free snapshot path, Docker only, refuses to run without `PW_VISUAL_WS`.
- New dev dependency `@axe-core/playwright` (approved). `package-lock.json` grew by about 1,100 lines, mostly nested `@aws-amplify/data-construct` packages; not investigated.

## Not run
WebKit/Firefox, English-stage Skip/Start, Phases 5 and 6 (INT-04, INT-06, RES-04, PERF-01), PRC-05.
