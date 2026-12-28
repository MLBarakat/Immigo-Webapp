# Receipt — Phase 6 pilot: pixel-identical card surface token migration

**Date:** 2026-12-27
**Branch:** `dev` (local only; not pushed)
**Plan items:** §5.5 step 2 (card shell migration), §10.3 (pilot real UI change end-to-end), §19.1 Q10/Q14
**Feature ID:** F-19 Workspace Card System (protected; no behavior change)

## Behavior change

None visible. `CardFrame` now uses semantic surface/text tokens for three roles whose values are identical to the classes they replace, in both themes:

| Role | Before | After | Light | Dark |
|---|---|---|---|---|
| Card background | `bg-star-white dark:bg-gray-800` | `bg-surface-raised` | `#FFFFFF` | `#1F2937` |
| Subtitle text | `text-immigo-gray-600 dark:text-gray-300` | `text-text-secondary` | `#4B5563` | `#D1D5DB` |
| Dismiss (X) icon | `text-immigo-gray-500 dark:text-gray-400` | `text-text-muted` | `#646B78` | `#9CA3AF` |

No size, spacing, layout, copy, icon, focus, state or accessibility-tree change. This is the Phase 6 pilot change: it went through the new `ui-spec-conformance` playbook and the UI receipt additions.

## Files changed

