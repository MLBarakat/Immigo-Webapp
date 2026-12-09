# ImmiGO — Iteration 38 Remediation Plan (stabilize, then finish PR-1)

Baseline: **iteration 38**, branch **`dev` only**. Parent plan: `ImmiGO_Workspace_Layout_Learning_Controls_Build_Plan_FINAL.md` (still the source of truth for design; where this file and it differ on *how to repair what iteration 38 broke*, this file wins). Assessment this plan responds to: `Iteration_38_Build_Assessment_Workspace_Layout_Plan.md`.
Verified: ✔ (read or run). **[VERIFY]** = builder must confirm first.

## 0. Evidence that drives the plan

| Fact | Evidence |
|---|---|
| Iteration 37 is healthy on the touched areas | Running `cards`, `RightPanel`, `onboarding`, `WelcomeModal` tests on it37 → **11 files, 97/97 pass** ✔ |
| Iteration 38 regresses them | Same area on it38 → **23 tests fail** (WelcomeModal ×6, LearningGoalStep ×5, RightPanel ×6, CardHost ×2, Daily Brief sections ×4) ✔ |
| Toolchain red | `npm ci` fails (lock out of sync); `tsc` errors in `RightPanel`, `WelcomeModal`, `LearningGoalStep`, `ProfileQuestion`; ESLint errors in `ProfileQuestion` ✔ (the `onnxruntime-web` typing error may be caused by the scratch install, **[VERIFY]** on a clean `dev`) |
| Files changed it37→it38 outside the planned PR-1 scope | `DailyBriefCard.tsx` (dropped `CardActions`, `ReasonChips`, `conversationLength`, sections), `CategoryMastery.tsx` (per-row expand removed, unused `_…Count` vars, state desynced from prop), `LearningGoalStep.tsx` (stub), `ProfileQuestion.tsx` (new stub), `useConversation.ts` (catch-up effect), `mockExamService.ts`, `liveProgressService.ts`, `useDailyBrief.ts`, `RightPanel.tsx` |

## 1. Decision: repair in place, but revert the unplanned/partial work

**Keep** (correct or close): the migration; `settingsToRow` exclusion; `computeDefaultLayout` and its tests; icon registry skeleton; z-index token values; `HelpPopover` core (portal, flip/shift, sheet); `useDailyBrief`/`fetchWeeklyProgressStats` test-version scoping (small, additive).
**Revert to the it37 version, then re-do properly in its own PR:** `LearningGoalStep.tsx`, delete `ProfileQuestion.tsx`, `DailyBriefCard.tsx`, `CategoryMastery.tsx` (and its test), and the **catch-up effect** in `useConversation.ts` (it is PR-3 scope, has bugs, see D-12). Any it38 change in `RightPanel.tsx` that is not a deliberate PR-1 edit is reverted; the builder diffs it37↔it38 and lists each hunk kept or reverted in the PR.
**Rule for all PRs below:** a PR may not turn a previously passing test red. Tests are changed only when the plan says behavior changes, with the reason in the PR description.

## 2. Phases (one PR each, in order, all into `dev`)

### R0 — Make `dev` green and honest  *(small PR, merge first)*
Goal: lint, typecheck, unit tests and build pass; no behavior change beyond reverts.
1. **Lock file:** regenerate `package-lock.json` with the same Node/npm as CI (`npm install` then confirm `npm ci` succeeds from a clean clone). No version bumps. If `@aws-cdk/toolkit-lib` etc. appear as new entries, explain which dependency pulled them; if an unrelated `package.json` change is the cause, stop and ask.
2. **Reverts per §1** (`LearningGoalStep`, `ProfileQuestion`, `DailyBriefCard`, `CategoryMastery` + test, catch-up effect). `ReasonChips`/`CardActions` imports restored.
3. Keep `ViewportAndInput.test.tsx` z-token update (popover 55 < modal 60).
4. Fix any remaining `tsc`/lint errors; **[VERIFY]** the `onnxruntime-web` typing error on a clean checkout.
5. **Replace misleading records:** correct ADR 0009 status to "Partially implemented — see remediation plan" and list only what is verified; remove the layout-persistence claim from `features.json` until R2 lands; delete or archive the stale `CHANGE_RECEIPT.md`/`E1-CHANGE-RECEIPT.md` into `docs/receipts/` with their dates; add a correct receipt for R0.
6. **Process gate:** add `scripts/verify-adr-claims` is NOT required; instead add a PR template checkbox "Every ADR/receipt bullet names a test or a manual check" (documentation only).
Acceptance: `npm ci`, `npm run lint`, `npm run typecheck:test`, `npx vitest run` (full), `npm run build`, `npm run verify:governance` all exit 0; the 23 failing tests pass again; screenshots not needed.

