Feature IDs: F-05 (civics content freshness), F-11 (account deletion), F-14 (database RLS), F-15 (security and privacy boundaries) — post-Phase 6 hardening from the independent test-strategy audit.

Behavior changes: none in product code. Tests, registry and docs only. One CI hygiene change with Phase 6 CI approval: `.github/workflows/e2e.yml` pins the Supabase CLI to 2.122.0 like the other workflows (it used `latest`).

New tests:
- `amplify/functions/transcript/__tests__/civics-dynamic-answers-freshness.test.ts`: `asOf` must be valid, not in the future and at most 90 days old (fails from 2027-02-26 unless the data is refreshed); all 50 states have the fields the engine reads; with `RELEASE_CHECK=1` the data must not be an initial draft (fails today, by design).
- `tests/integration/rls.crossUser.test.ts`: signed in as user A, none of the 14 learner-owned tables lets A read, update, delete or insert user B's rows. Tables are discovered from the schema and seeded by type, so a new table that cannot be seeded fails the test. Sensitivity checked: with RLS disabled on `user_settings` in a rolled-back transaction, the same probe sees B's row.
- PRV-01 `tests/ui-agent/specs/features/privacy/account-deletion-real.spec.ts`: the real `deleteAccount` handler against local Supabase for a richly seeded learner; zero rows in every `user_id` table afterwards, auth user gone and cannot sign in, an invalid token deletes nothing.
- LGL-01 `tests/ui-agent/specs/features/legal/disclaimer.spec.ts`: footer disclaimer visible and inside the viewport in en-US, es-ES, fr-FR and ar-SA on the workspace, mode picker and (English) practice; sign-up shows unchecked consent with Terms and Privacy links.
- FST-01 contract test in `recommendation-fullstack.spec.ts`: no field in the mock's plan is absent from the real handler's plan.

Registry and docs: `ui-acceptance.json` (PRV-01, LGL-01 passing), `docs/features.json` and `docs/FEATURES.md` mappings, `tests/ui-agent/README.md` ("Which suite owns what"), findings UIF-0017, UIF-0018, UIF-0019 in `tests/ui-agent/reports/2026-12-23-phase6/findings.json`.

Audit claims checked and not confirmed: a scan found no tautological assertions and no test file without an assertion; the roughly 350 `toBeTruthy`/`toBeDefined` hits are mostly on `getBy*` queries (which throw when the element is missing), and none are `queryBy…toBeTruthy`.

Green evidence (local Supabase only): freshness test 2 passed 1 skipped (release gate red when enabled); RLS test passed; PRV-01 passed; LGL-01 5 of 5; FST-01 3 of 3 plus the invalid-token test; `typecheck:test`, `verify:governance` and `check-ui-traceability --phase 6` OK.
Not run: full Chromium tier, full `npm run verify`, WebKit tier after these additions.
Open: UIF-0017, UIF-0018, UIF-0019; the items in the audit that need approval or external systems (see the final report).
