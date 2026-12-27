---
id: UI-JOURNEY-05
title: Interruption and recovery
status: Approved
owner: Product owner
reviewed: 2026-12-27
commit: fecf317
features: [F-01, F-02, F-03, F-04, F-16, F-18, F-19]
adrs: [0002, 0007, 0011]
sources:
  - src/hooks/useConversation.ts
  - src/hooks/useWhisper.ts
  - src/hooks/useLearningActivity.ts
  - src/App.tsx
scenarios: [RES-01, RES-02, RES-03, RES-04, RES-05, CTR-04, CTR-05, INT-03, INT-09, INT-19, CRD-14, CRD-25, AUTH-04, AUTH-05]
snapshots: []
supersedes: null
open_questions:
  - "A TTS/playback failure shows the response text with no audio; confirm the visible status and whether a retry control is needed. Today there is no scenario for a TTS failure."
  - "A backgrounded tab is handled internally (visibilitychange pauses/resumes timers and audio). Confirm whether any learner-visible notice is required."
  - "Session-replaced (sign-in elsewhere) behaviour currently relies on Supabase refresh failure; RES-04 covers 401 on a send. Confirm whether a second scenario is needed for a replaced session."
---

# Interruption and recovery

**Principle:** what happened · what is preserved · the single recovery action. Typed text and prior answers are never lost.

| Interruption | Entry condition | Visible UI | Preserved | Recovery action | Next state | Scenario |
|---|---|---|---|---|---|---|
| Mic permission denied | Learner starts recording; `NotAllowedError` | Mic guidance message in the composer area; voice mode ends when the mic cannot be acquired | Transcript and typed text | Grant permission and try again, or type | Active text mode | CTR-04 |
| Offline during answer | Network abort on `/transcript` | Inline alert "couldn't send. try again"; input keeps the text; history does not include it | Typed answer, prior answers | Retry send after reconnect (`online` event also retries queued activity ends) | Active; sent answer appears | RES-01 |
| 401 / expired session mid-activity | `/transcript` returns 401 and token refresh fails | Inline alert "session expired — sign in again"; input keeps the text; server raw error never shown | Typed answer, prior answers | Sign in again, then retry send | Active; sent answer appears | RES-04 |
| STT/transcript failure | Transcription fails | Transcript error with Retry; no data loss | Recorded audio/text state per implementation | Retry | Active | CTR-05 |
| TTS/playback failure | Speech playback cannot start | Response text rendered; no audio; status settles to idle | Response text | Continue or re-listen if available | Active | **no scenario** |
| Recommendations 500 | `/recommendations` fails | Recommendation area empty, panel and modes remain usable; Practice starts without recommendation data | Workspace state | None needed; Practice works | Active | RES-02 |
| Slow recommendations | `/recommendations` delayed | Skeleton holds the next-step place; layout does not shift beyond CLS 0.1 | Workspace state | Wait | Card/panel renders in place | RES-03 |
| Tab backgrounded | `visibilitychange` hides tab | Internal handling: timers pause/resume, audio stops/resumes per hook; no card or modal appears by itself | Activity state in memory + server row | Return to tab; continue where left | Active | **no scenario** |
| Activity left open yesterday | Open activity row from an earlier account-local day | Closed as `interrupted` at its last activity time; Practice/Study summary offered once; Resume card handles an unfinished interview | Answers graded so far | View summary / Resume | Summary or Resume | CRD-25 |
| Second tab / device active activity | Same-day open Practice/Study activity hydrated (tab leader handles mic contention) | `ActivityInProgressBanner` with Continue and End; mic links frozen in the non-leading tab | Activity row | Continue or End | Active or ended → summary | CRD-14 |
| End write fails online | Activity end request fails while online | Activity returns to active; error state surfaced via existing toast/error; no second end write in flight | Activity, answers | Retry exit | Ending → ended | **no scenario** |
| End write fails offline | End request fails with `navigator.onLine === false` | Ended locally; write queued under `immigo_activity_end_queue:{userId}`; card/report follow once the queued write succeeds | Activity id and outcome in local queue | Automatic flush on `online` or next hydration | Ended → summary | CRD-24 (partial) |
| Account switch | Sign out or another account signs in | Card coordinator resets; learning-activity owner-scoped cards clear; workspace shows no previous account data | Nothing from previous account | Sign in | Fresh workspace | AUTH-04, AUTH-05 |
| Late response after end | Assistant/report/summary response arrives after the activity ended or owner changed | Response dropped by `useConversation` / owner guard; no repaint of another account | Current state | None | Current state | CRD-14 |

## Rules

- An ended or interrupted activity never shows an active composer; a late send is rejected (ADR 0011).
- Recovery uses existing server-owned copy; no client-invented wording (D9).
- Existing resilience specs live in `tests/ui-agent/specs/features/resilience/`. New scenarios are added only where a state has none, after owner approval.
