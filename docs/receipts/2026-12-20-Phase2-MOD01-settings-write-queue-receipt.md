Feature ID: MOD-01 (also protects RGT-10)
Behavior change: `updateUserLanguage` now writes through the shared `settingsWriteQueueRef` and merges the newest settings snapshot (`userSettingsRef`) instead of racing concurrent settings writes with a stale closure. Previously a language change issued while a font/theme/audio-device write was in flight could be overwritten by that write (or overwrite it), so MOD-01 could observe `user_settings.language` stuck at `en-US` after selecting Spanish.
Files changed:
- src/context/AuthContext.tsx — serialized `updateUserLanguage` through the settings write queue, optimistic state/ref update, forced language/voice merge, rollback via `userSettingsRef`
- src/context/__tests__/AuthContext.test.tsx — new regression test "serializes a language change behind an in-flight settings write so neither is lost"
Tests added/updated:
- src/context/__tests__/AuthContext.test.tsx: 1 new test (9 total in file, all pass)
- tests/ui-agent/specs/features/settings/settings.spec.ts: MOD-01 (passed 2 consecutive runs after fix)
Red evidence: before the fix, the new unit test failed with `expected [font write] to have a length of 1 but got 2` — the language upsert ran immediately while the font upsert was still pending. MOD-01 also failed once on the full UI spec: html lang switched to `es-ES` but `user_settings.language` stayed `en-US` (`tests/ui-agent/specs/features/settings/settings.spec.ts:91`).
Green evidence: `npx vitest run src/context/__tests__/AuthContext.test.tsx` → 9 passed; `npx tsc --noEmit` → clean; Playwright `--grep "MOD-01|RGT-10" --repeat-each=2` → 4 passed against local Supabase + Vite.
Coverage delta: +1 unit regression test; no new dependencies.
Risk / rollback: Low — localized to `updateUserLanguage`; queue serialization matches `updateUserSettings`. Rollback = revert AuthContext.tsx and the added test.
Docs updated: none required (no schema/API/feature-status change beyond documented Phase 2 registry updates).
