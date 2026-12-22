Feature ID: F-10 (Accessibility and responsive layout), F-12 (Notifications), F-11 (Account settings), F-19 (cards) — Phase 3 UI coverage, plus the previously uncommitted product wiring listed below.

Behavior change (product, `src/`): these were in the working tree uncommitted when this phase resumed. They are reported here so the owner can accept or reject each (see "Owner decisions").
- `Header.tsx` / `App.tsx`: desktop header gains Help & Support and Invite buttons (desktop previously had no way to reach those modals) and the notifications bell inside the desktop nav; mobile header gets the same handlers.
- `AccountSettingsPage.tsx` / `App.tsx`: optional `onOpenSubscription`; a "Manage Subscription" button on the profile view.
- `App.tsx`: the daily-report viewer's Print button now calls `printReport` (it was an empty function).
- `useConversation.ts`: if the microphone cannot be acquired when voice mode starts, voice mode is left (`END_SESSION`) so the text composer is not left disabled.

Files changed:
- Specs: `tests/ui-agent/specs/features/{auth,cards,center,header,interview,left,mobile,practice,right,settings}/*.spec.ts` (31 Phase 3 scenarios), new `features/resilience/resilience.spec.ts` (RES-01/02), new `features/header/notifications.spec.ts` (HDR-06/07/08), new `features/center/composer.spec.ts` (CTR-13/14/15).
- Harness: `fixtures/apiMocks.ts`, `fixtures/uiActions.ts` (`startPracticeMode`/`startStandardInterview` press Begin when the mode is already selected), `seed/seedPersona.ts`, `seed/engineExpectationCli.ts`.
- Registry/docs: `tests/ui-agent/ui-acceptance.json` (+6 scenarios; Phase 3 statuses), `tests/ui-agent/README.md` (rewritten), `docs/features.json` + `docs/FEATURES.md` (F-10 tests += `Header.test.tsx`), report `tests/ui-agent/reports/2026-12-22-e8dacfd/`.
- Unit tests: new `src/components/__tests__/Header.test.tsx`; `AccountSettingsPage.test.tsx` (+2, explicit `cleanup`); `useConversation.test.tsx` (+1).

Red evidence: NOT yet captured for the unit tests above. The product changes pre-date these tests, so they were written green-first; a revert-and-fail demonstration (stash `src/` changes, show the 4 tests fail) was not run because a long Playwright run was using the same tree. Listed under "Not run".
Spec red→green that did happen: INT-07 failed 3 different ways (collapsed section, racy brief check, preselected mode) before passing; MOD-08 failed on the preselected mode and passed after the helper fix; HDR-06 failed on "Mark all" semantics; NOT-04 (session-complete notification) could not be made to pass and was withheld (UIF-0003).

Green evidence (commands actually run, local Supabase only):
- Full `ui-desktop`+`ui-mobile` run, Playwright-managed server: 96 passed, 1 failed (HDR-07), 0 skipped, 28.2 min → `tests/ui-agent/results/phase3/full-run-3.log`.
- Repeat of HDR-07 and HDR-04 ×3 each: 6/6 passed.
- `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase 3` → OK (107 scenarios).
- `npx vitest run` Header + AccountSettingsPage + useConversation → green.
- `npm run verify`: first run failed on `useWhisper.test.tsx` hook timeout (passes alone, 15/15; env-flake under load); second failed on an unused import in my Header test (fixed); third run (`tests/ui-agent/results/phase3/verify-3.log`): exit 0 — governance (234 test mappings), db checks, lint, typecheck:test, coverage, perf, build; 189 test files passed, 1 skipped.

Open findings: UIF-0001 (HDR-04, P2), UIF-0002 (HDR-07, P2), UIF-0003 (spec-ambiguity, P3). Details and evidence: `tests/ui-agent/reports/2026-12-22-e8dacfd/`.

Owner decisions: see the Phase 3 report message.

Not run: Phase 4+ tiers, WebKit, English-stage Skip/Start, interview report decision, account-deletion completion, Paused-interview notice, revert-red demo for the new unit tests.

Risk / rollback: Medium for the `src/` wiring (shared Header/App); revert the commit. No schema, auth, API-contract, dependency, CI or config change.
