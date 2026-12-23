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

---

## Part b (2026-12-23): owner decisions implemented

Owner decisions received: keep the uncommitted product changes; topmost-only focus trap; Session complete notification on every ended activity; fix the reminder write race; add account deletion spec; proceed.

Feature IDs: F-10 (focus trap), F-08 (settings write path), F-12 (notifications), F-11 (account deletion spec only).

Behavior changes (`src/`):
- `src/hooks/useFocusTrap.ts`: module-level trap stack so only the topmost open modal handles Tab; a deferred (one tick) focus-reclaim when focus lands outside the topmost trap (root cause of UIF-0001: `CardStage` focuses its heading when its card changes while a modal is open). A close handler that focuses its trigger and then deactivates the trap is not undone.
- `src/context/AuthContext.tsx`: remote settings snapshots (realtime row events, `USER_UPDATED` metadata) are ignored while a local settings write is pending and for 1.5 s after it settles (UIF-0002: a stale echo flipped `notifications_enabled` back, the next patch persisted it).
- `src/App.tsx` + `src/i18n/locales/{en-US,es-ES,fr-FR,ar-SA}/common.json`: one device-local notification per ended learning activity (deduped by activity id, any mode, any outcome); copy is now mode-neutral ("Session complete" / "Your session has ended. Open the summary or report to see what to work on next."). The old voice-session-only effect and the `{{count}}` body are removed (UIF-0003).

Tests added:
- Unit: `useFocusTrap.test.tsx` (6), `AuthContext.test.tsx` (+1 stale-echo race).
- Playwright: HDR-09 (menu reclaims stolen focus), HDR-10 (Session complete per ended activity, survives reload), MOD-03 (account deletion: failed attempt stays signed in and retryable, successful attempt shows goodbye page, removes auth user and rows, rejects old credentials; the hosted Lambda is stood in for by a local-service-key delete behind the `{deleted:true}` contract), INT-08 (report decision: Back saves nothing, Save is final, saved choice replaces the buttons), INT-09 (Pause and switch notice, Resume, Dismiss).

Red evidence:
- HDR-09 against the old hook: failed 2/2 (`tests/ui-agent/results/phase3/hdr09-red.log`); green after the fix.
- HDR-10 before the change: 0 entries, expected 1 (`hdr10-red.log`); green after.
- AuthContext stale-echo test before the fix: persisted `notifications_enabled: false`; green after.
- `useFocusTrap` reclaim/stack tests: 2 failed before implementation; two further defects in my first implementation (register-before-focus; reclaim must be deferred) were caught by existing HelpPopover tests and fixed.

Green evidence:
- Full `ui-desktop`+`ui-mobile` run, `--retries=1`: 98 passed first time or on retry, 3 flaky (AUTH-02 cold-server goto timeout, INT-05, WF-01), 1 failed (INT-09, test defect, fixed and then 3/3). 37.9 min.
- HDR-07 ×5: 5/5 (was 1 failure in 5 before the fix). HDR-04/HDR-09/HDR-10/MOD-03: 4/4.
- `npm run verify` (verify-4.log): exit 0, 190 test files passed.
- `check-ui-traceability --phase 3`: OK (111 scenarios, 0 duplicate IDs; all Phase 3 `passing`).

Registry mistakes made and corrected: I added a second `MOD-09` entry (the ID already existed) and earlier `CTR-11`; both were caught and fixed. The deletion spec now carries the planned `MOD-03`.

Open observations: duplicate "Your session is ready." bubble on every Practice start from the Daily Brief (mock or product unknown); first Playwright test of each run often hits a 30 s `page.goto` timeout while Vite warms up (webServer config change needs approval).

Not run: English-stage Skip/Start (needs faked server stage machine), Phase 4 specs, WebKit.
