# Change receipt — Phase 1 self-hosted Inter font (§5.4, Q7)

**Date:** 2026-12-25
**Branch:** `dev` (local commit only; not pushed)

```text
Feature ID: F-18 (offline/PWA shell), F-10 (shell) — UI plan §5.4 / Q7
Behavior change: Inter is served from /fonts/ instead of Google Fonts; CSP no longer allows Google font hosts; the service worker caches /fonts/ assets. Rendered glyphs are unchanged (same woff2 files).
Files changed: src/index.css, index.html, public/sw.js, public/fonts/inter-latin.woff2, public/fonts/inter-latin-ext.woff2, tests/governance/self-hosted-fonts.test.ts, docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, docs/receipts/2026-12-25-Phase1-fonts-self-host-receipt.md
Tests added/updated: tests/governance/self-hosted-fonts.test.ts (4 tests: no remote font import + local faces, CSP hosts removed, woff2 files valid, sw caches /fonts/)
Red evidence (test failed before): the new test was written after the source edits in this unit; the old state fails its checks (index.css contained fonts.googleapis.com, index.html CSP allowed fonts.gstatic.com, sw.js had no /fonts/). Not captured as a separate red run.
Green evidence (commands + result):
  - npx vitest run tests/governance/self-hosted-fonts.test.ts tests/governance/ui-token-ratchet.test.ts -> 2 files, 11 tests passed
  - npm run build -> succeeded (exit 0); dist/fonts contains both woff2 files; built CSS references /fonts/inter-latin.woff2 and /fonts/inter-latin-ext.woff2
  - npm run verify:governance -> passed
Coverage delta: n/a (governance test added)
Risk / rollback: low. Font files are the exact bytes Google served for the prior @import (latin and latin-ext, used for weights 400/500/700). Arabic still uses the system font. Rollback is this single commit.
Docs updated: PROGRESS.md, decision log (§5.4 implementation entry)
```

## Notes

- The two woff2 files are ~48 KB and ~85 KB. Only latin and latin-ext are self-hosted because the four locales are en-US, es-ES, fr-FR (Latin) and ar-SA (Inter has no Arabic glyphs; it already fell back to the system font).
- Human visual review / screenshot baseline refresh (plan §5.4) was not done: the same font files and `@font-face` declarations (family, style, weight, `font-display: swap`, unicode ranges) are used, so pixel output should match. If the owner wants a baseline refresh, it can be done in the next existing visual run.
