# ImmiGO Cards — Phase 2 Build Plan (FINAL, builder-ready)

Audience: AI builder agent(s). Baseline: iteration 35 (Phase 1 complete, F-19 `protected`).
Supersedes: `ImmiGO_Cards_System_Phase_2_Implementation_Plan.md` (its test matrix P2-01..56 and findings 3.x are replaced by this file).
Companion: `ImmiGO_Cards_Phase1_Review_and_Phase2_Plan_v2.md` (rationale).

---

## 0. Rules of engagement (read first)

1. Follow `AGENTS.md`, `docs/CONSTITUTION.md`, `docs/CARDS-INVENTORY.md`, ADR-0007. F-19 is **protected**: every PR carries a change receipt, red test first, then green.
2. **No new dependencies, no migrations, no API/contract changes, no new recommendation surfaces, no new event names.** If you believe one is needed, STOP and report; do not proceed.
3. One PR per section below, in the order given. Each PR must be green on its own: `tsc`, ESLint, `vitest`, locale parity, governance check. Run `npm run verify` and the Playwright cards spec for PRs marked **[E2E]**; if local Supabase is unavailable, say so explicitly in the PR rather than claiming green.
4. The client never chooses or computes a recommendation. It renders what the server plan returns (`src/utils/recommendationActions.ts` is the only mapping layer).
5. Locales are `en-US`, `es-ES`, `fr-FR`, `ar-SA` (there is no `ar-AR`). Every new string goes in all four, under the existing `conversation.json` → `cards` namespace. No hard-coded user-visible text.
6. Desktop and mobile are both acceptance criteria in every UI PR (viewports 390×844 and 1280×800; plus ar-SA RTL).
7. Do not refactor beyond what a PR lists. Do not sweep the repo for RTL checks.

### Owner decisions assumed (confirm or override before building)
- **A1:** PR-3 (unfinished-interview guard) is approved. *If not approved, skip PR-3 and its tests T9–T11, E21.*
- **A2:** Card state is now **device-local** (localStorage + in-memory fallback). Go ahead and implement cross-device state.
- **A3:** No pre-interview "Briefing" card. `ExamIntro` is untouched.
- **A4:** No `completed` event (engine never reads it).

---

## 1. Verified code facts (do not re-derive)

| Fact | Where |
|---|---|
| Card types `daily_brief`, `resume_interview`, `interview_report`; slots `banner`, `sheet` | `src/utils/cards/cardTypes.ts` |
| Pure `cardReducer` / `resolveCards` | `src/utils/cards/cardPolicy.ts` |
| Brief record in localStorage `immigo.cards.daily:{userId}:{accountDate}` | `src/utils/cards/dailyBriefState.ts` |
| `recordShown` writes `recommendation-shown:{snapshotId}='done'` **before** awaiting the event | `src/hooks/useDailyBrief.ts` |
| `applyRecommendedAction` records `accepted` **first**, then starts | `src/hooks/useConversation.ts` (~L3341) |
| New standard starts happen inside the hook (`startStandardInterview` ~L2574; `applyRecommendedAction` calls it) | `useConversation.ts` |
| Server idempotency exists: unique `(user_id, snapshot_id, action_id, event)`, 23505 swallowed | `persistence.ts`, migration `20261129012051` |
| Whitelisted surface for cards: `welcome_banner` | handler + DB CHECK |
| Engine reads only `dismissed` and `overridden` from `recentEvents` | `recommendation/policy.ts` ~L500, ~L535 |
| Banner renders above the conversation; **sheet is an inline absolute overlay** inside `CenterPanel` (`absolute inset-x-0 bottom-20 top-12 z-20`), not a modal/portal | `CenterPanel.tsx` ~L289, ~L315 |
| `CardFrame` is a plain section (eyebrow/title/children) | `src/components/cards/CardFrame.tsx` |
| Icons: `lucide-react` already installed and used by report components | `package.json` |
| Tokens: Tailwind `art-blue`, `art-red`, `accent-cyan`, `star-white`, `deep-navy`, `immigo-gray` (CSS-var based, dark-mode aware) | `tailwind.config.*` |

---

## 2. Build sequence

```
PR-0 lockfile → PR-1 reliability → PR-2 primitives+Daily Brief → PR-3 guard ─┐
                                    PR-2 → PR-4 Resume+Report presentation ──┴→ PR-5 e2e+docs
```
PR-3 and PR-4 are independent after PR-2.

