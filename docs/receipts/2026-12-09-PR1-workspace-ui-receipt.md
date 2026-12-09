# PR-1 Change Receipt — Workspace UI

Feature IDs: F-04, F-06, F-17, F-19
Plan: `docs/plans/ImmiGO_Workspace_and_Reporting_Final_Build_Plan.md` §5 (W-2 … W-11)
Branch: `dev` (start SHA `20234388e7f40c9b3e176e43f75d6b70cc2a5ed5`)

## Behavior change

- Status ladder tokens (`unseen`, `learning`, `shaky`, `solid`, `mastered`, `lapsed`) added to Tailwind and CSS variables; `toLadder`/`ladderClasses` map every engine status.
- Question Bank Coverage: collapsed preview shows totals, one stacked bar and a link; expanded rows show wrapping titles, ladder counts, a due badge only above 0, weakest as icon + text, and a separate bar block.
- Today's Analysis: attempt-level stacked bar for today's answers; bank-progress bar removed; zero values read "Not measured".
- Daily Brief: navy metric row, up to two priorities plus due, recommendation panel with a guarded Start, collapsed reasons, mobile Details driven by `useMediaQuery` (no `window.innerWidth`).
- Right panel: Recommended next step with stale/save/start guards, Learning Modes (learn-how + Question Bank), collapsed Learning profile with inline Edit, Learning Goals (focus areas + weekly goal), Clear Conversation with a focus/Escape-trapped confirmation.
- Weekly goal: initialized once per user only when the target is null, the timeframe is answered and a proposed target exists.
- Copy renames (display text only) across all four locales: Interview Simulation, Library/Controls, Performance & Reports, Today's Analysis, Question Bank Coverage, Study Materials, Weekly Learning Goal, Clear Conversation, ladder values.
- `BankProgressBar` and its test were deleted because the bank bar moved into Coverage.

## Files changed

New: `src/utils/statusLadder.ts`, `src/components/charts/SegmentBar.tsx`, `src/components/onboarding/ProfileQuestion.tsx`, `docs/GLOSSARY.md`, tests for the ladder, SegmentBar, retired terms, and the disclosure preview.

Deleted: `src/components/analytics/BankProgressBar.tsx`, `src/components/analytics/__tests__/BankProgressBar.test.tsx`.

Modified: `src/App.tsx`, `LeftPanel`, `RightPanel`, `DailyBriefCard`, `CategoryMastery`, `SessionAnalytics`, `PanelDisclosure`, `PanelSubsection`, `LearningGoalStep`, `sessionEvaluationService`, `index.css`, `tailwind.config.js`, all four locale bundles, `amplify/functions/transcript/handler.ts` (two progress strings), `docs/features.json`, `docs/adr/0009-workspace-panel-foundation.md`, E2E specs.

## Tests added/updated

- Added: `statusLadder.test.ts`, `SegmentBar.test.tsx`, `retiredTerms.test.ts`, `PanelDisclosurePreview.test.tsx`.
- Updated: `CategoryMastery.test.tsx`, `SessionAnalytics.test.tsx`, `DailyBriefCard*.test.tsx`, `RightPanel.test.tsx`, `PanelHeaders.test.tsx`, `WelcomeModal.test.tsx`, `i18n.test.tsx`, `InterviewReportCard.test.tsx`, `CardHost` expectations, `mode-onboarding.test.ts`, `mock-exam-routing.test.ts` (new displayed terms), E2E workspace specs.

## Red evidence

Before the fixes these suites failed for the expected reasons: `PanelHeaders` expected old section titles, `WelcomeModal`/`InterviewReportCard` expected "Standard Interview", `i18n` expected old fr/ar labels, server copy tests expected "mastered", and `CardHost` expected the coach note plus the busy state on the primary action. Each was a copy/contract mismatch, not a logic regression; the coach-note and `aria-busy` expectations were preserved by keeping both behaviors in the redesigned Brief.

## Green evidence

| Command | Result |
| --- | --- |
| `npm run lint` | exit 0, no warnings |
| `npm run typecheck:test` | exit 0 |
| `npx vitest run` | 157 passed + 1 skipped files; 1331 passed, 2 skipped tests; exit 0 |
| `npm run verify:governance` | exit 0 (19 features, 209 test mappings) |
| `npm run build` | exit 0, built in 59.17s |

Playwright (`npm run test:e2e` at 1280×800, 1280×700, 1024×600, 390×844 and one ar-SA run) was **not run**: the suite requires a migrated local Supabase instance plus `npm run seed:e2e`, which is not available in this environment. The E2E specs were updated for the new accessible names but remain unverified.

## Coverage delta

No coverage baseline was recomputed (the gate requires a migrated local database). New behavior is covered by the added unit/component tests listed above.

## Risk / rollback

- Risk: right-panel weekly-goal initialization calls settings + plan refresh once per eligible user; guard is the null target plus a per-user ref.
- Risk: deleting `BankProgressBar` changes the analytics module surface; all imports were removed and governance now points F-06 at `SessionAnalytics`/`SegmentBar`.
- Rollback: revert this commit; no schema or API contract changed.

## [VERIFY] answers

- Daily report arrays are per unique item, so attempt-level counts required the added `answerCounts` block.
- `clearSession` clears the local conversation, closes the session and generates a report; DB answers/reports remain — the new confirmation copy is accurate.
- Focus-area pools are disjoint from the civics bank (each item maps to one study category), so Coverage totals are additive.
- `itemStatus` locale keys and the `left.progress`, `right.learnHow`, `right.focusAreas`, `right.weeklyGoal` layout keys already existed; only panel bodies were added.

## Deviations

- The plan calls F-08 "daily report", but the repo's F-08 is "Settings and preferences". F-04/F-06/F-17/F-19 were updated instead of renumbering the protected registry.
- The two English progress strings in `amplify/functions/transcript/handler.ts` were renamed with the server copy so the existing server tests reflect the approved vocabulary; the remaining rename work stays in PR-2 (R-8).
- Status palette classes use CSS variables plus Tailwind tokens rather than only utility classes, because the ladder needs both bar fills and text colors.
