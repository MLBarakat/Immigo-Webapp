# UI Agent Phase 6 run report (CI, WebKit, performance, end-of-implementation rehearsal)

**Branch:** `dev`, local Supabase only, Playwright-managed `vite --mode e2e`.

## Chromium full tier (`ui-desktop` + `ui-mobile`, `--retries=1`)
136 tests, 1.0 h: **135 passed, 1 failed** (`tests/ui-agent/results/phase6/full-run-7.log`; `run-report.json` in this folder is that run).
The failure, **A11Y-04 reduced motion**, was a real product defect (UIF-0016: `animate-pulse` ignored `prefers-reduced-motion`). Fixed in `src/index.css`; the test then passed 2 of 2. The full tier was not rerun after that one-rule CSS change.

## WebKit (`ui-webkit`, new project)
First full run on Windows, 128 tests, 3.1 h: 94 passed, 1 flaky, **33 failed** (`results/phase6/webkit-run-1.log`). Reruns of 8 of the failures in isolation: 3 passed, 5 failed (`webkit-rerun.log`).
- Fixed: **UIF-0014**, focus did not return to the trigger after closing a modal in Safari (HDR-01 now passes on WebKit).
- Chromium-only test setup (not product defects): CTR-08 (expects a Chrome user agent), MOD-04 and MOD-06 (`clipboard-write` permission), CTR-03 and CTR-04 (Chromium fake-media flags, `navigator.mediaDevices`).
- Timeouts on load, sign-in and card buttons; reproducible in isolation for INT-09, RES-04, RGT-06, RGT-08, WF-06. One shows the Daily Brief title intercepting clicks on the card's "Not now" button, which may be a Safari layout overlap. Open as **UIF-0015**; the Linux CI nightly is the trustworthy signal.

## Other Phase 6 results
- **PERF-01** passing: signed-in reload to interactive workspace in 1.5–2.6 s against an 8 s budget (`UI_PERF_INTERACTIVE_BUDGET_MS`).
- **INT-04** waived by the owner (covered by `mock-exam-routing.test.ts`, "A-10 caps a single idle gap at 300 seconds").
- **UIF-0012** fixed: a 401 now shows "Your session expired. Sign in again to continue; your answer is saved here." in all four locales; typed text kept; unit test red then green; RES-04 asserts it.
- **UIF-0013** (`test:perf` flake) waived by the owner: budget stays 50 ms.
- **CI:** `.github/workflows/ui-agent.yml` (per-PR smoke gate on Chromium desktop and phone, plus traceability, report artifact) and `.github/workflows/ui-agent-nightly.yml` (full Chromium tier and WebKit, report artifacts). The two legacy E2E workflows now pass `--project=chromium`. The workflows have not run on GitHub yet.
- **Agent skills:** `.agents/skills/ui-test-planning`, `ui-test-generation`, `ui-test-healing` (tool-neutral versions of the Playwright planner, generator and healer); `check-agent-docs` passes.
- **Traceability:** `check-ui-traceability --phase 6` OK.
- **Local Node adapter** for the recommendation handler: not built. `recommendation` and `deleteAccount` have no AWS client; `transcript` and `aggregateSession` do.

## Exit criteria status
- PR gate live: **written, not yet run on GitHub**.
- Nightly green for 7 days: **cannot be shown yet** (needs 7 real nightly runs).
- End-of-implementation protocol rehearsed once: Chromium full tier, WebKit tier, fix loop (UIF-0014, UIF-0016), report committed. Not done: exploratory agent session per workflow (Playwright MCP tools were not available), mockup review beyond Phase 5, visual baselines not rerun after the CSS rule.

## Not run
Docker visual compare after the last CSS change, Firefox, English-stage Skip/Start, the new workflows on GitHub.

## Addendum: owner decisions applied (same day)
- **WebKit scope:** `ui-webkit` now skips CTR-03, CTR-04, CTR-08, MOD-04 and MOD-06 through `grepInvert` in `playwright.config.ts` (123 of 128 tests listed). They still run on Chromium. UIF-0015 stays open for the remaining WebKit timeouts; the nightly job stays a visible red job until the first Linux run says which are environmental.
- **Local Node adapter built (FST-01, passing):** `tests/ui-agent/seed/recommendationAdapterServer.ts` serves the production recommendation handler over `node:http` (via tsx) against local Supabase and refuses a non-local `SUPABASE_URL`; `fixtures/localRecommendationAdapter.ts` forwards the browser's `/recommendations` to it. FST-01 checks: the real handler returns 200 with a plan and snapshot id, writes a `learner_progress_snapshots` row under the learner's own token (RLS), rejects an invalid token with 401, and the UI shows the Daily Brief. 2 of 2 passed. In-process import was tried first and failed (Playwright's loader cannot import the handler's JSON banks), so the adapter runs as a child process.
- Checks run after this change: FST-01 2 of 2, `check-ui-traceability --phase 6` OK, `typecheck:test` clean, `verify:governance` OK. The full Chromium tier, the full `verify` and the WebKit tier were not rerun after it.