### R1 — Core correctness of layout state  *(fixes D-2, D-5, D-6, D-7, D-8)*
Files: `src/utils/layout.ts`, `src/hooks/useWorkspaceLayout.ts`, `src/services/userSettingsService.ts`, `src/types/settings.ts`, `src/context/AuthContext.tsx`, `src/App.tsx`, tests.
1. **Key semantics:** rename `left.collapsed`/`right.collapsed` to **positive state** `left.open` / `right.open` (default `true`). `App` passes `isCollapsed={!isOpen('left.open')}`. `isFocusMode = !leftOpen && !rightOpen`; Focus writes both keys in one patch. Mobile map does **not** contain `*.open` keys (mobile uses the three tabs). Migration of existing saved values: none needed (feature not yet live); the reader ignores unknown/legacy keys.
2. **Per-device-class model:** layout state is `{ v:1, desktop:{…}, mobile:{…} }`. The hook reads and writes **only `layout[deviceClass]`**. `patch`/`toggle` take the active class. `patchWorkspaceLayout(supabase,userId,deviceClass,patch,seenRev)` merges only into that class. Defaults are merged **at read time per key** (`saved[key] ?? defaults[key]`), never stored in state; delete `layoutDefaultsToWorkspace` (or make it return `{v:1,desktop:{},mobile:{}}`). Unknown keys and non-booleans are dropped on read **and on write**; payload capped (4 KB) before sending.
3. **Cache and account switch:** key `immigo.layout.v1:{userId}`; load on `userId` change (effect, not only initializer); the cache-write effect writes only for the **current** `userId` and never during a user transition; on sign-out/account change cancel the flush timer and discard pending patches **without** flushing them to the new user.
4. **CAS correctness:** the update uses `.select('workspace_layout_rev')` and treats **0 returned rows as a conflict**. Missing row (`maybeSingle` returns null on read): insert-if-missing via a targeted insert of `user_id` + layout is NOT allowed (settings row owns other defaults), so instead **defer**: keep the patch queued and retry after the next settings load (the row is created by `AuthContext` on first sign-in). After success the hook sets `serverRev` from the returned row. Conflict → refetch → per-key re-merge → retry ≤ 3 → leave local value and set `writeFailed` (retry affordance, non-blocking, no toast spam).
5. **Unmount flush:** a separate effect with an empty dependency list performs the final flush through a ref to the latest `flushWrites`; it must not run on `serverRev`/callback identity changes and must not flip `isMountedRef` except on true unmount.
6. **Parse safety (D-5):** `userSettingsRowToSettings` accepts `object | string | null` for `workspace_layout` through one shared `parseWorkspaceLayout(raw)` that returns a validated layout or `null` and **never throws**; fix the row type to `unknown`. Same function used by hook, service and realtime handler.
7. **Realtime merge:** in the existing `user_settings` realtime handler in `AuthContext`, expose the incoming `workspace_layout`/`workspace_layout_rev` to the hook (via `userSettings` context value, no new channel). The hook merges per key (remote wins unless that key is pending locally) and updates `serverRev`.
8. **Height bucket (D-8):** compute once per mount with `useState(() => readHeightBucket())`; remove the dead `'mobile'` return; add `veryShort` handling for desktop (collapse Performance and Recommended Next Step per the parent plan); measure the panel region height (`ResizeObserver` once on first layout) instead of window height **[VERIFY]**, falling back to `visualViewport.height - headerHeight`. A device-class flip mid-session switches the active map but does **not** re-apply defaults to keys that are saved.
Tests (red first): hook — saved wins, defaults per key, defaults not persisted, per-class isolation (toggle on mobile leaves desktop untouched), account switch no leak, pending writes cancelled on user change, coalescing 400 ms, ordered patches, unmount flush once, offline retry; service — CAS conflict (0 rows) retries, two devices/different keys both survive, third failure keeps local, missing row defers, payload > 4 KB rejected locally, `settingsToRow` never includes layout (**T-1.7**); `parseWorkspaceLayout` with object, string, garbage, null, wrong types; `AuthContext` realtime merge; App first paint: with no saved layout, **both panels are open on desktop** and Focus collapses both (regression for D-2).
Acceptance: all above pass; E2E (R3) later proves it in a browser.

