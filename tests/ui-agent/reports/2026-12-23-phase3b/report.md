# UI Agent Phase 3 (part b) run report

**Branch:** `dev` after `a9ebdcf` plus the Phase 3 fixes committed with this report. Local Supabase only; Playwright-managed `vite --mode e2e`.
**Full run:** `npx playwright test --project=ui-desktop --project=ui-mobile --workers=1 --retries=1 --reporter=json,line` — 102 tests (37.9 min).

## Verdict: PASS with flakes
98 passed first time or on retry, 3 flaky (passed on retry), 1 failed (INT-09, test defect: asserted the composer was disabled after "Pause and switch", but Practice starts immediately; fixed, then 3/3 green isolated).
Flaky: AUTH-02 (cold-server `page.goto` 30 s timeout), INT-05 (session rows read before write landed), WF-01 (first answer rejected once and restored into the composer; screenshot showed four "Your session is ready." bubbles).
Targeted reruns on the final code: HDR-07 ×5 5/5, HDR-04/HDR-09/HDR-10/MOD-03 4/4, INT-09 ×3 3/3.

## Findings (all three from part a are fixed)
| ID | Sev | Scenario | Fix | Proof |
|---|---|---|---|---|
| UIF-0001 | P2 | HDR-04/HDR-09 | `useFocusTrap`: topmost-only trap plus deferred focus reclaim (card stage stole focus) | HDR-09 red against old hook (2/2), green after; unit tests added |
| UIF-0002 | P2 | HDR-07 | `AuthContext`: ignore remote settings echoes while a local write is pending/just settled | unit test red (persisted `false`), green after |
| UIF-0003 | P3 | HDR-10 | Notification on every ended activity, mode-neutral copy in 4 locales | HDR-10 red (0 entries), green after |

## Observations for the owner (not yet findings)
- Starting Practice from the Daily Brief shows "Your session is ready." twice, every time. Mock or product? The mock returns the same text, so this needs a look at the real start response.
- First test of each Playwright run often fails `page.goto` at 30 s while Vite warms up. Config change (webServer readiness) needs approval.

## Not run
Phase 4 (locale/theme/a11y/visual matrix), WebKit, English-stage Skip/Start.
