# Receipt — Phase 5a visual baseline gate, CI wiring and visual QA doc

**Date:** 2026-12-27
**Branch:** `dev` (local only; not pushed)
**Plan items:** §9.2 tiered visual gate, §9.4 exit criteria (baseline-change check merged, gate documented and wired), §18.3 N-13, D7, §19.1 Q2/Q8

## Feature ID

F-18, F-19 (governance and tests only; no product code change).

## Behavior change

None user-visible. Adds the baseline approval check, wires the PR visual smoke job with the pinned Playwright container, names visual tests with spec ID and version, links `VIS-01` to the new visual QA doc, and records the tiered gate.

## Files changed

- `scripts/check-visual-baseline-change.mjs` (new) — fails a baseline change without the `visual-change` label, a `docs/ui-spec/` change or a `C3` note.
- `.github/workflows/ui-agent.yml` — new `visual-baseline-policy` job and `visual-smoke` job (`--project=ui-visual`, `PW_VISUAL_WS`, pinned `mcr.microsoft.com/playwright:v1.65.2-jammy`); workflow path filter includes the script.
- `tests/governance/ui-visual-gate.test.ts` (new, 10 tests) — protocol, pinned version, CI wiring, snapshot naming, doc front matter and `VIS-01` link.
- `tests/governance/ui-visual-gate.test.ts` wired into `verify:governance` in `package.json`.
- `tests/ui-agent/specs/visual/visual.spec.ts` — 5 test titles now carry `VIS-01 (UI-VISUAL-01 v1)`; no snapshot file renamed.
- `tests/ui-agent/ui-acceptance.json` — `VIS-01` gains optional `uiSpec: "UI-VISUAL-01"`.
- `tests/ui-agent/README.md` — baseline protocol and PR visual CI updated.
- `docs/ui-spec/07-visual-qa.md` (new, Draft `UI-VISUAL-01`) — current state, four tiers, D7 protocol, gallery rule, quality budgets.
- `docs/ui-spec/README.md` — file map row.
- `docs/ui-spec/06-traceability-index.md` — regenerated (20 specs, 161 scenarios).

## Tests added/updated

- `tests/governance/ui-visual-gate.test.ts`: 5 protocol cases (no change; missing label; label without spec/C3; label + spec change; label + C3 note) and 5 contract cases (pinned image version; CI wiring; test naming and 12 baselines; doc front matter and link; doc sections).

## Red evidence (test failed before)

`npx vitest run tests/governance/ui-visual-gate.test.ts` → failed: `ENOENT` for `docs/ui-spec/07-visual-qa.md`; no script, workflow jobs, title naming or `uiSpec` link existed.

## Green evidence (commands + result)

- `npx vitest run tests/governance/ui-visual-gate.test.ts` → 10 passed.
- `npm run ui:traceability` → 20 specs, 161 scenarios.
- `npm run verify:governance` → exit 0 (9 governance files, 53 tests passed).
- `python -c "import yaml; ..."` → workflow YAML parses; jobs: `visual-baseline-policy`, `visual-smoke`, `ui-smoke`.
- Direct script checks: missing label → exit 1; label + C3 note → exit 0.

## Not verified

- No GitHub Actions run was watched. The new jobs are local-syntax-verified only; the first PR run must be reviewed.
- The visual smoke tier was not re-run after the test-title change. Titles do not change snapshot paths; existing 12 baselines are untouched.
- Nightly gallery tier, targeted tier and `ui-firefox` are not built.

## Risk / rollback

Low. Revert the commit; nothing in the product runtime changed.

## Docs updated

`docs/ui-spec/07-visual-qa.md`, `README.md`, `06-traceability-index.md`, `tests/ui-agent/README.md`, receipt, `PROGRESS.md`, decision log.

## Open items

- `UI-VISUAL-01` is Draft pending owner review.
- Gallery route not built (Phase 5b).
- Quality-budget measurements not started (Phase 5b, two-week measurement window).
