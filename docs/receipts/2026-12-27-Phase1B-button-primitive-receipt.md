# Receipt — Phase 1B `Button` primitive and `CardActionGrid` migration

**Date:** 2026-12-27
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-01 (shared primitives), §19.1 Q14 (primitives approved), Phase 1B

## Feature ID

F-19 Workspace Card System (protected; no behavior change).

## Behavior change

None visible. Adds the shared `Button` primitive (`src/components/ui/Button.tsx`) with required `type`, variants `primary | secondary | tertiary | destructive`, sizes `md | lg` (both ≥44 px), native disabled, busy state (`aria-busy` + decorative spinner) and forwarded ref/attributes. `CardActionGrid` renders `Button` with the exact same class token set, DOM order (`span.min-w-0` label, then spinner) and props, so card actions are pixel-identical.

## Files changed

- `src/components/ui/Button.tsx` (new)
- `src/components/ui/__tests__/Button.test.tsx` (new, 12 tests)
- `src/components/cards/CardActionGrid.tsx` (migrated to `Button`; local recipe removed)
- `docs/ui-spec/specs/primitives.md` (new, Draft; `Button` contract)
- `docs/ui-spec/specs/README.md` (contract index row 8)
- `docs/ui-spec/specs/card-system.md` (`CardActionGrid` uses `Button`)
- `docs/ui-spec/05-accessibility-contract.md` (`Button` keyboard row; `CardActionGrid` note)
- `docs/ui-spec/decisions/ui-decision-log.md` (2026-12-27 decision entry)
- `docs/ui-spec/README.md` (file map)
- `docs/ui-spec/04-component-catalogue.md` (generated; 99 files, 16 shared / 78 feature-local / 5 private; `Button.tsx` row)
- `docs/ui-spec/06-traceability-index.md` (generated)
- `tests/governance/card-action-ratchet.test.ts` (`CardActionGrid.tsx` baseline 1 → 0)
- `docs/ui-spec/PROGRESS.md`

## Tests added/updated

- `src/components/ui/__tests__/Button.test.tsx`: 12 tests — native button with required `type`, variants/sizes, disabled, busy (`aria-busy`, spinner, no click), ref forwarding, extra attributes.
- `CardActionGrid.test.tsx` (3) and `CardActionConformance.test.tsx` (22) unchanged and green.
- `tests/governance/card-action-ratchet.test.ts` (4) green with the lowered baseline.

## Red evidence (test failed before)

Previous session recorded the `Button` unit tests red before implementation (12 tests). Focused run on 2026-12-27 after resume: `npx vitest run src/components/ui/__tests__/Button.test.tsx src/components/cards/__tests__/CardActionGrid.test.tsx tests/governance/card-action-ratchet.test.ts` → 3 files, 19 tests passed.

## Green evidence (commands + result)

- `npx vitest run src/components/ui/__tests__/Button.test.tsx src/components/cards/__tests__/CardActionGrid.test.tsx tests/governance/card-action-ratchet.test.ts` → 3 files, 19 passed.
- `npm run verify:governance` → exit 0 (tokens, catalogue, traceability, feature registry, skipped tests, agent docs; 8 governance files, 43 tests passed).
- Playwright `tests/ui-agent/specs/features/cards/card-action-geometry.spec.ts` on `ui-desktop` against local dev (`E2E_BASE_URL=http://localhost:3000`, `.env.e2e` sourced) → **21 passed (6.1m)**; confirms `CRD-36`–`CRD-45` geometry unchanged.
- Full `npm run verify`: see the final verification in `docs/ui-spec/PROGRESS.md` (run after commit).

## Coverage delta

`Button.tsx` is covered by its 12 unit tests; no drop expected. Exact coverage in the final `npm run verify` run.

## Risk / rollback

Low. Revert the single commit; `CardActionGrid` returns to its local recipe.

## Docs updated

`docs/ui-spec/specs/primitives.md`, `specs/README.md`, `card-system.md`, `05-accessibility-contract.md`, decision log, README file map, generated catalogue and traceability, `PROGRESS.md`.

## Open items

- `specs/primitives.md` is Draft pending owner review.
- Remaining Phase 1B primitives (`Dialog`, `TextField`/`Select`/`Textarea`, `Chip`, `Spinner`, `InlineError`) are not built yet.
- `Button` `lg` size has no consumer yet; no rendered geometry claimed.
