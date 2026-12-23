Feature IDs: F-01 (auth), F-04 and F-07 (conversation round trip), F-08 and F-11 (settings), F-15 (safety guard), F-09 and F-10 (workspace screens) — retirement of duplicate legacy E2E specs, approved by the owner on 2026-12-23.

Rule applied: a legacy spec is removed only when every test in it has an equivalent assertion in the UI tier. Specs with any case lacking an equivalent are kept. No product code changed.

Retired (removed from the tree with `git rm`; history keeps them):

| Retired spec | Tests | Equivalent now |
|---|---|---|
| `tests/e2e/auth.spec.ts` | unauthenticated visit shows the auth page; valid sign-in works | AUTH-01 (sign-in, session kept across reload), AUTH-04 (sign-out returns to the auth page), anonymous-persona checks in LGL-01 |
| `tests/e2e/settings-persistence.spec.ts` | font size persists across reload | MOD-01 changes font size, asserts the database row, reloads, and asserts the size again (also MOD-09) |
| `tests/e2e/text-roundtrip.spec.ts` | send text, receive assistant response | PRC-01 and the workflow specs send answers through the real UI and assert the reply |
| `tests/e2e/safety.spec.ts` | SAFE-01 refuses a non-local Supabase URL | `tests/ui-agent/specs/smoke/safety.spec.ts` (SAFE-01), the same check; its `--list` target moved from the retired `auth.spec.ts` to `lifecycle.spec.ts` |
| `tests/e2e/workspace-layout-screens.spec.ts` | screenshot captures of first visit, Library tab, Arabic first visit, with header-visible and `lang` checks | VIS-01 baselines (desktop and phone, light, dark, Arabic) and I18N-02 / ONB-04 (translated headers, `lang`) |

Registry changes: `docs/features.json` and `docs/FEATURES.md` map the same features to the UI-tier specs instead; MOD-09 in `ui-acceptance.json` now points to `specs/features/settings/settings.spec.ts`. `tests/ui-agent/README.md` records the ownership table.

Kept on purpose (no full equivalent yet): `workspace-cards.spec.ts` (protected F-19; several cases such as report decisions, continuation retry, double-tap save and two-tab behaviour have no UI-tier twin), `workspace-layout.spec.ts`, `edge-cases.spec.ts` (empty transcript and rapid-click cases), `visual-regression.spec.ts` (auth page has no `ui-visual` baseline), and every voice, soak, chaos, lifecycle, network and performance spec.

Green evidence (local Supabase only): `verify:governance` OK (245 mappings); `check-ui-traceability --phase 6` OK; `typecheck:test` clean; `playwright --project=chromium --list` shows 75 tests in 13 files; SAFE-01, MOD-01 and AUTH-01 on `ui-desktop`: 3 passed.
Not run: the full legacy Chromium suite and the full UI tier after the removal.
