# Receipt — Phase 6 agent enforcement (UI addendum and playbook)

**Date:** 2026-12-27
**Branch:** `dev` (local only; not pushed)
**Plan items:** §10.1 protocol, §10.2 receipt additions, §10.3 exit criteria (first two)

## Feature ID

n/a (governance and docs; supports all UI features).

## Behavior change

None user-visible. Adds the UI change addendum to `AGENTS.md`, a new `ui-spec-conformance` playbook, and a governance check that both exist and stay linked.

## Files changed

- `AGENTS.md` — new `## UI change addendum` section (plan additions, read order, approved-spec stop rule, impact gate, evidence, hard prohibitions, playbook pointer) and `### UI change receipt additions` (nine UI receipt fields from plan §10.2).
- `.agents/skills/ui-spec-conformance/SKILL.md` (new) — playbook that extends `styling-ui-ux-a11y`, `ui-test-planning` and `ui-test-generation`: read order, four extra 5-line plan lines (change class, UI spec IDs, scenario IDs, components reused), approved-spec stop rule, hard prohibitions, UI receipt block, `## Done when` checklist.
- `.agents/skills/README.md` — index row for the new skill.
- `docs/ui-spec/README.md` — playbook pointer next to the receipt rule.
- `scripts/check-agent-docs.mjs` — fails when `AGENTS.md` has no `UI change addendum`, does not point to the skill, or the skill file is missing.
- `docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Tests added/updated

- `scripts/check-agent-docs.mjs` (run by `verify:governance`) — three new checks: addendum marker, skill path referenced in `AGENTS.md`, skill file exists. The generic skill loop also runs its frontmatter, `AGENTS.md` link and `## Done when` checks on the new skill.

## Red evidence (test failed before)

With the `check-agent-docs.mjs` checks added and before the addendum/skill existed:
`node scripts/check-agent-docs.mjs` → exit 1, three errors:
- `AGENTS.md must include the UI change addendum`
- `AGENTS.md must point to .agents/skills/ui-spec-conformance/SKILL.md`
- `Missing required UI conformance skill: .agents/skills/ui-spec-conformance/SKILL.md`

## Green evidence (commands + result)

- `node scripts/check-agent-docs.mjs` → `Agent-document and workflow check OK.`
- `npm run verify:governance` → exit 0: tokens, catalogue (99 files), traceability (20 specs, 161 scenarios), feature registry (19 features / 271 mappings), skipped tests, agent docs; 10 governance test files / 60 tests passed. The 12 pre-existing `uiSpecs` warnings are unchanged.

## Coverage delta

None (docs, skill and governance script only).

## Risk / rollback

Low. Revert the commit; no runtime code, spec status, test, registry or baseline changed.

## Docs updated

`AGENTS.md`, `.agents/skills/README.md`, `.agents/skills/ui-spec-conformance/SKILL.md`, `docs/ui-spec/README.md`, `docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`.

## Exit criteria (§10.3) status

| Criterion | Status |
|---|---|
| Playbook merged | Met (local commit on `dev`). |
| `check-agent-docs.mjs` verifies the addendum and the skill exist | Met (three checks, red then green). |
| One real UI change completed end-to-end with the new receipt as a pilot | Not yet. Waits for the next approved visible UI change; no UI change was made here. |
