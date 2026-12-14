# ADR 0013 — Adaptive set sizing (`reco-2.0.0`)

- Status: Accepted
- Date: 2026-12-14
- Feature IDs: F-02, F-04, F-12, F-17, F-22

## Context

Practice and Study previously used a fixed number of questions. The build plan v4 (§5, D-10…D-13) replaces that with a per-learner, per-set size computed by the recommendation engine and frozen when the set starts. The size must never contradict the weekly goal, must fit one sitting, and must never be written by the client.

## Decision

### 1. One pure module

`amplify/functions/shared/recommendation/setSize.ts` exports `computeSetPlan`, `shouldEndSetEarly`, `computeComeBack` and `buildNextOptions`. They are pure: input in, value out, no I/O. Every constant lives in `params.ts` and is flagged `[ASSUMPTION → validate via pilot]`.

- `ENGINE_VERSION` is `reco-2.0.0`. Changing a constant bumps the minor version.
- Rounding uses `Math.floor(x + 0.5)` so TypeScript, the reference JS and the reference Python agree.
- The golden fixture in `set-sizing-calculator.html` is copied into `__tests__/setSize.golden.test.ts`; every row must match exactly.

### 2. Frozen size (M-4)

`learning_activities.set_size` (`smallint`, 1…40) and `set_reason` (`text`) are added by M-4.

- On the first server call for a Practice or Study activity with `set_size IS NULL`, the Lambda builds the snapshot, computes the plan and writes both values with the service role, guarded by `where id = $1 and set_size is null`. A second call is a no-op.
- The M-2 trigger rejects any authenticated write to `set_size` / `set_reason`.
- The size never grows mid-set. A fatigue end (§4) only closes the set early; it stores `set_reason = 'fatigue_end'` and keeps `set_size`.

### 3. Inputs and outputs

Inputs come from data the app already collects: weekly target and daily target, answers this week and today, study days left, stage and overlays, activity history, item model (`pHat`, `seen`, calibration), median answer time, weighted accuracy, early exits, completed streak, pool size, special list, active minutes today and bonus dismissals. The server computes `pHat` with a deterministic dry run of the scheduler.

Output is `{ kind: 'core' | 'bonus' | 'none', size, setsToday?, budget?, finishFirst?, reasons }` plus the frozen reason codes. The server sends numbers and codes, never prose.

### 4. Ending a set

- **Natural end.** When distinct answers reach `set_size`, the turn returns `activityProgress { answered, setSize, complete: true, endReason: 'set_complete' }`. The client ends the activity; the server rejects an early `completed`.
- **Fatigue end.** After at least 4 answers and below `set_size`, `shouldEndSetEarly` triggers on accuracy drop, slow answers or 3 consecutive misses. After a miss streak the server serves a recovery question and ends the set on it. `endReason: 'fatigue_end'`.
- **Early exit.** Unchanged; the summary still shows options when at least one answer was graded.

### 5. Next step and come-back

`buildNextOptions` runs in the summary endpoint and returns at most 4 options. "Finish for today" is always present and moves first past the soft guidance (`2.5 ×` daily target or `60` active minutes); the bonus stays available. `computeComeBack` returns the earliest hour at least 2 h away, before 21:00 local, with at least 5 due items. It is in-app only.

### 6. One apply path

Recommended Next Step, summary options, the Daily Brief and the come-back entry all call `applyAndStart` (plan §7): snapshot settings, patch, apply the action, start with the Ready gate. Success shows the toast and switches the mobile workspace; failure restores the snapshot and shows an inline error.

## Consequences

- `set_size` and `set_reason` are service-role-only; RLS tests cover owner reads, another-user denial and trigger rejections.
- The client never recomputes pacing or set size. A missing optional field omits its line.
- No readiness, probability, band, projection, `urgency` or `projectedReadyInDays` text (D-02).
- Pilot metrics: completion rate, early-exit rate, fatigue-end rate, next-day and same-day return, weekly-goal attainment, bonus acceptance and dismissal, clean accuracy against 0.85.
- The constants are research-informed defaults, not measured product truth; a pilot tunes them and bumps the engine version.
