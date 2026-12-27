---
id: UI-CARD-01
title: Card system
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: da7cae9
features: [F-19]
adrs: [0007]
sources:
  - docs/adr/0007-workspace-card-system.md
  - src/components/cards/**
  - src/components/cards/__tests__/CardActionConformance.test.tsx
  - tests/ui-agent/specs/features/cards/card-action-geometry.spec.ts
scenarios: [CRD-01, CRD-02, CRD-03, CRD-05, CRD-06, CRD-07, CRD-08, CRD-09, CRD-10, CRD-13, CRD-14, CRD-15, CRD-16, CRD-26, CRD-30, CRD-36, CRD-37, CRD-38, CRD-39, CRD-40, CRD-41, CRD-42, CRD-43, CRD-44, CRD-45]
snapshots: []
supersedes: null
open_questions:
  - "The collector text says the Interview Report body scrolls (D-7) while CRD-02 allows scrolling only for the report; confirm the report body remains the only scrolling card."
  - "Card tiers (data-p=2/3) are measured by useCardFit; confirm tier thresholds and the Details toggle stay as implemented."
  - "ReasonChips stay disabled buttons (D6); confirm the later non-interactive change is out of scope for this contract."
---

# Card system

**Purpose:** one shell, one action grid and one stage for every event card, so every card looks, fits and behaves the same.

**Owner / features:** F-19 Workspace Card System; ADR 0007. Protected feature.

## Anatomy and semantics

- `CardStage` (`section`, `data-testid="card-stage"`, `data-mode="none|center|fill"`, `data-tier`, `data-overflow`): wraps the chat and the open card. The chat is `inert`, `aria-hidden` and blurred 6 px; a scrim (`bg-deep-navy/30`, z-card) sits between chat and card. Center mode: card `max-w-[540px] max-h-full`; fill mode: `h-full max-w-none`. Escape calls `onDismiss` only when the card provides one. Focus goes to `[data-card-heading]` on open and back to the composer on close.
- `CardHost`: chooses one card from the resolved card state (`interview_report` sheet first, then `banner`); renders nothing when no card is due. Wraps the card in `dir` and `data-testid="card-host"`.
- `CardFrame` (`section role="dialog" aria-modal="false" aria-labelledby="<id>-title"`): header (optional icon, eyebrow, `h2` heading, subtitle hidden at tier 2, optional 44×44 dismiss button), body (`<id>-body`, scrolls only when `scrollAllowed`, otherwise `overflow-hidden`), optional Details/Back toggle (`aria-expanded`, `min-h-11`), fixed `footer` slot.
- `CardActionGrid`: rows of up to 3 equal columns; a lone leftover action spans its row. `singleColumn` forces one column. Renders nothing for an empty list. Markup: `card-action-region` → one `card-action-grid` per row with `data-testid="card-action-grid"` and `data-columns`. Since Phase 1B (N-01) each action is the shared `Button` primitive (`src/components/ui/Button.tsx`) with `type="button"` and the same `primary`/`secondary`/`tertiary`/`destructive` recipes; rendered DOM and behavior are unchanged (see `primitives.md`).
- Cards: `DailyBriefCard`, `WelcomeBackCard`, `ResumeInterviewCard`, `InterviewNotStartedCard`, `SessionSummaryCard`, `InterviewReportCard`, `ActivityInProgressBanner`. `CardSkeleton` is the loading placeholder. `ReasonChips` renders server reason chips.

## Variants

- `CardFrame` tones: `brief` (art-blue border, default), `resume` (accent-cyan border), `report` (art-blue-200 / neutral icon).
- `CardActionGrid` variants: `primary` (blue), `secondary` (white with blue border), `tertiary` (gray, default), `destructive` (status-review).
- `CardStage` modes: center (short card), fill (long card), none (no card). Content tiers: 0 (all), 1 (`data-p="3"` hidden), 2 (`data-p="2"` and subtitle hidden).

## Tokens used (current classes; migration is Phase 1)

Card shell: `bg-star-white`, `border-art-blue-100/200`, `text-deep-navy`, `text-art-blue-700`, `bg-art-blue-100`, `text-immigo-gray-500/600/700`, radius `rounded-2xl`, shadow `shadow-xl`, dark pairs (`dark:bg-gray-800`, `dark:border-gray-700`, etc.). Actions: `min-h-11`, `rounded-xl`, `text-[13px]`, blue/gray/status-review palettes, `focus-visible:ring-art-blue-500`. No semantic `--color-*` token is used yet.

## Geometry

- Every card action: `min-h-11` (44 px), equal columns per row, max 3 per row, text may wrap to two lines. No width goes below the row share.
- Dismiss X: `h-11 w-11` (44×44). Details/Back: `min-h-11`.
- Centered card: `max-w-[540px]`; fill card: full stage width. Stage padding `p-3`.
- The body is the only scrollable region and only when `scrollAllowed` is true (Interview Report).
- Card actions live only inside `CardActionGrid`; the footer slot never scrolls.

## States

| State | Behaviour |
|---|---|
| No card | Stage renders chat only; `data-mode="none"`. |
| Open (center) | Chat inert/blurred, scrim, card centered; heading focused. |
| Open (fill) | Card fills the stage; Details/Back available when `details` is given and `tier > 0`. |
| Tier 1 / 2 | Tier 1 hides third-priority blocks; tier 2 also hides second-priority blocks and the subtitle. |
| Details view | Body swaps to `details`; toggle label becomes Back (`aria-expanded="true"`); resets when card id or tier changes. |
| Action busy/disabled | Button disabled, `aria-busy`, spinner for busy, `opacity-60`, `cursor-not-allowed`. |
| Dismiss | X (44 px) or Escape calls the card's dismiss; focus returns to the composer when the stage closes. |

## Interaction and keyboard

- Escape: dismiss only when `onDismiss` is provided; never when a card has no "Not now".
- Tab order: card controls in DOM order (header dismiss, body, Details toggle, footer actions); chat behind the card is not focusable.
- `CardActionGrid` buttons are native `<button type="button">` with visible focus ring.

## Responsive

- Card width is capped at 540 px when centered, full stage when filling. Stage padding 12 px at all widths.
- Fit is measured by `useCardFit`; tiers descend when the card overflows (desktop and phone, including 320 px and 360×640).

## Light / dark

Paired `dark:` classes on every surface, border, icon and action variant. Token-only migration pending Phase 1.

## Direction

`CardStage` / `CardHost` / `CardFrame` receive or read `useDirection()`; the grid follows document direction, so rows mirror in RTL. `dir` is set on the card host and on `CardFrame`.

## Accessibility

- Card is a non-modal dialog (`aria-modal="false"`) labelled by its heading; heading is focusable (`tabIndex={-1}`).
- Chat behind the card is `inert` and `aria-hidden`.
- All actions are native buttons with text labels; busy state has `aria-busy`; icon-only dismiss has `aria-label`.
- Touch targets: 44 px for all card actions, dismiss and Details toggle.
- Reduced motion: transitions are `motion-reduce` safe.

## Copy keys

`conversation` namespace: `workspace.cards.*` (e.g. `details`, `frameBack`), `workspace.activity.*`, `workspace.right.*`, `recommendation.reason.*`. No hardcoded learner-facing copy.

## Scenarios and snapshots

Behaviour: CRD-01…CRD-28, CRD-30…CRD-32, CRD-36…CRD-45; geometry: `card-action-geometry.spec.ts`; snapshots: none registered in `ui-acceptance.json` yet.

## Prohibited patterns

- A second card frame or a second action layout; width-based action buttons; text-link action rows; more than 3 actions in one row; 3+1 wrapping.
- Card actions outside `CardActionGrid` (except `ReasonChips` and the report option tiles, D6/D8).
- Scrolling card bodies other than the Interview Report; unscrolling footers; moving footer actions into the body.
- New card types or variants without a C2/C3 decision.
