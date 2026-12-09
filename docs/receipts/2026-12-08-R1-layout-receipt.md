# R1 change receipt — layout key semantics, per-device model, CAS write (iteration 38 remediation)

Date: 2026-12-08
Commit: `4823132` (local `dev`, not pushed). Stacked below R0 (`b054a66`, `36cf12c`, `14488f9`).
Feature ID: F-19 workspace card system, PR-1 layout persistence (remediation R1). Not yet merged.
Plan: `docs/plans/ImmiGO_Iteration_38_Remediation_Plan.md` §2 R1; design `docs/plans/ImmiGO_Workspace_Layout_Learning_Controls_Build_Plan_FINAL.md` §3.4–3.5.

## Behavior change
- Panel keys are positive `left.open` / `right.open`, desktop only. `App` passes `isCollapsed={!isOpen('left.open')}`, which fixes the inverted collapse (D-2). Focus closes both panels in one patch.
- Layout is `{ v:1, desktop, mobile }`. The hook reads and writes only `layout[deviceClass]`. Defaults merge per key at read time and are never stored. Unknown keys and non-booleans are dropped on read and write; mobile has no `*.open` keys.
- One parser, `parseWorkspaceLayout`, accepts an object or a string and never throws. Used by the hook, the service, and the settings row mapper (D-5).
- `UserSettingsService.patchWorkspaceLayout(supabase, userId, deviceClass, patch, seenRev)` is a compare-and-swap on `workspace_layout_rev`. Zero updated rows is a conflict: re-read, re-merge, up to 3 retries. A missing row is deferred and never inserted. The result kind is `ok | missing | too_large | failed | noop`, and it never throws.
- The cache is per user (`immigo.layout.v1:{userId}`). An account change discards pending writes, and the previous account's layout is never shown (D-6). The failure flag is scoped to the account.
- Height bucket is read once per mount. Buckets are `tall | short | veryShort` (the dead `'mobile'` return is removed). Desktop under 560 px closes Performance and Recommended Next Step (part of D-8).

Files: `src/utils/layout.ts`, `src/services/userSettingsService.ts`, `src/hooks/useWorkspaceLayout.ts`, `src/App.tsx`, `src/utils/__tests__/layout.test.ts`, `src/services/__tests__/userSettingsService.layout.test.ts` (new), `src/hooks/__tests__/useWorkspaceLayout.test.tsx` (new).

## Tests
- Red: on unmodified `dev`, the three test files ran 49 tests; 40 failed and 9 passed. The 9 passing tests characterize behavior that already held (for example, `settingsToRow` already excludes the layout columns).
- Green: 63 of 63 in the four focused files after the change.
- Changed existing test: `src/utils/__tests__/layout.test.ts` kept its four §3.5 cases. `left.collapsed`/`right.collapsed` expectations became `left.open`/`right.open`. The `'mobile'` height bucket case became a mobile `short` case, and a desktop `veryShort` case was added. These were green before and are green now.
- Changed while writing (before the first green): one of my own new expectations. A mobile patch containing only `left.open` now correctly returns `noop` without a request.

## Verification
Full gates from the clean clone are in `docs/receipts/2026-12-08-R0-remediation-receipt.md`, which covers the tree that includes this commit. All were green: lint, typecheck, build, governance, full vitest (with the database up), `db:verify`, `docs:db:check`, and integration.

## Deviations from the plan (not done)
1. Step 8: no `ResizeObserver` measurement of the panel region. The bucket uses the `visualViewport` height, read once per mount.
2. No App-level first-paint test. Default-open and Focus behavior are covered at hook level only.
3. The 4 KB payload guard is effectively unreachable, because the key allowlist keeps payloads small. The service checks it, but no test drives the `too_large` path in the service. The hook's handling of `too_large` is tested with a mock.
4. No `AuthContext` change and no test of the realtime channel. Realtime updates reach the hook through the existing `userSettings` path; the hook's merge is tested.
5. `seenRev` is used for diagnostic logging only. Each attempt merges against a fresh read.
6. The lock file is not part of this commit (it is in R0).
7. Not verified in a browser. Playwright is R3/R4 scope.

## Risk / rollback
Layout reads fall back to defaults on any parse failure, and writes that fail keep the local value. Rollback is `git revert 4823132`. The migration is unchanged (it predates this work) and is not rolled back by this revert.

## Docs updated
This receipt. `features.json` and the ADR were updated in R0 and do not yet describe R1 as verified: the ADR's verification table marks R1 items as "pending merge".