### R2 — Panel primitives driven by layout; apply to both panels  *(fixes D-4, rest of PR-1)*
Files: `src/components/panels/*`, new `PanelLayoutContext`, `LeftPanel.tsx`, `RightPanel.tsx`, locales, tests.
1. **Context:** `PanelLayoutProvider` (in `App`) exposes `isOpen(key)`, `toggle(key)`, `deviceClass`. Primitives use it. No local `useState` for expansion.
2. **Primitive API:** prop renamed **`layoutKey`** (never `key`); `data-testid="panel-section-{layoutKey}"`; header is a `<div>` containing a toggle `<button>` **and, as a sibling,** the help trigger (no button-in-button; clicking help never toggles); toggle has `aria-expanded`, `aria-controls`, 44 px hit area, focus ring; body unmounts content only when collapsed and the section is not performing work (keep mounted-but-hidden for sections with timers/fetches, **[VERIFY]** `LeftPanel` report refresh interval so reports still refresh, or pause it while collapsed deliberately and document).
3. **Help slot:** accepts `help={{ label, title, structured }}` using the structured popover content (see R3); remove `helpBody` string props.
4. **Apply:** Left — Performance & Exports (`left.performance`), USCIS Knowledge Bank (`left.knowledgeBank`), subsections Session Analytics, Question Bank Mastery, Daily Progress Reports, Study Bank, Official USCIS Media. Right — Recommended Next Step, Learning Modes (with Question Bank subsection containing test version + English toggle), Learning Profile, Learning Goals (still hidden in Standard), Controls. Preserve order, content and behavior; replace the six `LeftPanel` `useState`s. Surfaces per parent §3.1 with the tokens listed there; selected states keep existing blue classes.
5. **Icons:** panels read `IDENTITY_ICONS`; migrate the 25 baseline violations by file: sections/cards to registry keys, true actions (`Copy`, `Share2`, `Settings`, `Bell`, `CreditCard`) added to `UTILITY_ICONS` **only if used as an action, not as an identity**. Resolve `RotateCcw`/`RotateCw` look-alikes (choose visually distinct: e.g. controls `Wrench`, resume `History`), `ClipboardCopy` → `ClipboardCheck`, split `User` (profile) from account. Ratchet baseline must shrink; list the remaining entries and why.
Tests: each section toggles by mouse/Enter/Space; `aria-expanded` matches; help click does not toggle; per-class persistence; both panels first-visit table (T-1.10, T-1.11); surfaces classes present, selected classes unchanged (T-1.12); registry/ratchet (T-1.13); RTL mirroring; reports still refresh.

### R3 — Layering, cards, popovers  *(fixes D-3, D-9, rest of PR-1)*
Files: `tailwind.config.js`, all raw-z files, `CenterPanel.tsx`, `CardFrame.tsx`, `CardHost.tsx`, `HelpPopover.tsx`, locales, tests, `tests/e2e/workspace-layout.spec.ts`.
1. **z-index:** migrate every raw value to tokens: `z-50` overlays → `z-modal` (9 files), `z-[60]` overlays → `z-modal`, mode-decision dialog `z-[70]` → `z-modal`, session-replaced `z-[100]` → add `critical: 80` token above toast, `ProgressReportViewer` `z-[51]` → `z-card` or `z-modal` per context **[VERIFY]**. Keep component-internal `z-0/10/20` on an explicit allowlist. Add the scan test (T-1.14): fails on any new `z-[0-9]` or `z-(10|20|30|40|50)` in `src/**/*.tsx` outside the allowlist. Update `ViewportAndInput` token assertion.
2. **Cards over island/Focus:** `card-banner-slot` and sheet slot positioned with `z-card`; no ancestor between them and the island creates a conflicting stacking context **[VERIFY]**; remove `max-sm:pt-16` from `CardFrame`; dismiss uses `end-3` (RTL); card body is the scroll owner (`min-h-0 overflow-y-auto overscroll-contain`) with sticky action row and bottom padding; composer never covered; `dvh/svh` and safe-area, no fixed px heights. While a card shows, island and Focus must not receive clicks through it.
3. **HelpPopover fixes:** localize "Options / When to use it / Good to know" and the close `aria-label` (four locales); `options?.length ? … : null` (no literal `0`); position in `useLayoutEffect` (no first-paint jump); outside click closes **without** stealing focus (focus returns to trigger only on Escape or close button); trigger ≥ 44×44 hit area (visual size can stay 28 with padding); body scroll lock for the mobile sheet; close on modal open, section collapse, panel collapse and route change (listen to a small `PopoverRegistry` or a layout-context "close all" signal); fix the `<p>` in `<p>` nesting; both popover and sheet share one `aria-controls` target only while open; RTL flip tests at all four edges; `visualViewport` offset used for positioning (keyboard open on mobile).
4. **New help content (requirement 5):** Performance & Exports, USCIS Knowledge Bank, Recommended Next Step — structured (purpose, options, when to use, good to know), all four locales, parity test, ar-SA contains Arabic script; migrate the three existing popovers to the same format.
Tests: T-1.14–T-1.20; **E2E E-1.1–E-1.4** at 1280×800, 1280×700, 1024×600, 390×844 plus one ar-SA run (add viewport matrix; only a desktop-Chrome project exists today).
Acceptance: popover above cards/panels, below modals; no modal under a popover; first-visit headers visible without panel scroll in all four viewports; card scrolls and is never behind the island/Focus.

