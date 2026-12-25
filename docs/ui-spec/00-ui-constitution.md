# ImmiGO UI Constitution

**Version:** 1.0.0
**Ratified:** 2026-12-25
**Authority:** This file sits below `docs/CONSTITUTION.md` and `AGENTS.md`. Where it disagrees, they win. It adds UI-specific rules and change classes; it does not weaken any invariant.

## 1. Product invariants that apply to every UI surface

- **i18n:** every learner-facing string lives in the four locale files (`en-US`, `es-ES`, `fr-FR`, `ar-SA`). Never hardcode copy or invent wording; reuse an existing key or stop with a C2 proposal. All four locales change together.
- **Direction:** the document stays `dir="ltr"` (`getLanguageDirection` returns `ltr` by design, owner-approved Q6). Arabic is applied per surface through the direction pattern; password fields stay `dir="ltr"`. Do not flip the document direction.
- **Accessibility:** target **WCAG 2.2 AA** (owner-approved Q9). Touch targets: **44 px preferred**, **24 px floor**. Preserve semantic HTML, labels, keyboard access, visible focus, focus traps, reduced motion, and live-region behavior.
- **Server owns data and prose:** numbers, readiness, scores, and server-generated copy stay server-owned (D9). The client never invents figures or decides civics correctness.
- **Tokens and shared code:** once Phase 1 exists, use semantic tokens only; no `dark:` paired with a semantic token. Once Phase 1B primitives exist, use them instead of hand-styled controls. Do not invent a token, variant, or shared component without a C3.
- **No drive-by refactors:** one purpose per change. `App.tsx` is not refactored.
- **Dependencies:** no new runtime dependency. Dev-only tools need owner approval (Q2/Q14).

## 2. UI-impact gate (plan §19.2)

Stop and post a plain-language impact note **before** any change that alters what a user sees or does: size, spacing, color, font, icon, layout, copy, animation, focus order or style, what a control does, which controls appear, state that persists or resets, breakpoint behavior, or the accessibility tree. A "refactor" whose before/after screenshots or geometry differ by even one pixel is also gated.

Not gated: docs, tests, ratchets, governance scripts, generated files, dev-only tooling, report-only checks, and changes proven pixel-identical by before/after screenshots and geometry diff.

## 3. Change classes

| Class | Meaning | Discretion |
|---|---|---|
| **C1 Conformance** | Implement an Approved spec exactly. | None. |
| **C2 Proposal** | A new visual, copy, icon, motion, or responsive decision is not in an Approved spec. Write screens, alternatives, a11y/RTL impact, and stop. | Owner decides. |
| **C3 Design-system change** | Change a token, shared primitive, or variant contract. Needs owner approval, spec/token update, affected-component list, screenshot review, and baseline update. | Owner approves. |

## 4. Evidence and tests

- Red test first, for the right reason; keep the failure output.
- Never delete, skip, weaken, or re-baseline a test or screenshot to get green.
- Visual baselines are approved artifacts; a baseline change follows the UI-impact gate (D7).
- Every receipt has the AGENTS.md change receipt plus a UI addendum (plan §10.2): spec IDs, contracts, viewports/themes/locales, before/after screenshots, ratchet counts, deviations, untested combinations, baseline outcome, a11y results.
- Ratchets may only fall unless an owner-approved C3 note raises a baseline.

## 5. Local-only rules

- Local Supabase and local app only. Never run `supabase link`, `db pull`, `db push`, or `migration repair`.
- Do not stop or restart a process you did not start. Do not touch `playwright-report/` owned by another run.
