Feature IDs: F-02 (session/send resilience), F-10 (accessibility and responsive layout, focus handling, reduced motion), F-09 (i18n: new `common:app.sessionExpired`) — Phase 6 CI, WebKit and performance.

Behavior changes (product, `src/`):
- `src/services/apiClient.ts`: a 401 response uses the localized message `common:app.sessionExpired` instead of the server's raw text (UIF-0012, owner-approved). Status code, token handling and API contract are unchanged. `sessionExpired` added to the four `common.json` files.
- `src/hooks/useFocusTrap.ts`: remembers the last pressed button or link so focus returns to it in Safari, which does not focus a button on click (UIF-0014).
- `src/index.css`: `.animate-pulse` is disabled under `prefers-reduced-motion: reduce` (UIF-0016).
- No schema, auth flow, API contract or protected-behaviour change.

Governed files changed with owner approval (CI is in Phase 6 scope): new `.github/workflows/ui-agent.yml` and `ui-agent-nightly.yml`; `e2e.yml` and `e2e-nightly.yml` now run `--project=chromium` because a bare `playwright test` also selects the UI projects; `playwright.config.ts` gained the `ui-webkit` project. No dependency added.

Other files:
- Specs: `features/performance/performance.spec.ts` (PERF-01); RES-04 asserts the session-expired message.
- Registry: INT-04 waived (coveredBy `mock-exam-routing.test.ts`), PERF-01 passing; plan doc row updated.
- Skills: `.agents/skills/ui-test-planning|ui-test-generation|ui-test-healing` and the README index. `.claude/agents/*` and `.mcp.json` stay in the repo (owner decision).
- Report: `tests/ui-agent/reports/2026-12-23-phase6/`; README section "CI, WebKit and performance (Phase 6)".

Red evidence: `apiClient.test.ts` "expired session" failed with `expected 'Invalid JWT' to match /session expired…/`; `useFocusTrap.test.tsx` Safari case failed (focus not restored); HDR-01 failed on `ui-webkit` (`toBeFocused`: inactive); A11Y-04 failed twice in the full run with 4 running `pulse` animations. Each green after its fix.

Green evidence (local Supabase only):
- Chromium full tier: 135 of 136 passed; the one failure (A11Y-04) was fixed and passes 2 of 2 (`tests/ui-agent/results/phase6/full-run-7.log`).
- `npm run verify`: see the closing note in the report (first run had two load timeouts that passed alone, 52 of 52).
- `check-ui-traceability --phase 6` OK; `verify:governance` OK.

Open: UIF-0015 (WebKit tier not green: Chromium-only test setup and load timeouts; Linux CI will tell). Waived: INT-04, PRC-05, UIF-0013.
Not run: workflows on GitHub, Firefox, visual compare after the last CSS rule, exploratory session per workflow, 7-day nightly record.

Addendum (owner decisions applied): `playwright.config.ts` `ui-webkit` has `grepInvert: /CTR-03|CTR-04|CTR-08|MOD-04|MOD-06/` (Chromium-only setup, still run on Chromium). New full-stack scenario FST-01: `tests/ui-agent/seed/recommendationAdapterServer.ts` (production recommendation handler over `node:http`, local Supabase only, refuses non-local URLs), `fixtures/localRecommendationAdapter.ts`, `specs/features/fullstack/recommendation-fullstack.spec.ts`. No product code, dependency, schema, auth or API contract change. Green: FST-01 2 of 2; traceability, typecheck:test and governance pass. Not rerun: full Chromium tier, full verify, WebKit tier.