- `src/components/cards/CardFrame.tsx` — three class swaps; the removed `dark:` variants were redundant with the flipping brand variables.
- `src/components/cards/__tests__/CardFrame.test.tsx` — one assertion that named the old implementation class (`bg-star-white`) now names the semantic class (`bg-surface-raised`). It still asserts the card surface class; nothing is weakened or skipped.
- `tests/governance/ui-token-baseline.json` — `dark` 859 → 856, `palette` 833 → 830 (counts may only fall).
- `docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Tests added/updated

No new test file. Red evidence comes from lowering the existing ratchet baseline below the current counts; green comes from the migration. Existing card unit and Playwright suites protect the rendered behavior.

## Red evidence (test failed before)

`npx vitest run tests/governance/ui-token-ratchet.test.ts` with the lowered baseline, before touching `CardFrame`:

```
FAIL palette count does not exceed the baseline (830)
AssertionError: palette: 833 exceeds baseline 830 … expected 833 to be less than or equal to 830
FAIL dark count does not exceed the baseline (856)
AssertionError: dark: 859 exceeds baseline 856 … expected 859 to be less than or equal to 856
Tests  2 failed | 5 passed (7)
```

## Green evidence (commands + result)

- `npx vitest run tests/governance/ui-token-ratchet.test.ts` → 7 passed.
- `npx vitest run src/components/cards/__tests__` → 13 files / 113 tests passed.
- Playwright `CRD-02` card stage (P05 Welcome Back card fits at 1280×720 and 390×844, `--project=ui-desktop`, local Supabase + dev server 3000) → 1 passed (3.6 m).
- The full card Playwright suite (54 tests) was started twice and did not finish: the first run hit the 10-minute command limit, the second was still at test 6 of 54 after about 25 minutes and its runner was killed on a tool restart. It is not reported as passed. Each of these tests takes 2–4 minutes because it re-seeds a persona, so a full run would take about three hours.

## Final verification

- `npm run verify` → **pass** (exit 0). Governance: `UI lint ratchet OK (189 files; jsx-a11y rules 7; buttonNoType 50/50; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 23/23)`; `db:verify` and `docs:db:check` pass; lint and typecheck pass; unit/integration coverage `216 passed | 1 skipped` (217 files, 430 s); perf `computePlan p95 ≤ 50 ms` pass (1.5 s); build pass (22.8 s).

## Pixel proof (before/after)

Host Chromium 1440×900 and 390×844, fixed clock, animations and marquee disabled. Before = `CardFrame` reverted by a temporary stash; after = migrated file. Screenshots are in `test-results/phase6-pilot/` (not committed; the folder is tool output).

| Screenshot | Differing pixels | Max channel delta |
|---|---|---|
| `brief-en-light` | 31 / 521,014 | 2 |
| `brief-en-dark` | 0 | 0 |
| `brief-ar-light` | 0 | 0 |
| `brief-ar-dark` | 21 / 521,014 | 2 |
| `brief-phone-en-light` | 0 | 0 |
| `brief-phone-en-dark` | 0 | 0 |
| `brief-phone-ar-light` | 0 | 0 |
| `brief-phone-ar-dark` | 0 | 0 |
| `resume-light` / `resume-dark` | 0 / 0 | 0 |
| `welcome-light` / `welcome-dark` | 0 / 13 | 0 / 1 |

No pixel anywhere differs by more than 2/255. A repeat run of the same code differs by up to 1/255 (`brief-ar-dark` 1 pixel), so the residual differences are font anti-aliasing noise, not a color change. A real color change would be a delta of about 35 on every glyph pixel. Computed styles of the card background, subtitle and dismiss button were identical before and after (`rgb(31, 41, 55)`, `rgb(209, 213, 219)`, `rgb(156, 163, 175)` in the captured theme).

The committed visual baselines (`VIS-01`) could not run: they require the pinned Playwright Docker image (`PW_VISUAL_WS`), and starting Docker is not allowed for this run.

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-CARD-01` v1 (Approved, reviewed 2026-12-27); `UI-GEO-01` (Approved); `UI-VISUAL-01` (Draft).
- **Change class:** C1 (conformance) — token conformance with no visible change.
- **Component contracts followed:** `docs/ui-spec/specs/card-system.md`, `docs/ui-spec/specs/primitives.md`.
- **Components reused:** `CardFrame`, `bg-surface-raised` / `text-text-secondary` / `text-text-muted` token utilities from `src/styles/tokens.json`. No new component, variant or token.
- **Scenario IDs:** CRD-01, CRD-02, CRD-26 to CRD-45 (card layout and geometry), card unit suites.
- **Viewports / themes / locales run:** 1440×900 and 390×844; light and dark; `en-US` and `ar-SA` for the Brief; light and dark for the Welcome Back and Resume captures.
- **Before / after screenshots:** `test-results/phase6-pilot/before` and `.../after` (not committed); table above.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** no accessibility-tree change; the same elements, roles, labels and focus order. No axe run for this unit (nothing in the tree changed).
- **Manual a11y results:** none; not applicable to a color-token swap with rendered equality.
- **Ratchet deltas:** token `dark` 859 → 856, `palette` 833 → 830; UI lint ratchet unchanged (50/1/23 and the 7 jsx-a11y counts).
- **Deviations and approved exceptions:** none.
- **Untested combinations:** Firefox and WebKit; the Docker-rendered `VIS-01` baselines; high-contrast / forced-colors mode.

## Coverage delta

None. No production logic or test coverage changed.

## Risk / rollback

Low. If the tokens were wrong, the card surface, subtitle or X icon color would shift in one theme; the pixel proof shows they do not. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Phase 6 exit criteria (§10.3)

| Criterion | Status |
|---|---|
| Playbook merged | Met (`51cf59d`) |
| `check-agent-docs.mjs` verifies the addendum and the skill | Met (`51cf59d`, `npm run verify:governance`) |
| One real UI change completed end-to-end with the new receipt as a pilot | Met by this unit (C1, pixel-identical) |

## §16 consistency coverage report

The full table with layer ticks per surface group is in `docs/ui-spec/PROGRESS.md` (section "§16 consistency coverage report", 2026-12-27). Short form: the card system has layers 1, 2, 3 and 5 and lacks layer 4 (visual baselines need the pinned Docker image). Contracts 2–4 have layers 1 (partial), 2 and 5 (Draft) and lack layers 3 and 4. So no target surface group has all five layers yet.