---

### PR-0 — Lockfile chore
- Regenerate `package-lock.json` so plain `npm ci` succeeds (it currently fails: lock out of sync; same in iteration 34). Use the repo's pinned Node/npm version. No `package.json` dependency changes.
- Done when: `npm ci && npx tsc --noEmit && npx vitest run` passes from a clean checkout.

### PR-1 — Reliability fixes (red tests first)

| ID | Change | File |
|---|---|---|
| D1 | Write `recommendation-shown:{snapshotId}` **only after** `recordRecommendationEvent(..., 'shown', 'welcome_banner')` resolves. On rejection leave unset so it retries next presentation. Server dedupe makes retry safe. | `useDailyBrief.ts` |
| D2 | In `applyRecommendedAction`, record `accepted` **after** the start call resolves successfully. On failure record nothing and surface the existing `cards.applyFailed` message. | `useConversation.ts` |
| D3 | Add a monotonically increasing request id in `useInterviewReport.load`; ignore results from stale requests. | `useInterviewReport.ts` |
| D4 | `report_requested`: clear `pendingAutoReportExamId`; if a different report is active, replace it deterministically (new id wins). | `cardPolicy.ts` |
| D5 | Daily Brief eyebrow: format `accountDate` with `Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })`; for `ar-SA` pass `numberingSystem: 'latn'` unless existing app convention says otherwise (follow `src/i18n` conventions if present). Never show raw ISO. Parse as a local date (split `YYYY-MM-DD`), not `new Date(iso)`, to avoid timezone day-shift. | `DailyBriefCard.tsx` |
| D6 | Document in ADR-0007: `useDailyBrief` owns the persisted record; reducer `daily` owns presentation; the coordinator is the only writer of transitions. Add test T8. No refactor. | `docs/adr/0007-*.md` |
| D7 | Add `src/hooks/useDirection.ts` returning `'rtl'` only for `ar-SA`; use it in all card components touched in PR-2..4. Do not change other components. | new hook |

Acceptance: T1–T8, T12–T14 pass; no behavior change otherwise. Update `docs/features.json` F-19 notes and add the change receipt.

### PR-2 — Card primitives and Daily Brief redesign

**Primitives (only new shared code), in `src/components/cards/`:**
- `CardFrame` (extend, keep props backward compatible): add optional `tone` (`'brief' | 'resume' | 'report'`), `icon` (lucide component), `dismiss` (`{ label, onDismiss }`), `compact` (boolean). Tone → accent classes from existing tokens only (brief: `art-blue`; resume: `accent-cyan`; report: `art-blue-700`/neutral). Dark-mode classes required.
- `CardActions` (new): renders `primary`, optional `secondary` (text-style), and layout rules below.
- `CardSkeleton` (new): pulse placeholder with the same min-height as the loaded card.
- `ReasonChips` (new): renders `reasons[]` as chips.

**Layout rules (desktop + mobile)**
- Container: `mx-4 sm:mx-6`, max-width equals the conversation column; never wider than the center panel.
- Actions: mobile = stacked full-width, primary first; `sm:` and up = row, primary at inline-start. Use logical utilities (`ms-/me-/ps-/pe-/text-start`), no `left/right` classes.
- Dismiss: icon button (lucide `X`), min 44×44 px hit area, `aria-label` from locale.
- Touch targets ≥ 44px for every interactive element.
- Banner mobile behavior: banner must not push the conversation below the fold. Use `compact` (title + primary CTA + dismiss, reasons/progress collapsed behind a "Details" toggle with `aria-expanded`) at `< sm`; expanded at `sm+`.
- Motion: no slide/translate animation when `prefers-reduced-motion: reduce` (use `motion-safe:` utilities).
- Loading: `CardSkeleton` while the plan/coach note loads, so no layout shift. Error: `role="alert"` message with a retry button; keep emitting `card_error`.

