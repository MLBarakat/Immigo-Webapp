---
id: UI-COMPOSER-01
title: Composer and activity lifecycle UI
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: da7cae9
features: [F-02, F-04, F-05, F-15]
adrs: [0011]
sources:
  - docs/adr/0011-learning-activity-lifecycle.md
  - src/components/ChatInput.tsx
  - src/components/activity/*.tsx
  - src/components/VoiceHub.tsx
scenarios: [CTR-01, CTR-02, CTR-03, CTR-04, CTR-11, CTR-12, PRC-06, CRD-22, CRD-24, CRD-42, MOD-08]
snapshots: []
supersedes: null
open_questions:
  - "ChatInput has no production importer in the catalogue (private); confirm whether it is retired or still used through ConversationHub."
  - "InterviewPausedNotice uses amber palette classes; D7 asks for a separate notice contract with token colours. Confirm the amber mapping (status-warning tokens)."
  - "VoiceHub exposes many state combinations; confirm the definitive state table (idle, connecting, preparing, processing, recording) for Phase 3."
---

# Composer and activity lifecycle UI

**Purpose:** text and voice input, the exit control and its dialog, the paused notice and the locked ended-composer line, so ended or paused activities never look active.

**Owner / features:** F-02/F-04/F-05/F-15; ADR 0011 (ended/interrupted activity never shows the active composer).

## Anatomy and semantics

- `ChatInput` (`role="form"`, `aria-label=chatInput.formLabel`): 2-row textarea + send button. Enter sends, Shift+Enter inserts a newline. Send disabled when empty or when `disabled`. Disabled swaps placeholder and `aria-label` to the disabled keys.
- `EndedComposer` (`data-testid="ended-composer"`, `data-situation`): non-interactive dashed box with a Lock icon and one line of copy. Situations: `interviewPaused`, `interviewEnded`, `interviewCompleted`, `practiceEnded`, `studyEnded`, `chooseStart`. Replaces textarea, mic, send and stop.
- `ActivityExitButton`: 44×44 round button with a 30 px rose gradient core and a conic progress ring (`--status-review-*`). Accessible name is the exit label for the mode; progress is described through `aria-describedby` (`sr-only` text), never part of the name. Desktop hover/focus tooltip. Disabled shows a spinner and `aria-busy`.
- `ActivityExitDialog`: modal (`role="dialog"`, `aria-modal="true"`, `aria-labelledby/describedby`), focus trap via `useFocusTrap`, title + body + `CardActionGrid` with confirm first and cancel second. Escape, backdrop click and Cancel all mean "keep going". `max-w-[420px]`, `z-modal`.
- `InterviewPausedNotice`: `role="status"` inline amber row with the paused-attempt line, Resume (44 px) and dismiss × (44×44). It does not use `CardActionGrid` (D7).
- `VoiceHub` (`role="region"`, `aria-label=workspace.voice.region`): mic button 44×44 with `AnimatedStatusButton`, error lines (`role="alert"`), loading status and audio-retry status (`role="status"`), and a first-use `MicConsentModal`.

## Variants

- `ActivityExitDialog` variant: `destructive` (default, Exit Interview with answers) or `primary`.
- `EndedComposer` six situations (copy only).
- `VoiceHub` visual status: idle, connecting (looks idle, never disabled), preparing (disabled), processing (disabled when not active), active recording; loading pulse when the model initialises.

## Tokens used (current classes)

`bg-star-white`, `border-immigo-gray-200/300`, `bg-immigo-gray-100`, `text-deep-navy/immigo-gray-*`, action blue palette, `status-review-300/600/700` CSS vars for the exit ring, amber palette in the paused notice, `z-modal`, `z-20` for the loading tooltip, `min-h-11` / `h-11 w-11`.

## Geometry

- Composer: textarea 2 rows; send button sits inside the field on the trailing side (`end-3` logical property; textarea reserves trailing space with `pe-14`).
- Exit button 44×44. Paused notice buttons 44 px minimum; dismiss 44×44.
- Exit dialog `max-w-[420px]` with `p-4`; actions are one equal 2-column row.
- Safe area: composer container adds `pb-[env(safe-area-inset-bottom)]` (CenterPanel).
- Scroll owner: conversation list above the composer scrolls; composer stays fixed.

## States

| State | Behaviour |
|---|---|
| Active activity | Textarea, mic, send and exit control visible. |
| Ended / paused / completed / choose-start | `EndedComposer` line replaces all input controls; no input possible. |
| Exit dialog | Focus trapped; busy disables both actions and blocks Escape/backdrop close; confirm shows busy spinner. |
| Paused notice | Shown after "Pause and switch"; Resume is the only next step; dismiss hides it. |
| Mic consent missing | First tap opens `MicConsentModal`; consent error shows in the modal. |
| Voice errors | `role="alert"` text for mic access and init failure; retry-pending `role="status"`. |
| Loading model | Button pulses, loading tooltip on hover/focus, `sr-only` loading status. |

## Interaction and keyboard

- Composer: Enter sends; Shift+Enter newline; send button has an accessible name.
- Exit control: Enter/Space opens the dialog (via click); dialog initial focus is the first focusable (confirm), trap keeps Tab inside, Escape cancels unless busy.
- Paused notice: Resume and dismiss are buttons; dismiss has `aria-label`.
- Voice: 800 ms debounce on start; click during `preparing` or `processing` is ignored; `connecting` can be tapped to cancel.

## Responsive

- Composer padding `p-2` mobile, `md:p-4` desktop. Phone textarea font size ≥ 16 px (base CSS rule).
- Exit tooltip is desktop only (`md:block`). Card stage sits above the status island (CRD-35).

## Light / dark

All controls pair `dark:` classes; the exit dialogue and paused notice use surface tokens. Amber paused notice has dark pairs.

## Direction

- Composer textarea uses `dir={direction}` from `useDirection()`.
- Exit button tooltip uses `start-0` (direction-aware); send button uses logical `end-3` and textarea reserves `pe-14` (owner-approved 2026-12-29, satisfying the Direction contract).

## Accessibility

- WCAG 2.2 AA target; 44 px targets on exit, resume, dismiss and mic.
- Dialog uses `useFocusTrap` (topmost trap only), Escape cancels, focus returns to the trigger.
- Live regions: errors are `role="alert"`, status lines `role="status"`.
- Progress ring is never a second accessible name; progress text is `aria-describedby`.
- Reduced motion: pulse/ring animations have `motion-reduce` fallbacks.

## Copy keys

`conversation` namespace: `chatInput.*`, `workspace.activity.exit*`, `workspace.activity.paused*`, `workspace.activity.ended*`, `workspace.voice.*`. `MicConsentModal` uses `conversation`/`common` keys.

## Scenarios and snapshots

CTR-01…CTR-05, CTR-11, CTR-12, PRC-06, CRD-22, CRD-24, CRD-42, MOD-08. No registered snapshots.

## Prohibited patterns

- Showing the active composer after an activity is ended or interrupted.
- A second exit dialog or a second mic control.
- Replacing the paused notice with `CardActionGrid` (D7).
- Moving progress into the exit button's accessible name.
- Hardcoded copy.
