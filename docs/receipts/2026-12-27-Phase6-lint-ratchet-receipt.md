# Receipt — Phase 6 lint additions and ratchet (N-09)

**Date:** 2026-12-27
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 (`jsx-a11y`, `button-has-type`, banned patterns), §19.1 Q14 (approved `eslint-plugin-jsx-a11y` devDependency)

## Feature ID

n/a (lint and governance; supports all UI features).

## Behavior change

None user-visible. Adds the approved `eslint-plugin-jsx-a11y` devDependency, enables the jsx-a11y recommended rules that pass today in `eslint.config.js`, and adds a governance ratchet script for the rules and patterns that still have existing violations.

## Files changed

- `package.json`, `package-lock.json` — devDependency `eslint-plugin-jsx-a11y` (owner-approved in Q14); `verify:governance` now runs `node scripts/check-ui-lint-ratchet.mjs`.
- `eslint.config.js` — jsx-a11y plugin and `flatConfigs.recommended` rules. The 27 rules with no current violations are enforced by `npm run lint` (`--max-warnings 0`). The 7 rules with existing violations are `off` here and tracked by the ratchet script.
- `eslint.a11y.config.js` (new) — the same config with all recommended jsx-a11y rules enabled, used only by the ratchet script to count violations.
- `scripts/check-ui-lint-ratchet.mjs` (new) — counts the 7 jsx-a11y rules over shipped `src` (excludes tests and `src/gallery`) through the ESLint CLI, counts `<button>` without an explicit `type`, `window.confirm`, `window.alert` and physical direction classes (`ml/mr/pl/pr/text-left/text-right/border-l/border-r`), compares with `tests/governance/ui-lint-baseline.json`, and fails when a count rises or the rule set changes. A baseline raise needs `approvedRaiseC3Note`.
- `tests/governance/ui-lint-baseline.json` (new) — current counts (baseline).
- `docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Tests added/updated

- `scripts/check-ui-lint-ratchet.mjs`, wired into `npm run verify:governance` (script check, like `check-agent-docs.mjs`).
- An earlier version of the ratchet as a vitest test was dropped: running ESLint inside the vitest worker ran out of memory on this machine. The CLI-based script is the same check.
- `npm run lint` now enforces the 27 jsx-a11y rules that pass; it exits 0 on the current tree.

## Red evidence (test failed before)

With the ratchet baseline written as zeros, `node scripts/check-ui-lint-ratchet.mjs` exited 1 with the current counts:
`interactive-supports-focus: 7`, `no-noninteractive-tabindex: 1`, `click-events-have-key-events: 9`, `no-noninteractive-element-interactions: 9`, `label-has-associated-control: 2`, `no-static-element-interactions: 3`, `no-redundant-roles: 2`, `buttonNoType: 50`, `windowConfirm: 1`, `windowAlert: 0` (within baseline 0), `physicalDirectionClass: 23`.

## Green evidence (commands + result)

- `node scripts/check-ui-lint-ratchet.mjs` → `UI lint ratchet OK (189 files; jsx-a11y rules 7; buttonNoType 50/50; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 23/23).`
- `npx eslint . --report-unused-disable-directives --max-warnings 0` → exit 0 with the plugin and 27 new rules enabled.
- `npm run verify:governance`: first run reached the ratchet OK (print in log) and all 9 governance test files passed; the 10th file (`ui-accessibility-contract.test.ts`) lost its worker (`Worker exited unexpectedly`) on a machine with under 200 MB free RAM. Rerun of that file: `npx vitest run tests/governance/ui-accessibility-contract.test.ts` → 7 passed (20.05s).

## Coverage delta

None (lint, script and baseline only).

## Risk / rollback

Low. Revert the commit and remove the devDependency. No runtime code, spec, test or baseline changed.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Baseline (current counts; may only fall)

| Check | Count |
|---|---|
| `jsx-a11y/interactive-supports-focus` | 7 |
| `jsx-a11y/no-noninteractive-tabindex` | 1 |
| `jsx-a11y/click-events-have-key-events` | 9 |
| `jsx-a11y/no-noninteractive-element-interactions` | 9 |
| `jsx-a11y/label-has-associated-control` | 2 |
| `jsx-a11y/no-static-element-interactions` | 3 |
| `jsx-a11y/no-redundant-roles` | 2 |
| `<button>` without `type` | 50 |
| `window.confirm` | 1 |
| `window.alert` | 0 |
| Physical direction classes | 23 |

## Open items

- Fixing the 33 jsx-a11y violations, 50 missing button `type` attributes, the single `window.confirm` and the 23 physical direction classes is gated by §19.2 (a11y/behavior change) and lowers the baseline when done.
- `button-has-type` is tracked by the ratchet regex, not a new `eslint-plugin-react` dependency (not approved).
- `npm run verify:governance` now takes about 2.5–3 minutes longer on this machine because ESLint scans `src` a second time for the ratchet.