### R4 — Honest PR-1 closure
Update ADR 0009 to match the code, `features.json`, receipt; screenshots (desktop/mobile, light/dark, LTR/RTL); db tests T-1.8/T-1.9 (`db:verify`, owner-only RLS, constraint rejects non-object and > 4096 bytes); run the whole gate and paste output. Only then proceed to PR-2/PR-3 of the parent plan (their sections stand unchanged, with the additions below).

## 3. Carry-overs into PR-2 / PR-3 (so the same mistakes do not return)
- **Profile questions (PR-3):** build `ProfileQuestion` from the working it37 `LearningGoalStep`, not from scratch; first step is a **characterization test** that snapshots option ids, labels and keyboard behavior of the current Welcome Modal; the shared component must pass it unchanged.
- **Catch-up (PR-3):** re-introduce with fixes: query the **latest report for today's account-local date** (`.eq('date', today)`, not an unfiltered `maybeSingle`, which errors with multiple rows); run when `sessionId` becomes available (the once-flag is set only after a real attempt); generate through `generatePeriodicProgressReport` (serialized), not a direct `completeSession`; also generate when **no** report exists for today but a completed exam exists today; skip when an unfinished exam is active.
- **Report trigger (PR-3):** exclude `standard` from the 10-answer milestone; trigger on `examCompleted` and explicit "Start new" only (parent §4 PR-3 A). The 10-answer block currently fires for every mode.
- **Weekly goal (PR-3):** wire `initializeWeeklyGoalIfUnset` and `patchSettingsColumns` (currently unused) with tests; rename user-facing strings in four locales and the Lambda prompts.
- **Mastery / Brief (PR-2):** start from the it37 components; each ADR/receipt claim maps to a named test.

## 4. Traceability: defect → task
| Defect (assessment) | Fixed in |
|---|---|
| D-1 profile questionnaire stub | R0 (revert) → PR-3 (rebuild) |
| D-2 inverted collapse + shared device maps | R1 steps 1–2 |
| D-3 popover above `z-50` modals | R3 step 1 |
| D-4 primitives (`key` prop, no hook, nested button) | R2 steps 1–3 |
| D-5 `JSON.parse` of jsonb | R1 step 6 |
| D-6 account-switch leak | R1 step 3 |
| D-7 CAS false success, rev, unmount flush | R1 steps 4–5 |
| D-8 height bucket, dead branch, veryShort | R1 step 8 |
| D-9 popover localization/`0`/layout effect/focus/size/scroll lock/close rules | R3 step 3 |
| D-10 stale receipts, ADR overclaims | R0 step 5, R4 |
| D-11 icon contract weakened | R2 step 5 |
| D-12 catch-up bugs, 10-answer for Standard | R0 (revert) → PR-3 |
| Toolchain red (`npm ci`, tsc, lint) | R0 |
| Missing tests T-1.* / E2E | R1–R4 |

## 5. Edge cases this plan now covers (add a test for each)
New user with no `user_settings` row (layout write deferred); two tabs same device; device class flips mid-session; corrupt/oversized server layout (dropped on read, never retried forever); offline writes queue and retry with a non-blocking indicator; section with nothing to show (header stays); popover open while its section/panel collapses, a modal opens, or the route changes; RTL flips; zoom 200%/large font (first-visit table verified at 320 px wide and 200% zoom); focus mode unavailable below 768 px (no Focus button, no `*.open` keys); remote update arriving while a local toggle is pending.

## 6. Gates (every PR)
`npm ci` (clean clone), `npm run lint`, `npm run typecheck:test`, `npx vitest run` (**full suite**, not a subset), `npm run verify:governance`, `npm run build`; `npm run db:verify` + `npm run docs:db:check` when a migration/DB test exists; Playwright for R3/R4 with the viewport matrix. Paste commands and exit codes; state plainly anything that did not run. No dependency, migration, RPC, surface/event or contract change beyond what the parent plan lists; stop and ask otherwise.

## 7. Out of scope
New features beyond the parent plan; renaming `ar-SA` or DB/API field names; writing `abandoned` exam status; visual redesign beyond parent §3.1.
