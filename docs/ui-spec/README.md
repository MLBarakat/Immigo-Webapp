# ImmiGO UI specification — entry point

**Version:** 1.0.0
**Date:** 2026-12-25
**Authority:** `docs/CONSTITUTION.md` and `AGENTS.md` win over this folder. This folder is the UI intent and traceability layer.
**Plan:** `docs/plans/ImmiGO_UI_Specification_and_Design_System_Implementation_Plan_v1.md` (owner approvals in §19.1; the standing UI-impact gate in §19.2).

## Authority map

| Question | Authority |
|---|---|
| What must always be true? | `docs/CONSTITUTION.md`, `docs/ui-spec/00-ui-constitution.md` |
| What does the feature do? | `docs/FEATURES.md`, `docs/features.json`, the feature ADR |
| What does it look like and how does it behave per state? | `docs/ui-spec/*` with status `Approved` (or later) |
| What is built? | Code at the commit named in the spec header |
| Is it covered? | `tests/ui-agent/ui-acceptance.json`, tests listed in `docs/features.json` |
| What was verified, when? | Dated receipt in `docs/receipts/` |
| Is this older document still valid? | `docs/ui-spec/FRESHNESS.md` |
| Why was a design choice made? | `docs/ui-spec/decisions/ui-decision-log.md` |
| Anything under `docs/plans/assets/*.html` | **Reference only** unless a UI spec cites a specific file and section as current |

## Read order for UI work

1. `AGENTS.md` and `docs/CONSTITUTION.md`.
2. `docs/ui-spec/00-ui-constitution.md`.
3. The Approved UI spec for the component or journey (or write a C2 proposal when none exists).
4. `src/styles/tokens.json` / `docs/ui-spec/01-design-tokens.md` once Phase 1 exists.
5. The feature entry in `docs/features.json` and `docs/FEATURES.md`.
6. The relevant ADR under `docs/adr/`.
7. The protecting tests listed in the feature entry.

## Change classes (see `00-ui-constitution.md` §3)

- **C1 Conformance** — implement an Approved spec exactly; no discretion.
- **C2 Proposal** — write a proposal (screens, alternatives, accessibility/RTL impact) and stop for the owner.
- **C3 Design-system change** — owner approval, token/spec update, affected components, screenshot review, baseline update.

A visible change also passes the standing UI-impact gate (plan §19.2): a plain-language impact note to the owner before the code changes. Pixel-identical changes proven by before/after screenshots and geometry diff are not gated.

## Spec file header

Every UI spec file starts with YAML front matter:

```yaml
---
id: UI-CARD-01
title: Card action row
status: Draft        # Draft | Approved | Implemented | Verified | Superseded
owner: Product owner
reviewed: 2026-12-25
commit: <short SHA the spec was written against>
features: [F-19]
adrs: [0007]
sources: [docs/adr/0007-workspace-card-system.md]
scenarios: [CRD-36]
snapshots: []
supersedes: null
open_questions: []
---
```

## File map

| Path | Purpose | Status |
|---|---|---|
| `README.md` | This entry point and authority map | Current |
| `00-ui-constitution.md` | UI invariants, change classes, gate | Current |
| `FRESHNESS.md` | Classification of UI-relevant docs | Current |
| `decisions/ui-decision-log.md` | Decisions with owner, date, impact | Current |
| `PROGRESS.md` | Running execution log for the UI plan | Working log |
| `audits/card-actions-audit.md` | Phase 0A card action inventory and decision table | Current audit |
| `01-design-tokens.md` | Generated token tables (Phase 1) | Current (generated) |
| `02-direction-contract.md` | Direction contract: global LTR strategy, per-surface table, bidi isolation rules and gated open questions (Phase 4, `UI-DIR-01`) | Approved (2026-12-27) |
| `03-layout-and-responsive.md` | Geometry contract (Phase 2) | Approved (2026-12-27) |
| `04-component-catalogue.md` | Generated component inventory and `App.tsx` ownership mapping (Phase 2; `npm run ui:inventory`) | Current (generated) |
| `05-accessibility-contract.md` | Accessibility contract: WCAG 2.2 AA target, focus model, keyboard tables, overlay taxonomy, reduced-motion policy, manual checklist and gated gaps (Phase 4, `UI-A11Y-01`) | Approved (2026-12-27) |
| `06-traceability-index.md` | Generated spec → scenarios → snapshots index (Phase 2; `npm run ui:traceability`) | Current (generated) |
| `07-visual-qa.md` | Visual QA, tiered gate, baseline approval protocol, gallery and quality budgets (Phase 5, `UI-VISUAL-01`) | Draft (owner review) |
| `specs/README.md` | Component contracts index (Phase 2) | Approved (2026-12-27) |
| `specs/*.md` | Seven component contracts (card system, composer/activity, panels, overlays, forms/settings, analytics/reports, shell) are Approved (2026-12-27); `specs/primitives.md` is the Phase 1B shared-primitives contract (Draft pending owner review) | Approved / Draft (primitives) |
| `journeys/README.md` | Journey specs index and the §7.2 rules (Phase 3) | Approved (2026-12-27) |
| `journeys/*.md` | Five journey specs (onboarding/first activity, interview, practice/study, daily return, interruption/recovery) | Approved (2026-12-27) |
| `journeys/06-state-matrix.md` | Generated state → composer → card matrix (Phase 3; regenerate with `UPDATE_UI_STATE_MATRIX=1 npx vitest run tests/governance/ui-state-matrix.test.ts`) | Current (generated) |

## Registries and traceability

- Feature IDs: `docs/features.json` (optional `uiSpecs` array; listed specs must exist and declare the feature ID in `features:` front matter; missing `uiSpecs` on component features is warning-only until component contracts land).
- Scenarios: `tests/ui-agent/ui-acceptance.json`; checked by `tests/ui-agent/scripts/check-ui-traceability.mjs`. Schema: `tests/ui-agent/schemas/ui-acceptance.schema.json` (optional `uiSpec` and `component` per scenario). Generated index: `docs/ui-spec/06-traceability-index.md` (`npm run ui:traceability`).
- Snapshots: `tests/ui-agent/specs/visual/__screenshots__/`.
- Receipts: `docs/receipts/` with the AGENTS.md change receipt plus the UI addendum from plan §10.2.
- Playbook: `.agents/skills/ui-spec-conformance/SKILL.md` (Phase 6) extends `styling-ui-ux-a11y`, `ui-test-planning` and `ui-test-generation`. The `AGENTS.md` UI change addendum carries the same rules.
