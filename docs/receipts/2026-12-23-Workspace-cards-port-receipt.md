# Change receipt: workspace-cards port (batches 2 to 6) and retirement

Owner approval: "You can go ahead and retire the overlapping legacy E2E specs" and "yes" (port the unmatched cases, then retire).

## Added UI-tier specs (local Supabase, desktop; all green when first run, except the noted fixes)
| Spec | Scenarios | Legacy cases covered |
|---|---|---|
| `features/interview/report-decisions.spec.ts` (batch 1, receipt 2026-12-23-Workspace-cards-port-batch1) | INT-10..15 | E10, E11, E12, E14, E15, E22 |
| `features/interview/unfinished-card.spec.ts` | INT-16..19 | E5, E8, E21 Cancel, PRC-06 Interview paused and reload resume |
| `features/cards/daily-brief-lifecycle.spec.ts` | CRD-16..21 | E1, E2, E3, E4, E19, E20, CRD-05 same-day |
| `features/summary/practice-summary-exit.spec.ts` | CRD-22..25 | E-P1, E-P3, CTR-12, PRC-06 next-day interruption |
| `features/cards/card-layout.spec.ts` | CRD-26..35 | E16, E17, E18, E24, E-D3, E-A2 (zoom and layering) |
| `features/center/chat-persistence.spec.ts` | CTR-16 | E-E1 |

Zero-loss assertions added to existing UI tests: INT-02 (no stored marker message, link on the feedback bubble: E9), INT-14 (no second sessionStart after Finish for now: E12), CRD-12 (today's progress total: E-P2), AUTH-05 (no resume or summary card, brief free of the old account's text).

## Fixes made while porting
- INT-12: the app retries a failed start, so the forced failure now holds until Try again (assertion unchanged).
- CRD-19: dropped my own extra `brief-priorities` absence check (not in the legacy case; priorities come from local data).
- CRD-21: activities live in `learning_activities`; one session row per account-day is reused.
- CRD-27/28: `seedInterview` ignored the `uiLocale` and `uiTheme` options (hard-coded en-US). It now honours them, so Arabic P07 and P08 can be tested. Default behaviour is unchanged.
- LAY (CRD-26..35) assertion for the Arabic title uses the eyebrow text that the plan-driven Brief actually shows.

## Retired from `tests/e2e/workspace-cards.spec.ts` (40 tests)
E1, E2, E3, E4, E5, E6, E7, E8, E9, E10, E11, E12 (4 cases), E13, E14, E15, E16, E17, E18, E19, E20, E21, E22, E23, E24, E-D3, E-D4c, E-P1, E-P2, E-P3, E-P4, PRC-06 (practice and study loop, Interview, next-day), CTR-12, CRD-05, AUTH-05, E-E1. Equivalents: the table above, plus INT-01..09, CRD-03..15, CTR-12 area and AUTH-05 already in the UI tier.

## Kept (4 tests)
E-B1 (analytics matrix), E-A1 (left panel order and computed visual states), E-A2 (panel scrollers and document height), E-A3 (centred card surfaces). These assert computed styles and screenshots that are brittle at the UI tier. The four still pass on `--project=chromium`.

## Checks
- Run: 50 of 50 passed on ui-desktop (interview, cards, summary, chat-persistence and auth folders, retries=1, none needed); the 4 kept legacy tests pass on chromium. `typecheck:test`, `verify:governance` (257 mappings) and `check-ui-traceability --phase 6` pass.
- No test skipped, loosened or copied from production logic. Registry: `ui-acceptance.json` (25 new scenarios), `docs/features.json`, `docs/FEATURES.md`, `docs/TESTING.md`, `tests/ui-agent/README.md`.
- Risk: low. Test-only plus one seed-helper option fix.
