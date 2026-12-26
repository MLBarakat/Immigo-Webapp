# Change receipt — Phase 1 design token foundation

Date: 2026-12-25
Branch: `dev`
Plan: UI plan §5.1–5.3, §5.6–5.7 (Q2 governance edits, Q14 approvals)

## AGENTS.md change receipt

```text
Feature ID: n/a (design token foundation; supports all UI features)
Behavior change: No visual or runtime behavior change. Adds a semantic token source
  (src/styles/tokens.json), a generator (scripts/generate-tokens.mjs) that writes the
  generated CSS block in src/index.css, the Tailwind extension
  src/styles/tailwind.tokens.generated.js, and docs/ui-spec/01-design-tokens.md.
  Existing brand, status and gray tokens are untouched. Adds WCAG contrast tests and
  the Phase 1 token ratchet with a measured baseline, and wires the token drift check
  and both governance ratchets into verify:governance.
Files changed:
  src/styles/tokens.json (new)
  src/styles/tailwind.tokens.generated.js (new, generated)
  src/index.css (generated token block)
  tailwind.config.js (imports the generated extension)
  scripts/generate-tokens.mjs (new)
  src/styles/__tests__/tokens.contrast.test.ts (new)
  tests/governance/ui-token-ratchet.test.ts (new)
  tests/governance/ui-token-baseline.json (new)
  docs/ui-spec/01-design-tokens.md (new, generated)
  docs/ui-spec/PROGRESS.md
  docs/receipts/2026-12-25-Phase1-tokens-foundation-receipt.md
  package.json (tokens:generate, tokens:check, verify:governance; approved Q2)
Tests added/updated:
  tokens.contrast.test.ts (25 tests, 12 pairs x light/dark + declarations)
  ui-token-ratchet.test.ts (7 tests: raw color allowlist, raw z, default palette,
    dark:, arbitrary layout value, inline color/background/zIndex, baseline raise note)
Red evidence (test failed before):
  Ratchet first run failed on the raw-color rule: the first regex missed hex literals
  inside JSX quotes (word-boundary bug). The corrected regex found 14 allowlisted
  files / 115 literals; baseline updated to the measured counts before commit.
Green evidence (commands + result):
  node scripts/generate-tokens.mjs && node scripts/generate-tokens.mjs --check -> up to date.
  npx vitest run src/styles/__tests__/tokens.contrast.test.ts tests/governance/ui-token-ratchet.test.ts -> 32 passed.
  npm run verify:governance -> passes (tokens check, feature registry, skipped tests,
    agent docs, card-action ratchet 4 passed, ui-token ratchet 7 passed).
  npm run typecheck:test -> clean.
  npm run build -> built.
Coverage delta: n/a (not measured for this unit).
Risk / rollback: No component uses the semantic tokens yet, so no rendered change.
  Rollback: revert this commit; the generated files are re-creatable from tokens.json.
Docs updated: docs/ui-spec/01-design-tokens.md (generated), docs/ui-spec/PROGRESS.md.
```

## UI addendum

- **UI spec IDs / versions:** `docs/ui-spec/01-design-tokens.md` (generated from `src/styles/tokens.json`, status Draft).
- **Component contracts followed:** none migrated yet; card-action contract from Phase 0A unchanged.
- **Viewports / themes / locales tested:** no rendered change; build verified. Contrast ratios computed for light and dark token pairs.
- **Before / after screenshots:** none (no rendered change).
- **Baseline review outcome:** no visual baselines touched.
- **Automated / manual a11y results:** automated contrast test 24 pair/theme checks >= 4.5:1; partial tokens exist but components do not use them yet.
- **Ratchet deltas:** new Phase 1 baseline recorded: rawColor 115 in 14 allowlisted files; rawZ 3; default palette 833; `dark:` 859; arbitrary layout values 96; inline color/background/zIndex 8. Card-action ratchet unchanged.
- **Deviations / approved exceptions:** Component migration to semantic tokens, self-hosted fonts (Q7), and Phase 1B primitives are not in this commit.
- **Untested combinations:** token utilities are not yet applied to any component, so dark/light rendering of semantic utilities has not been visually checked.