**Daily Brief content (all data already available)**
1. Eyebrow: formatted date (D5).
2. Title: server primary action `titleKey` (via `toRecommendationMessageAction`; unknown keys fall back to the safe default already in `recommendationActions.ts`).
3. `ReasonChips`: up to 3 chips from `primary.reasons[].code`, text from i18n key `recommendation.reason.<code>` **only if that key exists**; otherwise omit the chip (never show a raw code). Check existing locale files for the reason-key namespace used by the right panel and reuse it; do not invent a parallel namespace.
4. Secondary action (if the server returned one): text-style link.
5. Progress line: existing `weeklyProgress` and `coverage` strings (already localized).
6. Coach note: only when present; limited to 3 lines with "Show more" at mobile.
7. `degraded` plan: keep the existing "Based on limited data." line.
8. Engine off: keep current rule (Brief only when `coachNote` exists; no actions).
9. Primary CTA → `applyDailyBriefAction` (unchanged); dismiss → `useDailyBrief.dismiss` (unchanged; this emits the `dismissed` event the engine already reads).

Acceptance: T15, T16, T18; E19, E20, E24 (partial, see PR-5). Visual check at 390×844 and 1280×800 in light, dark, and ar-SA.

### PR-3 — Unfinished-interview guard [E2E] *(requires A1)*

Goal: a **user-chosen** new Standard Interview must not silently abandon an unfinished one.

Rules:
- Put the check **inside `useConversation.startStandardInterview`** (not at `App.tsx` call sites), because internal paths call it.
- Add an options argument `{ origin: 'user' | 'recommended' | 'resume' }`. Callers: `resume_mock_interview` → `'resume'`; engine-recommended `take_mock_interview`/`practice_english` flows → `'recommended'`; `handleWelcomeAction` (mode standard), `startOnboardingMode`, and RightPanel start callbacks → `'user'`. Default when omitted: `'user'` (fail safe).
- If `origin === 'user'` **and** `unfinishedStandardInterview` exists: do **not** start. Instead signal the existing Resume card's inline "start new" confirmation (reuse it; no new card type, no new reducer signal unless strictly required, and if required, add it to the unit tests and the F-19 inventory).
- `origin === 'recommended'` is never challenged (the server already considered the unfinished interview). `origin === 'resume'` is never challenged.
- Confirming "start new" proceeds exactly as today; declining returns to the previous state with no event emitted.
- F-19 invariants to add to `features.json`: (a) Resume outranks Brief (existing), (b) user-chosen new start with unfinished interview requires confirmation, (c) recommended and resume starts are never challenged, (d) `finish_for_now` still closes the sheet without a second prompt (existing).
- Enumerate **every** call site with `grep -rn "startStandardInterview\|handleWelcomeAction\|startOnboardingMode" src` and list each with its assigned origin in the PR description. Any site without an assigned origin fails review.

Acceptance: T9–T11; E21.

### PR-4 — Resume and Interview Report presentation

**Resume card:** adopt `CardFrame` tone `resume`; show `resumeSummary` ("{{answered}} answered · {{remaining}} remaining") as a prominent line; actions: Continue (primary), Start new (secondary, opens inline confirmation), no dismiss change. Error variant keeps current behavior with `role="alert"` and retry.

**Interview report (inline sheet):** keep the inline overlay architecture. Do **not** introduce a portal, `aria-modal`, or a bottom-sheet library.
- Sheet container (in `CenterPanel`, keep the same absolute overlay): add a sticky header inside the scrolled area with title and a visible close button (lucide `X`, 44×44), safe-area padding (`pb-[env(safe-area-inset-bottom)]`), and `overscroll-contain` so scrolling does not chain to the conversation.
- Focus: on open, move focus to the sheet heading (`tabIndex={-1}`); on close, return focus to the element that opened it (store `document.activeElement` at open). Escape closes the sheet (same handler as the close button, which dispatches `report_closed`). Do not trap focus (the composer remains visible below the overlay by design).
- Content order (reorder existing sections only): outcome (`ReportOutcomes`/`ReportSummary`) → score (`ReportScorecard`) → strengths (`ReportStrengths`) → next-step decision (`ReportDecision`) → details. Do not change data loading, `saveDecision`, or `continueDecision` semantics.
- Double-tap safety: decision buttons stay disabled while `savingExamIds` contains the exam (existing guard; test it).
- Desktop: content column max-width ~`max-w-2xl` centered; mobile: full width, `px-4`.
- Loading: `CardSkeleton`; error: retry button and `role="alert"`.

Acceptance: T17; E22, E23.

### PR-5 — End-to-end, docs, inventory
- Extend `tests/e2e/workspace-cards.spec.ts` (keep E1–E17 unchanged) with E19–E24; add a Playwright project matrix for 390×844 and 1280×800 and one run with `ar-SA`.
- Update `docs/plans/CARDS-INVENTORY.md`, ADR-0007 (D6, device-local decision A2, origin rules), `features.json` F-19, and the change receipt.
- Done when the full gate in §6 passes.

