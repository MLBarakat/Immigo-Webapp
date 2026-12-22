Feature ID: WF-01 (ONB-01, ONB-03, RGT-01, RGT-02, PRC-01, CRD-10)

Behavior change: `startOnboardingMode` now waits for `startSession` and `submitFocusOnboarding` to succeed, then persists the learner's `learning_goal` via `serializeLearningGoal` and starts the first activity with `activity.startActivity({ mode, focusCategoryIds })`. Previously onboarding selected a mode and submitted focus but never started a `learning_activities` row or persisted `learning_goal`, so the composer stayed locked on the EndedComposer (`endedSituation: 'chooseStart'`) instead of opening the first question.

Files changed:
- src/App.tsx — `startOnboardingMode` fix (this edit landed inside owner commit `e5e633b` "Interview Report: never auto-open; link rides on the last feedback bubble"; no separate code commit was possible without rewriting that commit)

Tests added/updated:
- tests/ui-agent/specs/workflows/wf-01-first-time-learner.spec.ts — WF-01 first-time learner journey (onboarding step 1→2→3, DB `onboarding_status=completed` + `preferred_mode=practice`, recommendation + primary CTA, complete engine-sized set, Session Summary fields, reload with no onboarding)

Red evidence:
- `tests/ui-agent/results/phase2/workflows-batch1.log`: WF-01 failed with `getByTestId('centerpanel-input')` not found after onboarding (timeout 30s); accessibility tree showed the EndedComposer copy "Choose how to start today above." (`endedSituation: 'chooseStart'`).

Green evidence:
- `tests/ui-agent/results/phase2/workflows-batch1c.log` (4 passed incl. WF-01).
- `tests/ui-agent/results/phase2/workflows-all.log` — all 8 workflow specs passed (`8 passed (3.8m)`), against local Supabase `127.0.0.1:55321` and Vite `http://localhost:3000` (`--mode e2e`).

Coverage delta: +1 workflow spec covering the first-time learner journey; no new dependencies.
Risk / rollback: Low — the fix mirrors the existing `handleFocusOnboardingSubmit` flow; `startActivity` only runs after both network steps succeed. Rollback = revert the `startOnboardingMode` hunk of `e5e633b`.
Docs updated: workflow run report and registry status updates are in the Phase 2 completion commit.
