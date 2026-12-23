# Change receipt: workspace-cards port, batch 1 (interview report decisions)

- Feature: INT-10 to INT-15 (UI tier), protecting F-19 behaviour covered by legacy E10, E11, E12 (Practice, Study, New), E14, E15 and E22.
- Behaviour: no product change. Ports of legacy cases to `specs/features/interview/report-decisions.spec.ts` on persona P08-interview-done.
- Tests added (7, desktop, local Supabase): Practice and Study decisions with default focus; New interview decision starts a new in_progress exam; failed start keeps the saved decision and Try again starts it with one decision row; question-by-question text; reload does not auto-open and the reopened report shows the saved choice; one report card across desktop and 390 px, Escape closes, marker reopens. The database is the oracle.
- Result: 7 of 7 passed. First run failed INT-12 (the app retries the start, so failing one request was not enough); fixed by failing starts until Try again, assertion not loosened.
- Registry: `ui-acceptance.json` (6 scenarios, passing), `docs/features.json` and `docs/FEATURES.md` map the new spec beside the legacy one. `check-ui-traceability --phase 6` and `verify:governance` pass.
- Legacy spec: not changed. No test deleted, skipped or weakened. Retirement of the matched legacy tests follows after all batches.
- Risk: low; test-only.
