# UI document freshness

**Reviewed:** 2026-12-25 against `dev` at `5ca50f6`.
**Rule:** a UI-relevant document is only current when its row says Current or Approved/Implemented/Verified. Historical and Reference-only documents must not be followed as authority. Update this table when a document's class changes.

## Plans and audits

| Document | Class | Owner | Last verified commit | Superseded by / note |
|---|---|---|---|---|
| `docs/plans/ImmiGO_UI_Specification_and_Design_System_Implementation_Plan_v1.md` | **Current plan (approved §19.1)** | Product owner | `5ca50f6` | Execution authority for the UI plan; §18 delta overrides §4–§14. |
| `docs/plans/ImmiGO_Remediation_UI_Redesign_and_Set_Sizing_Build_Plan_v4.md` | **Historical** | Product owner | `5ca50f6` | Delivered via PR-A..E and Phases 0–6; header "nothing built" is stale. Its §6 C-1 card rule is now carried by the UI spec/decision log. |
| `docs/plans/ImmiGO_Iteration_41_Build_Audit_and_Remediation_Plan.md` | **Historical** | Product owner | `5ca50f6` | Defect register; findings F-01…F-26 kept as references only. |
| `docs/plans/ImmiGO_AI_Agent_UI_Testing_Plan_v1.md` | **Current for test architecture; phase status stale** | Product owner | `5ca50f6` | Test architecture remains valid; read phase status from receipts. |
| `docs/ui-spec/audits/card-actions-audit.md` | **Current audit (Phase 0A)** | Product owner | `5ca50f6` | Decision table D1–D14 approved in plan §19.1. |
| `docs/plans/matcher-probe-results.json` | **Reference-only** | — | — | Probe output, not UI authority. |

## Reference assets

| Document | Class | Note |
|---|---|---|
| `docs/plans/assets/ui-redesign/*.html` | **Reference-only** | Plan Q4: reference until a shipped component cites a file and section as current. |
| `docs/plans/assets/next-step-cards/*.html` | **Reference-only** | Card copy source from plan v2; not authority for current copy. |
| `ImmiGO-SpecKit/` | **Historical external pack** | Not authoritative (`AGENTS.md`). |
| `docs/archive/` | **Historical** | Do not follow. |

## ADRs

| Document | Class | Note |
|---|---|---|
| `docs/adr/0004-verification-and-release-policy.md` | Current | Verification gate and feature contracts. |
| `docs/adr/0006-unified-recommendation-engine.md` | Current | Recommendation engine; UI consumes plans only. |
| `docs/adr/0007-workspace-card-system.md` | Current | Card system (F-19 protected). |
| `docs/adr/0008-left-panel-evidence-and-reports.md` | Current | Left panel evidence and reports. |
| `docs/adr/0009-workspace-panel-foundation.md` | Current; **R0/R1 table historical** | Read with its "R3 verification (2026-12-09)" section. |
| `docs/adr/0010-report-facts-and-reporting-block.md` | Current | Report facts and reporting block. |
| `docs/adr/0011-learning-activity-lifecycle.md` | Current | Learning activity lifecycle. |
| `docs/adr/0012-pr3-report-enrichment-interview-language-stop.md` | Current | Report enrichment and interview-language stop. |
| `docs/adr/0013-adaptive-set-sizing.md` | Current | Adaptive set sizing. |

## Registries and supporting docs

| Document | Class | Note |
|---|---|---|
| `docs/FEATURES.md`, `docs/features.json` | **Current registry** | Machine-checked by `verify:governance`; `uiSpecs` field pending Phase 0. |
| `docs/GLOSSARY.md` | Current | Extend for content rules (Phase 4 §8.4). |
| `docs/ui-spec/*` | Current | This folder. |
| `specs/README.md` | Current | Points to the UI test platform; add pointer to `docs/ui-spec/`. |
| `docs/receipts/` | Current records | Verification truth per dated receipt. |
