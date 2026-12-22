Feature ID: WF-02 / WF-06 / WF-11 (PRC-01, CRD-10 text-only natural set end)

Behavior change: When a `/transcript` response carries `activityProgress.complete` and there is no live voice session, `useConversation` now dispatches `END_SESSION` so the active text session closes and the Session Summary card can take the stage. Previously the set ended the activity (`onSetComplete`) but left the text session active, so the summary card never appeared for text-only Practice/Study sets.

Files changed:
- src/hooks/useConversation.ts — dispatch `END_SESSION` on `activityProgress.complete` when `voiceSessionRef.current` is null
- src/hooks/__tests__/useConversation.test.tsx — added unit regression test "closes a text-only session when the server marks the set complete"

Tests added/updated:
- src/hooks/__tests__/useConversation.test.tsx: 1 new test (95 total in file, all pass)

Red evidence:
- Unit: `npx vitest run src/hooks/__tests__/useConversation.test.tsx -t "closes a text-only session"` failed before the fix — `expect(mockDispatch).toHaveBeenCalledWith({ type: 'END_SESSION' })` received no such call (log: `tests/ui-agent/results/phase2/unit-text-only-red.log`).
- UI: `tests/ui-agent/results/phase2/workflows-batch1.log` — WF-06 and WF-11 failed at `session-summary-card` / summary fields not visible after completing a text-only set before this fix.

Green evidence:
- `npx vitest run src/hooks/__tests__/useConversation.test.tsx` → 95 passed.
- Playwright workflows suite (temp config `tests/ui-agent/results/phase2/playwright.ui.config.ts`, `E2E_BASE_URL=http://localhost:3000`, `--workers=1`): `tests/ui-agent/specs/workflows` → 8 passed (3.8m), log `tests/ui-agent/results/phase2/workflows-all.log`.

Coverage delta: +1 unit regression test; no new dependencies.
Risk / rollback: Low — localized to the terminal set-complete branch in `useConversation`; voice sessions still rely on their existing stop path because the dispatch is gated on `!voiceSessionRef.current`. Rollback = revert this commit.
Docs updated: none required (no schema/API/contract change; workflow specs and run report land in following commits).
