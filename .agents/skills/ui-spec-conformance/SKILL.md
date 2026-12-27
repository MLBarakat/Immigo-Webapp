---
name: ui-spec-conformance
description: Use for any ImmiGO UI change governed by docs/ui-spec (visual, copy, icon, motion, responsive, token, or component work). Adds the change class, spec/scenario IDs, approved-spec stop rule, visual tier and UI receipt additions on top of styling-ui-ux-a11y, ui-test-planning and ui-test-generation.
---

# UI Spec Conformance

**Read first:** [`AGENTS.md`](../../../AGENTS.md), `docs/CONSTITUTION.md`, `docs/ui-spec/00-ui-constitution.md`, the Approved spec for the surface, `src/styles/tokens.json`, `docs/ui-spec/specs/` and `docs/ui-spec/decisions/ui-decision-log.md`.

This playbook extends `styling-ui-ux-a11y`, `ui-test-planning` and `ui-test-generation`. It does not replace them or `AGENTS.md`.

## Read order for UI work

1. `AGENTS.md` and `docs/CONSTITUTION.md`.
2. `docs/ui-spec/00-ui-constitution.md`.
3. The Approved spec (plan §19.2) for the component or journey, plus `docs/ui-spec/specs/README.md` and `docs/ui-spec/journeys/README.md`.
4. `src/styles/tokens.json` / `docs/ui-spec/01-design-tokens.md`.
5. The feature entry in `docs/features.json` and `docs/FEATURES.md`.
6. The relevant ADR under `docs/adr/`.
7. The protecting tests, `tests/ui-agent/ui-acceptance.json`, and `docs/ui-spec/06-traceability-index.md`.

## 5-line plan additions

The plan in `AGENTS.md` gains four lines for UI work:

- **Change class:** C1 (conformance), C2 (proposal) or C3 (design-system change), from `00-ui-constitution.md` §3.
- **UI spec IDs:** for example `UI-CARD-01`, `UI-A11Y-01`, `UI-GEO-01`.
- **Scenario IDs:** existing `ui-acceptance.json` IDs, or `new` with the ID you will register.
- **Components reused:** names from `docs/ui-spec/04-component-catalogue.md` (or a C3 proposal for a new shared component).

## Rules

- **No approved decision, no change.** If a visual, copy, icon, motion or responsive decision is not in an Approved spec, stop and write a C2 proposal. Do not choose. Reuse an existing locale key or stop.
- **No invention.** No token, variant or shared component without a C3, recorded in `docs/ui-spec/decisions/ui-decision-log.md`.
- **UI-impact gate (§19.2).** Before any code change that alters what a user sees or does, post a plain-language impact note and wait for the owner. Docs, tests, ratchets, governance scripts, generated files, dev-only tooling and pixel-identical changes with screenshot/geometry proof are not gated.
- **Hard prohibitions:** arbitrary values where a token exists; forked or copied components; baseline updates without an Approved spec change or C3 note; global RTL flip (`getLanguageDirection` stays `ltr`; Arabic is per surface); any new runtime dependency; `any`, `@ts-ignore`, `eslint-disable`, `|| true`; weakened, skipped, renamed or deleted tests or baselines; drive-by refactors of `App.tsx`.
- **Evidence before landing:** `npm run verify:governance` after registry/doc edits; the relevant Playwright project (`test:ui:desktop`, `test:ui:mobile`); locale and RTL scenarios; theme checks; and the visual tier for the component (`--project=ui-visual`, using the pinned container or `PW_VISUAL_WS`).
- **Baseline protocol (D7).** A changed `__screenshots__` file needs the `visual-change` label plus a linked spec change or C3 note. Never re-baseline to make a test pass.
- **Local only.** Source `.env.e2e` before Playwright or an e2e preview build. Do not stop or restart processes you did not start. Do not touch `playwright-report/`.

## UI change receipt additions (plan §10.2)

Append these lines to the `AGENTS.md` change receipt:

```text
UI spec IDs and versions:
Component contracts followed:
Viewports / themes / locales run:
Before / after screenshots:
Baseline review outcome:
Automated a11y results:
Manual a11y results:
Ratchet deltas:
Deviations and approved exceptions:
Untested combinations:
```

## Done when

- [ ] The plan states change class, spec IDs, scenario IDs and reused components.
- [ ] Every visible decision is covered by an Approved spec, or a C2/C3 is recorded and approved.
- [ ] Gated changes have an owner-approved impact note; pixel-identical changes have proof in the receipt.
- [ ] Red test before, green after; no test or baseline was weakened, skipped or re-baselined.
- [ ] `npm run verify` passes; the relevant Playwright, locale/RTL, theme and visual tiers were run or the receipt says why not.
- [ ] The receipt includes the UI additions, with screenshots and baseline outcome.
- [ ] `npm run verify:governance` passes after registry, spec or catalogue edits.
