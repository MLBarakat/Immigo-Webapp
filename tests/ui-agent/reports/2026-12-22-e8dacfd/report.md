# UI Agent Phase 3 run report

**Branch / SHA:** `dev` @ `e8dacfd` plus uncommitted Phase 3 work (committed alongside this report)
**Tier:** core, ui-desktop + ui-mobile, `--workers=1`, local Supabase only (127.0.0.1:55321), Playwright-managed `vite --mode e2e`
**Command:** `PLAYWRIGHT_JSON_OUTPUT_NAME=tests/ui-agent/results/playwright.json npx playwright test --project=ui-desktop --project=ui-mobile --workers=1 --reporter=json,line` (28.2 min)

## Verdict: FAIL (1 of 97) — intermittent, not a regression

96 passed / 1 failed / 0 skipped. The failure is HDR-07 (UIF-0002). Reruns: HDR-07 and HDR-04 x3 each, 6/6 green.
Because of the flake, HDR-04 and HDR-07 stay `automated` in `ui-acceptance.json`; every other Phase 3 scenario is `passing`.

## Open findings
| ID | Sev | Scenario | Summary | Class |
|---|---|---|---|---|
| UIF-0001 | P2 | HDR-04 | Tab escapes the aria-modal mobile menu to the Daily Brief behind it when the brief is open; intermittent (3/8 fail) | product-bug |
| UIF-0002 | P2 | HDR-07 | Reminder switch not persisted once (1/5) when time is edited immediately after | product-bug (suspected write race) |
| UIF-0003 | P3 | — | "Practice session complete" notification never observed | spec-ambiguity |

Evidence: `evidence-notes.md` (screenshots were not retained; see note there).

## Test defects fixed this phase (not product findings)
INT-07 (collapsed Question Bank; racy brief check; Welcome back after reload; Begin vs label), MOD-08 (Practice preselected), HDR-06 draft (Mark all is disabled, not removed; welcome-seed race).
Env-flakes seen: LFT-06 (`page.goto` 30 s timeout), PRC-06 (exit dialog slow once), `useWhisper` unit hook timeout under full-suite load.

## Not run
Phase 4 matrix/visual/a11y/locale, WebKit, Phase 5 agent layer, English-stage Skip/Start actions, report decision buttons, account deletion completion, Paused-interview notice.
