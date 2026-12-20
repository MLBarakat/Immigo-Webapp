Feature ID: CRD-03
Behavior change: useDailyBrief now derives `payload.yesterday` from the previous account-local day's report facts (`last14Days` entry for accountDate−1), so the Daily Brief "yesterday" strip renders. Previously `payload.yesterday` was never set, so `brief-yesterday` was always suppressed.
Files changed:
- src/hooks/useDailyBrief.ts — added `report_facts` to `ProgressReportRecord`, `previousAccountDate` helper, `yesterday` derivation memo, included `yesterday` in payload
- src/hooks/__tests__/useDailyBrief.test.tsx — added CRD-03 regression tests (yesterday set from prior report facts; yesterday undefined when no prior report)
- tests/ui-agent/specs/features/cards/crd.spec.ts — new CRD-03 UI feature spec (P03-struggling, asserts brief-yesterday / brief-priorities / brief-metrics / brief-come-back)
Tests added/updated:
- src/hooks/__tests__/useDailyBrief.test.tsx: 2 new tests (both pass)
- tests/ui-agent/specs/features/cards/crd.spec.ts: CRD-03 UI spec (passes against local stack)
Red evidence: unit test "CRD-03: sets yesterday from the previous day report facts" failed before the src fix (payload.yesterday was undefined); now passes.
Green evidence: `npx vitest run src/hooks/__tests__/useDailyBrief.test.tsx` → 7 passed; `npx tsc --noEmit` → clean; Playwright CRD-03 spec → 1 passed against local Supabase + Vite.
Coverage delta: +2 unit tests, +1 UI spec; no new runtime dependencies.
Risk / rollback: Low — isolated to useDailyBrief payload computation; `payload.yesterday ?? null` in DailyBriefCard safely handles absent/undefined. Rollback = revert the three files.
Docs updated: ui-acceptance.json unchanged (CRD-03 was already `planned`; spec path set to specs/features/cards/crd.spec.ts, status remains `planned` until full phase-2 run flips it to `passing`).
