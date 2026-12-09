# R2 change receipt — panel primitives driven by layout; apply to left and right panels

Date: 2026-12-08
Code commit: `f10af37` (local `dev`, not pushed). Stacked on `696c381` (R0 receipt). R0 and R1 are merged on `origin/dev` up to `36cf12c`; `696c381` and `14488f9` are local only.
Feature ID: F-19 workspace card system, PR-1 panel foundation (remediation R2). Not yet merged.
Plan: `docs/plans/ImmiGO_Iteration_38_Remediation_Plan.md` §2 R2; design `docs/plans/ImmiGO_Workspace_Layout_Learning_Controls_Build_Plan_FINAL.md` §3.1, §3.3.

## Behavior change
- `PanelLayoutProvider` (in App) provides `isOpen`, `toggle`, `setOpen` and `deviceClass` through `panelLayoutContext`. `usePanelLayout` throws if no provider is present. `useWorkspaceLayout` gains `setOpen`.
- `PanelSection` and `PanelSubsection` take `layoutKey` (not the reserved `key` prop, which previously never reached the component). Expansion is read and written through the context; the primitives keep no expansion state.
- Header structure: `<section>` → header `<div>` containing `<h2|h3><button aria-expanded aria-controls?>…</button></h2>` and, as a sibling, the help trigger. Clicking help does not toggle. `aria-controls` is set only while open. Body content mounts only while open. No `button` nests inside a `button`.
- LeftPanel: the five expansion `useState`s are removed. Performance & Exports and USCIS Knowledge Bank are sections. Session Analytics, Study Bank and Official Media are subsections. Collapsed-rail shortcuts call `setOpen`.
- RightPanel: Recommended next step, Learning modes (with Question bank as a subsection), Learning profile, Learning goals (still hidden in Standard) and Session utilities are sections, in the original order. Profile save status moves into the section body.
- Icons: `right.controls` → `Wrench` (was `RotateCcw`); `card.resume` → `History` (was `RotateCw`); `card.interviewReport` → `ClipboardCheck` (was `ClipboardCopy`). LeftPanel and RightPanel read identity icons from the registry.
- Ratchet baseline shrinks 25 → 20.

## Files
`src/App.tsx`, `src/components/LeftPanel.tsx`, `src/components/RightPanel.tsx`, `src/components/panels/{PanelSection,PanelSubsection,PanelDisclosure,PanelLayoutProvider,panelLayoutContext,index}.ts(x)`, `src/components/panels/__tests__/{PanelLayoutTestProvider.tsx,PanelSection.test.tsx}` (new), `src/components/__tests__/{PanelHeaders,RightPanel}.test.tsx`, `src/constants/iconRegistry.ts`, `src/constants/__tests__/{iconRegistry.test.ts,iconRegistry.ratchet.json}`, `src/hooks/useWorkspaceLayout.ts`.

## Tests
- New: `PanelSection.test.tsx` (11 tests): heading and aria-expanded, layoutKey test id, collapsed unmounts body and drops aria-controls, click toggles through the context, toggle called with the key, help is a sibling and does not toggle, no nested buttons, native button, §3.1 surface classes, RTL row reversal in ar-SA, throws without provider, subsection surface.
- New: report-refresh gate test in `PanelHeaders.test.tsx`: the 60 s interval is registered only while the archive is open.
- Changed, with reason:
  - `PanelHeaders.test.tsx` and `RightPanel.test.tsx` render panels inside a test-only provider harness (`PanelLayoutTestProvider`), because panels now read layout from context. PanelHeaders uses the §3.5 desktop-tall defaults. RightPanel opens all panels, since profile and goals are closed by default. Assertions are unchanged.
  - One RightPanel ordering test now targets the question-bank subsection button, because its legend shares the text "Question bank".
  - PanelHeaders' `fetchProgressReports` mock now returns the service shape `{ reports, nextCursor }`. The previous `[]` mock surfaced as an unhandled error once the archive was open.
- Red and green: the new primitive tests were written against the new API. Before implementation the spec was the plan; I did not capture a separate red run for R2. This is a gap; see deviations.

## Gate results (clean clone of `f10af37`; `.env` with placeholder values; local Supabase on 55321/55322)

| Command | Exit | Result |
|---|---|---|
| `npm ci` | 0 | |
| `npm run lint` | 0 | |
| `npm run typecheck:test` | 0 | |
| `npm run build` | 0 | built in 41.65 s |
| `npm run verify:governance` | 0 | |
| `npx supabase start` / `db reset` | 0 / 0 | |
| `npm run db:verify` | 0 | Database governance passed |
| `npm run docs:db:check` | 0 | docs/DATABASE.md is up to date |
| `npx vitest run` (full, DB up) | 0 | 144 files passed, 1 skipped; 1258 tests passed, 2 skipped |
| `npm run test:perf` | 0 | 1 passed |
| `npx vitest run tests/integration` | 0 | 5 files passed, 1 skipped; 25 tests passed, 2 skipped |

Not run: Playwright (`npm run test:e2e`) and screenshots. R2 is a UI phase, and the plan asks for screenshots. Not done here. Keyboard activation (Enter and Space) is covered by native-button semantics in unit tests only; the browser check belongs to the R3 Playwright pass.

## Deviations from the plan (not done or changed)
1. **Help content and structured popovers:** help is still the current `HelpPopover` with a body string. Structured content is R3.
2. **Question Bank Mastery is not a subsection:** `CategoryMastery` (reverted to iteration 37 in R0) has its own `h3` header. Wrapping it would duplicate the heading. It is redesigned in PR-2. `left.questionMastery` is in the defaults but has no toggle yet.
3. **ReportArchive keeps its own header:** the Daily Progress Reports toggle is driven by `left.dailyReports` through its existing `isOpen`/`onToggle` props. It is not a `PanelSubsection`. Its 60 s refresh still pauses while collapsed.
4. **Session utilities title kept:** the title stays "Session Utilities" (no new string). The plan calls it "Controls".
5. **Ratchet remaining (20):** `App.tsx` BookOpen and SlidersHorizontal (app-shell identity icons, not panel code); `AccountSettingsPage` and `AuthPage` User (profile versus account split not done); `AccountSettingsPage`, `InviteFriendsModal`, `HelpSupportModal` and `MobileMenuOverlay` Copy/Share2/Settings/CreditCard (outside panels); `Header` Settings and Bell; `NotificationsPanel` Bell; `SubscriptionModal` CreditCard; `CategoryMastery` Target (iteration-37 file, PR-2); `ReportStrengths` Target and `FocusOnboardingCard` Target (report and focus identities, not migrated in R2); `HelpPopover` and `ReportOutcomes` CircleHelp (help trigger and a utility glyph). Each needs a separate decision.
6. **Surface tokens:** §3.1 tokens (`panel-section-surface` etc.) were not added to `tailwind.config.js`. Primitives use existing palette classes. The config belongs to R3's file list.
7. **Sticky headers:** only LeftPanel's top-level sections are sticky (`stickyHeader`). RightPanel headers scroll normally, as before.
8. **Separators:** RightPanel's section dividers were kept.
9. **Features and ADR not updated:** `docs/features.json` (protected) and the ADR still describe R1 as pending. R2 needs your approval to update them. I did not change them in this commit.
10. **No screenshots, no Playwright** (see above).

## Risk / rollback
The panels now depend on the layout provider. A missing provider throws, so any render path that skips App's provider will fail loudly (App's mobile and desktop branches are both wrapped). Rollback: `git revert f10af37`. That restores the local-state panels and the iteration-38 `key` prop primitives, which are not used anywhere else.

## Docs updated
This receipt only.
