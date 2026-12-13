# PR-C — Card stage, Session Summary §5.8 and the shared `applyAndStart` flow

**Branch:** `dev` (started after PR-B `fe25e78`)
**Date:** 2026-12-13
**Status:** PR-C is complete for the client card stage, Session Summary card,
Welcome Back card come-back line, `applyAndStart` shared flow, four-locale copy,
and E2E selector updates. No database, engine, or API contract changes.

## What is done

| Task | State |
|---|---|
| `useCardFit` hook: pure `cardAvailableHeight`/`chooseCardTier`/`cardFitMode` + measured hook with `measure` seam | done, 10 tests |
| `cardStageContext.ts`: extracted stage context (`CardStageState`, `CardStageContext`, `useCardStageState`) | done |
| `CardStage.tsx`: stage wrapper, inert/aria-hidden chat, scrim + 6px blur on centre, heading focus (`data-card-heading`), Esc dismiss, composer focus return | done, 8 tests |
| `CardFrame.tsx`: tier-driven compact padding, `data-p` tiers, Details view, fixed footer | done |
| `CardHost.tsx`: card wrappers `flex min-h-0 w-full flex-col`, removed `compactBanner`/`conversationLength` | done |
| `FocusOnboardingCard.tsx`: renders inside `CardFrame` (`id="focus-onboarding-card"`), composer stays mounted/disabled | done |
| `ActivityExitButton.tsx`: `progress` prop, `aria-describedby`, spinner/busy via `disabled`, 44×44 target | done |
| `CardActionGrid.tsx`: one row of up to 3 equal columns, single button full width | done |
| Session Summary §5.8: option-label/action helpers, up to 3 grid options, recommended line, finish link, overflow options, todayProgress/setPlan/comeBack/tomorrow, `data-p` tiers, dismiss on successful apply | done, 7 tests |
| Welcome Back: come-back line (`welcome-come-back`), actions/error/choose menu in CardFrame footer, `data-p` tiers, dismiss on success | done, 6 tests |
| `App.applyAndStart`: settings snapshot/rollback, stale handling, toast, mobile switch, mock/English/resume run on standard row | done |
| `handleAcceptRecommendedAction` wraps `applyAndStart` for RightPanel; `applyDailyBriefAction` calls it and marks the brief acted | done |
| `src/index.css`: stage tier hiding, `--status-review-300/600/700`, `status.review-*`, `exit-ring` keyframes/animation | done |
| `tailwind.config.js`: `status.review-*` tokens | done |
| Four-locale copy (en-US/es-ES/fr-FR/ar-SA): `startedToast`, `frameBack`, `todayProgress`, `nextSetLine`, `composerLocked`, `exitProgressInterview`, `exitProgressSet` | done (11 additions/4 deletions per file) |
| E2E `workspace-cards.spec.ts`: `card-banner-slot`/`card-sheet-overlay` → `card-stage`/`card-stage-card`, tier-based compact assertions | done |
| Locale diff: 44 insertions / 16 deletions across 4 files; no full rewrite | done |

## Tests added

| File | Tests |
|---|---|
| `src/hooks/__tests__/useCardFit.test.tsx` | 10 (tier/mode rules, escalation, reset, scroll report) |
| `src/components/cards/__tests__/CardStage.test.tsx` | 8 (inert/blur/scrim/Esc/focus-return/measure) |
| `src/components/cards/__tests__/SessionSummaryCard.test.tsx` | 7 (§5.8 options, recommended, finish, come-back/today/tomorrow, legacy fallback) |
| `src/components/cards/__tests__/WelcomeBackCard.test.tsx` | 6 (come-back line, apply/dismiss, Not now) |

## Tests updated

| File | Change |
|---|---|
| `src/__tests__/App.cardCharacterization.test.tsx` | CenterPanel mock `sheetCard` → `stageCard` |
| `src/components/__tests__/ViewportAndInput.test.tsx` | `z-card` assertion moved from CenterPanel to CardStage |

## Migration notes

No database, schema, or migration changes in PR-C. `npx supabase db reset` applied all migrations through M-5 (from PR-B). `npm run db:verify` and `npm run docs:db:check` pass; `docs/DATABASE.md` is up to date.

## Golden table: TypeScript beside the asset

Not applicable — PR-C is client UI only; no engine or plan behaviour changes.

## Asset acceptance self-assessment

- **Card stage z-index:** card 40 < popover 55 < modal 60 < toast 70; only Interview Report body scrolls (D-7).
- **CardFrame:** `role="dialog" aria-modal="false"`, heading focus target, optional `subtitle`/`details`/`footer`, tier-driven compact padding; `compact` prop removed.
- **Stage tier hiding:** `.card-stage[data-tier='1'] [data-p='3']` and `.card-stage[data-tier='2'] [data-p='2']/['3']` are `display:none`.
- **CardActionGrid:** one row of up to 3 equal columns at every width; single button full width; never a 2+1 wrap.
- **FocusOnboardingCard:** renders inside `CardFrame`, composer stays mounted/disabled with `data-testid="composer-locked-announcement"`.
- **Exit ring:** `status-review-300/600/700` tokens, `progress` clamps 0–100, `aria-describedby`, spinner/busy via `disabled`, 44×44 target.
- **Summary options:** `next_set`/`quick_quiz`/`bonus` → `start_mode` with the ended mode; `switch` → opposite mode; `mock` → `take_mock_interview`; `english` → `practice_english`; `finish` → `onFinish`. All via `applyAndStart`.
- **`applyAndStart`:** snapshot only changed settings, patch via `updateUserSettings(..., { requireDatabase: true })`, rollback on failure, returns `'stale'|'save_failed'|'start_failed'|'started'`, toast + mobile switch on success.
- **a11y:** Esc only when `onDismiss`, focus returns to composer on close, `inert`/`aria-hidden` chat, heading focus on open.

## Gates run

| Gate | Result |
|---|---|
| `npm run verify:governance` | exit 0 — 19 features, 230 test mappings |
| `npm run db:verify` | pass |
| `npm run docs:db:check` | up to date |
| `npm run lint` | exit 0 |
| `npm run typecheck:test` | exit 0 |
| `npx vitest run --no-file-parallelism` | 178 files passed, 1 skipped; **1593 passed, 2 skipped, 0 failed** |
| `npm run build` | exit 0 (pre-existing `index` chunk > 1500 kB warning only) |

## Deviations

- `cardStageContext.ts` extracts the stage context into its own file so `CardStage` and `CardFrame` share one context; `CardStage.tsx` no longer defines its own local context.
- `SessionSummaryCard` renders `comeBack` and `tomorrow` as independent blocks (not a ternary) so both can appear when both are present.
- E2E compact assertion uses `data-tier` instead of the removed `data-compact` attribute.
- The pre-existing `App.cardCharacterization.test.tsx` CenterPanel mock was updated to accept `stageCard` instead of `sheetCard`.

## Stop-and-ask items

- None. All behaviour is additive (new card UI and shared start flow); no API contracts, schema, or protected behaviour changed.