---

## 3. Locale keys (add to all four locales under `cards`)

Add only what the code needs; suggested keys: `details`, `hideDetails`, `showMore`, `dismissLabel`, `closeReport`, `retry`, `loading`, `confirmStartNewTitle`/`Body` only if the Resume card's existing confirmation strings are not reusable (reuse first). Run the existing locale-parity test; Arabic strings must be real Arabic, not English placeholders. If unsure of a translation, flag it in the PR for owner review rather than guessing silently.

## 4. Assets

No image or binary assets are required, and none should be added. Use `lucide-react` icons already installed (suggested: `Sparkles` brief, `RotateCcw` resume, `ClipboardCheck` report, `X` dismiss, `ChevronDown` details, `ArrowRight` CTA), the existing Tailwind color tokens, and the Inter font already configured. Do not add illustrations, fonts, or SVG files without owner approval.

## 5. Test list (write red first)

**Unit / hook (Vitest)**
- T1 `shown` flag not set when the event call rejects; set after success.
- T2 `shown` sent once across remount after success.
- T3 `accepted` not recorded when the start fails; recorded once on success.
- T4 report load: older slower request cannot overwrite a newer one.
- T5 reducer: `report_requested` clears pending auto-report.
- T6 reducer: requesting a report while another is active replaces it deterministically.
- T7 Brief eyebrow formats per locale (en/es/fr/ar), never raw ISO; date does not shift across timezones (e.g. `2026-12-03` stays Dec 3 at UTC−8 and UTC+13).
- T8 `useCardCoordinator` + `useDailyBrief` cannot disagree after present → act → dismiss → day rollover.
- T9 user-origin new start with unfinished interview → confirmation, no start.
- T10 recommended-origin start with unfinished interview → no challenge, starts.
- T11 resume-origin never challenged; default origin (omitted) behaves as `user`.
- T12 day rollover on focus/visibility/interval resets the Brief once.
- T13 `user_changed` clears all card state and the report cache.
- T14 `useDirection` returns `rtl` only for `ar-SA`.

**Component (Testing Library)**
- T15 `CardActions`: order primary → secondary → dismiss; 44px target classes present; stacked on mobile classes.
- T16 Brief: reason chip renders only when its i18n key exists; unknown code omitted; engine-off without `coachNote` renders nothing.
- T17 Report sheet: focus moves to heading on open; Escape closes; focus returns to opener; close button present.
- T18 Banner suppression precedence unchanged (sheet active, onboarding/handoff pending, session active, focus gate, lookup checking).

**E2E (Playwright; 390×844, 1280×800; one ar-SA run)** [E2E]
- E19 Brief → accept → session starts; exactly one `accepted` event.
- E20 Brief dismiss persists across reload on the same day; reappears next local day (mock clock).
- E21 *(A1)* unfinished interview: user-chosen start shows confirmation; Resume continues with no second prompt.
- E22 Report overlay on mobile: sticky header, close works, Escape/close return focus, conversation does not scroll behind.
- E23 Report decision double-tap saves once.
- E24 ar-SA: layout mirrored, no horizontal overflow at 390px, date renders correctly.

## 6. Definition of done (every PR and final)
- `npx tsc --noEmit`, ESLint, `vitest run`, locale parity, governance check: green.
- `npm run verify` and Playwright cards spec green for PR-3/4/5, or explicitly reported as not run with the reason.
- F-19 invariants, `CARDS-INVENTORY.md`, ADR-0007 updated; change receipt per PR.
- Manual check at 390×844 and 1280×800, light/dark, en-US and ar-SA; screenshots attached to PR-2 and PR-4.
- Diff contains no new dependency, migration, surface, event name, or API change.

## 7. Stop-and-ask conditions
Stop and report (do not improvise) if: a PR needs a migration, new dependency, new surface/event, or contract change; an `origin` cannot be assigned to a start call site; the reason-key i18n namespace for chips does not exist; Arabic copy is uncertain; or a protected F-19 invariant would be weakened.

## 8. Explicitly out of scope
New table, new surfaces, server idempotency work, pre-interview Briefing card, `completed` event, cross-device card state, repo-wide RTL sweep, new illustrations or fonts, bottom-sheet/portal/modal rewrite of the report.
