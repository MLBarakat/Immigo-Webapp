# ImmiGO — Remediation, UI Redesign and Adaptive Set Sizing Build Plan v4

**Baseline:** iteration 41 (`dev`).
**Branch policy:** `dev` only. No `main`, no merge, no deploy, no force-push. Never run `supabase link`, `db pull`, `db push` or `migration repair`, and never touch a linked or hosted database.
**Supersedes:** plan v3. The findings register F-01…F-26 in `ImmiGO_Iteration_41_Build_Audit_and_Remediation_Plan.md` remains the reference list of defects.
**Assets:**
- `docs/plans/assets/ui-redesign/` — open `index.html`. These win on layout.
- `docs/plans/assets/next-step-cards/` — card copy from plan v2.

**Status:** nothing in this plan has been built. Every path and line number was read from iteration 41 and must be re-checked with `git grep` before editing.

---

## 0. Summary

1. **Make the lifecycle work.** Answers are linked to activities, the interview ends as `completed`, data is safe (F-01…F-26).
2. **Size Practice and Study sets per learner, every set.** A new engine function, `computeSetPlan`, uses the profile, weekly goal, coverage, interview window, speed, accuracy, item memory model, habits and early exits. The size is frozen when the set starts.
3. **End sets naturally.** Sets end on their own, or earlier when the learner is tiring. The engine then offers the next step: the next set, a different task, a bonus set, or "Finish for today". It also tells the learner when to come back later in the day.
4. **Put every card on one card stage.** Big cards cover the chat; small cards are centred over a chat-only blur. The composer is never covered and no card scrolls. The one exception is the Interview Report: it keeps its current design and may scroll.
5. **Redesign the stop button.** The new "session ring" exists only while an activity is active.
6. **Clean up both side panels.** Left-panel cleanup, a one-tap Recommended Next Step on the right (switching to the centre panel on mobile), and an explanation of the weekly goal.

## 1. Locked decisions (owner, do not reopen)

| # | Decision |
|---|---|
| D-1 | Practice and Study end on their own; the engine designs and offers the next step with options. |
| D-2 | Interview duration is stored on the exam row (`mock_exams.duration_seconds`), with a **300 s idle cap per turn**. |
| D-3 | **No audit table** for the abandon repair. It is one-way; record the row count from a run on a copy. |
| D-4 | Restrict `learning_activities` updates **and** add a unique index on in-progress exams. |
| D-5 | R-4 (interview language) stays on hold. Keep `interview_language` and its index untouched. |
| D-6 | New stop button; it is not present when there is no activity. |
| D-7 | Card stage: fill or centre, blur on the chat only, no scrolling. **Exception: the Interview Report keeps its current design (no paging) and its body may scroll.** |
| D-8 | Left and right panel changes as in §8 and §9. |
| D-9 | Weekly-goal education as in §9.3. |
| D-10 | **Set size is computed per learner per set** by `computeSetPlan` (§5). An item is a question. |
| D-11 | Migration **M-4** (`learning_activities.set_size`, `set_reason`) is approved. |
| D-12 | **Bonus sets are approved.** Once the day's budget is met, a bonus set is offered first. Past soft guidance, "Finish for today" moves to the top and the bonus stays available. There is no hard daily block. |
| D-13 | The caps are research-informed defaults (§5.9), set by the engineering lead and tuned in a pilot. |

## 2. Finding → PR map

| Finding | PR | Finding | PR |
|---|---|---|---|
| F-01 `graded_answers.activity_id` never written (P0) | A | F-14 "Start new" not atomic | A |
| F-02 activity never `completed` (P0) | A (interview), B (sets) | F-15 cross-version resume untested | E |
| F-03 `exam_id` never linked | A | F-16 account-switch isolation | A |
| F-04 on-demand report refresh incomplete | B | F-17 mockup deviations | E |
| F-05 missing tests | each PR + E | F-18 `App.tsx` growth | E |
| F-06 irreversible abandon repair | A (D-3) | F-19 `touchActivity` / interrupted close | A |
| F-07 unreliable receipts | E | F-20 `interview_language` | none (D-5) |
| F-08 Daily Brief suppression | B | F-21 seven missing `common.json` keys | E |
| F-09 report gaps | C (duration via A) | F-22 abandoned attempts counted live | A |
| F-10 weak "You said" validation | B | F-23 flaky tests | E |
| F-11 a11y, nested live regions | C | F-24 `FOCUS_CATEGORY_IDS` ×3 | E |
| F-12 duplicate report generation | B | F-25 client can rewrite any column | A (D-4) |
| F-13 five unconfirmed `startStandardInterview('new')` | A | F-26 es/fr/ar native review | E |

## 3. PR sequence

Each PR is branched from `dev` and opened into `dev`. The next PR starts only after the owner merges the previous one.

For every PR:
- write red tests first and show them failing;
- make the smallest change that turns them green;
- attach a receipt with real command output (§11);
- put screenshots next to the matching asset.

| PR | Scope | Migrations |
|---|---|---|
| **A** | Lifecycle wiring and data safety | M-1, M-2, M-3 |
| **B** | Set sizing engine, natural/fatigue end, next-step options, bonus sets, come-back hook, report timing | M-4 |
| **C** | Card stage, stop button, card redesign, accessibility | none |
| **D** | Left panel, right panel Next Step, weekly-goal education | none |
| **E** | Tests, E2E, receipts, locales, visual QA, then optional extraction | none |

---

## 4. PR-A — Lifecycle wiring and data safety

| Task | Change | Where (verify) |
|---|---|---|
| A-1 (F-01) | Accept and verify `activityId` on turns: it must belong to the caller and be `active`. Write `activity_id` on `graded_answers`. Add `activityId` to `GradedAnswer` in `recommendation/types.ts` and to the snapshot loader. | `transcript/handler.ts` `persistGradedAnswer` and its callers (~L3206 plus the Practice/Study paths); `recommendation/io/snapshotBuilder.ts` |
| A-2 (F-01) | Standard Exit decides "not started" from the exam row's answer count; always refresh. | `App.tsx` ~L331–L347 |
| A-3 (F-02) | Interview completion calls `endActivity('completed')`, locks the composer and opens the Interview Report. | `useConversation.ts` ~L1738/~L1766, `App.tsx` |
| A-4 (F-03) | `linkExam`; resume reuses the exam's open activity. | `learningActivityService.ts`, `App.tsx` ~L745–L762, ~L907 |
| A-5 (F-19) | Throttled `touchActivity` per accepted turn. The server sets `last_activity_at` on graded writes. An interrupted close uses `last_activity_at`. Refresh the activity's own session. | `useLearningActivity.ts`, `handler.ts`, `App.tsx` |
| A-6 (F-13) | Unfinished-interview feedback on the five unconfirmed `startStandardInterview('new')` callers. | `App.tsx` |
| A-7 (F-16) | One reset effect keyed on `user?.id` for all activity UI state and the coordinator. | `App.tsx`, `useLearningActivity.ts` |
| A-8 (F-14) | "Start new" is atomic: insert the new exam, then abandon the old one, in one transaction or one DB function. | `handler.ts` ~L1928 |
| A-9 (F-22) | `liveProgressService` ignores abandoned attempts. | `liveProgressService.ts` |
| A-10 (D-2) | Duration: on each accepted interview turn the server adds `min(now − last_turn_at, 300 s)` to `duration_seconds`. The Report reads it; when null, that line is omitted. | `handler.ts`, review builder |
| A-11 | Snapshot loader adds `activities: ActivityRecord[]`: the last 20 activities of the user with `mode`, `started_at`, `last_activity_at`, `ended_at`, `outcome`, `set_size` and the answered count. §5 needs this. | `snapshotBuilder.ts`, `types.ts` |

**Migrations.** Each one needs owner sign-off before it runs anywhere. An agent never applies one to a linked or hosted database.

**M-1 `mock_exams.duration_seconds`**
- `integer null check (duration_seconds >= 0)`.

**M-2 restrict `learning_activities` writes (D-4)**
- Replace the broad client policies with column privileges:
  - INSERT `(user_id, session_id, mode, test_version, focus_category_ids, exam_id)`;
  - UPDATE `(status/outcome, ended_at, last_activity_at, exam_id, session_id, summary_shown_at)`.
- Add a `BEFORE INSERT OR UPDATE` trigger that rejects:
  1. a change to `user_id`, `mode`, `test_version` or `started_at`;
  2. reopening an ended row;
  3. an `exam_id` or `session_id` that is not owned by `auth.uid()`;
  4. any client write to `set_size` or `set_reason` (M-4), which are written by the service role only.
- `[VERIFY]` the real column and policy names first (the policies are at L47–L66 of `20261211000000_learning_activities.sql`).

**M-3 unique in-progress exam (D-4)**
- Same migration: abandon all but the newest in-progress exam per user (one-way, D-3), with a `RAISE NOTICE` row count.
- Then `create unique index … on mock_exams (user_id) where status = 'in_progress'`.

Each migration also needs:
- a header with a rollback note (M-3's data repair is stated as one-way);
- `npm run db:verify` and `npm run docs:db`;
- regenerated types;
- owner-only RLS tests, including another-user denial and each trigger rejection;
- a copy-run row count recorded in the receipt.

**Tests (red first)**
- `persistGradedAnswer` with valid, foreign and ended activity ids.
- Summary counts from fixtures.
- Standard Exit with 5 answers shows the Resume card, never "Interview not started".
- Completion yields `completed`.
- `linkExam` and reuse.
- User A→B reset.
- A failed insert leaves the old interview in progress.
- Every state-machine transition.
- RLS tests for M-2 and M-3.
- Duration: accumulates, capped at 300 s per turn, never negative.

**Acceptance**
- After Exit with answers, the Resume card shows within one render and the summary is non-zero.
- After completion the composer is locked and `outcome = 'completed'`.
- A second in-progress exam for one user is impossible.

---

## 5. PR-B — Adaptive set sizing (engine `reco-2.0.0`)

**Assets:**
- `set-sizing-calculator.html` — a runnable port of the reference algorithm, with the golden fixture and all constants.
- `practice-study-set-and-next-steps.html` — flow, contract and acceptance.

### 5.1 Principle

A set is **today's share of the weekly goal**, split into even sets that fit **one sitting**. Each set is tuned to keep success near **85%** and adjusted for the learner's **behaviour**.
- The weekly goal (from `pacing.ts`) already carries the profile, workload, bank coverage and interview window. The set size therefore never contradicts the Weekly Goal explainer.
- Bank coverage and stage decide **what** the set contains. Budget and capacity decide **how many** questions it has.

### 5.2 Where it runs and how it is frozen

- New module `amplify/functions/shared/recommendation/setSize.ts` exports `computeSetPlan`, `shouldEndSetEarly`, `computeComeBack` and `buildNextOptions`. These are pure functions; every constant lives in `params.ts`. Bump `ENGINE_VERSION` to `reco-2.0.0`.
- **Freezing.** On the first server call that references a Practice or Study activity whose `set_size` is null (the intro or the first turn), the server:
  1. builds the snapshot;
  2. runs `computeSetPlan`;
  3. writes `set_size` and `set_reason` with `update … where id = $1 and set_size is null` (idempotent, service role).
- The value never changes afterwards, except that a fatigue end (§5.7) closes the set early. It never grows.
- The Ready card and the right-panel preview may show `GET /plan → nextSet.size` as "about N questions". The frozen value is authoritative.
- **M-4:** `learning_activities.set_size smallint null check (set_size between 1 and 40)` and `set_reason text null`. The client cannot write either column (M-2 trigger).

### 5.3 Inputs (all from data the app already collects)

| Input | Source | Derivation |
|---|---|---|
| `mode` | activity | `practice` or `study` (Standard interviews keep their fixed length) |
| `W` | settings / pacing | learner's `weekly_graded_answer_target`, else `pacing.proposedWeeklyTarget` |
| `dailyTarget` | pacing | `pacing.dailyTarget` |
| `weekBeforeToday` | graded answers | distinct questions answered (Practice + Study + Standard) this local week before today; week starts Monday in `accountTimezone` |
| `answeredToday` | graded answers | distinct questions answered today (local date) |
| `studyDaysLeft` | sessions / answers | `max(1, min(daysLeftInWeekIncludingToday, STUDY_DAYS_PER_WEEK − activeDaysThisWeekBeforeToday))` |
| `stage`, `overlays` | stage machine | `foundation`/`building`/`rehearsing`/`ready`/`profile_only`, plus the `final_week` and `returning` overlays |
| `activities` | M-4 snapshot (A-11) | number of Practice/Study activities ever |
| `seen` | item model | `distinctItemsSeen` |
| `spoken` | profile | `spoken_english_level` |
| `medianSec`, `samples` | graded answers + activities | per-question time = gap between consecutive answers in the same activity (the first one measured from `started_at`). Gaps over 300 s are dropped as idle. Take the median of the last 30 in this mode; `samples` is the count. |
| `pHat` | item model + scheduler | mean recall probability *now* of the next `capacity` questions the scheduler would pick (deterministic dry run, seeded). Unseen items use their prior `pKnow`. |
| `aHat` | graded answers by `activity_id` | weighted accuracy over the last 2 activities in this mode: correct 1, partial 0.5, incorrect 0. A correct answer counts ×0.7 if a hint was used and ×0.8 if re-asked. `null` if there are fewer than 2 activities. |
| `earlyExits` | activities | number of the last 5 in this mode that ended `exited` or `interrupted` with answered < `set_size` |
| `completedStreak` | activities | consecutive most-recent `completed` activities in this mode |
| `calibration` | item model | `aligned`/`self_higher`/`self_lower`/`unknown` |
| `daysSinceLast`, `activeDays14` | activity signals | existing `ActivitySignals` |
| `pool` | scheduler | questions eligible for the chosen job (due/weak/unseen within focus and test version) |
| `special` | profile | age/residency exception that uses the 20-question list |
| `activeMinutesToday` | activities | sum over today's activities of active time (the per-question gaps above) |
| `bonusDismissals` | `recommendation_events` | today's `dismissed` events for bonus options |

### 5.4 Algorithm (reference; the TypeScript must match `set-sizing-calculator.html` exactly)

```ts
function computeSetPlan(i: SetPlanInput, P = SET_PARAMS): SetPlan {
  const finalWeek = i.overlays.includes('final_week');
  const returning = i.overlays.includes('returning') || (i.daysSinceLast ?? 0) >= P.RETURN_DAYS;
  if (i.pool <= 0) return none('pool_empty');

  // 0 speed
  let sec = i.medianSec && i.samples >= P.MEDIAN_MIN_SAMPLES ? i.medianSec : P.SEC_DEFAULT[i.spoken ?? 'null'];
  if (i.mode === 'study') sec *= P.STUDY_TIME_MULT;

  // 1 today's budget
  let budget = Math.ceil(Math.max(0, i.W - i.weekBeforeToday) / Math.max(1, i.studyDaysLeft));
  budget = Math.min(budget, Math.ceil(P.CATCHUP * i.dailyTarget));                       // no punishing catch-up
  budget = Math.min(budget, Math.max(P.DAILY_MIN, Math.floor(P.CORE_DAY_MINUTES * 60 / sec))); // core day ≈ 40 active min
  budget = Math.max(budget, P.DAILY_MIN);                                                 // a daily habit even if the week is done
  let rem = budget - i.answeredToday;
  if (rem > 0 && rem < P.TAIL_MIN && i.answeredToday > 0) rem = 0;                        // 1–2 left counts as met

  if (rem <= 0) {                                                                         // bonus territory
    if (i.bonusDismissals >= P.BONUS_DISMISS_LIMIT) return none('bonus_dismissed');
    const finishFirst = i.answeredToday >= P.SOFT_MULT * i.dailyTarget || i.activeMinutesToday >= P.SOFT_MINUTES;
    return { kind: 'bonus', size: Math.min(P.BONUS_SIZE, i.pool), finishFirst, reasons: ['bonus'] };
  }

  // 2 capacity
  const early = i.activities < P.NEW_ACTIVITIES || i.seen < P.NEW_SEEN;
  const sit = ['profile_only', 'foundation'].includes(i.stage) || i.activities < P.NEW_ACTIVITIES ? P.SIT_SHORT
            : ['rehearsing', 'ready'].includes(i.stage) || finalWeek ? P.SIT_LONG : P.SIT_STD;
  const timeCap = Math.floor(sit * 60 / sec);
  let modeCap = i.mode === 'study' ? P.STUDY_CAP : finalWeek ? P.FINAL_WEEK_PRACTICE_CAP : P.PRACTICE_CAP;
  if (i.special) modeCap = Math.min(modeCap, P.SPECIAL_CAP);
  const capacity = Math.max(P.FLOOR, Math.min(timeCap, modeCap));

  // 3 difficulty (85% target)
  const s = i.aHat == null ? i.pHat : 0.5 * i.pHat + 0.5 * i.aHat;
  const fD = clamp(1 + P.DIFF_GAIN * (s - P.TARGET), P.DIFF_MIN, P.DIFF_MAX);

  // 4 behaviour
  const fE = i.earlyExits >= 2 ? P.EXIT_SHRINK : i.completedStreak >= 5 ? P.STREAK_GROW : 1;
  const fC = i.calibration === 'self_higher' && i.mode === 'practice' ? P.CAL_SHRINK : 1;
  const F = clamp(fD * fE * fC, P.F_MIN, P.F_MAX);
  const hard = [capacity, i.pool];
  if (returning) hard.push(P.RETURN_CAP);                                                   // warm-up, review-first
  if (early) hard.push(P.NEW_CAP);                                                          // quick early wins
  if (i.activeDays14 < P.IRREGULAR_DAYS && !early) hard.push(Math.max(P.FLOOR, Math.ceil(i.dailyTarget / 2)));

  // 5 even split + clamp
  const sets = Math.ceil(rem / capacity), base = Math.ceil(rem / sets);
  let size = clamp(Math.round(base * F), Math.min(P.FLOOR, i.pool), Math.min(...hard));
  size = Math.min(size, Math.max(rem, Math.min(P.FLOOR, i.pool)));                         // never overshoot except to reach the floor
  return { kind: 'core', size, setsToday: sets, budget, reasons: reasonsFor(/* see 5.6 */) };
}
```

Use `Math.floor(x + 0.5)` for rounding, as in the reference, so it matches Python and JS.

### 5.5 Composition (what is in the set)

The scheduler fills a set of the computed size. The size and the contents never depend on each other's random draw.

| Condition | Job mix |
|---|---|
| Coverage < 0.4 (`COVERAGE_FOUNDATION`) or stage `foundation` | Study-first; Practice sets are about 50% due review and 50% new |
| Building | Alternate Study and Practice; Practice is due/overdue first (by `overdueRatio`), then shaky/lapsed, then solid for interleaving (`REVIEW_SLOT_EVERY = 4`) |
| Rehearsing/ready or final week | Practice review-first, wider interleaving across focus areas; a mock interview is offered when none was taken in the last 24 h |
| **Study set** | At most `STUDY_NEW_MAX = 7` new questions. The rest are retrievals of questions introduced earlier in the set or today, placed after every 2–3 new ones. |
| `s > 0.93` (too easy) | Swap in harder or new questions; do not lengthen |
| Returning warm-up | Highest-recall due items first, so the set starts with wins |
| Pool below floor | Fill from the next job (due → shaky → new), else offer mock or English |
| Bonus set | Rotate: (1) questions whose recall dropped most today, (2) "lightning 5" mixed review, (3) mock interview if none in 24 h, (4) English reading/writing if enabled, (5) one new question from the weakest focus area. Never a question answered in the last 15 min (`CRAM_WINDOW_MIN`). |

### 5.6 Reason codes and learner-facing text

`SetReason = 'weekly_share' | 'time_cap' | 'pool_limit' | 'warmup' | 'new_learner' | 'struggling' | 'early_exits' | 'short_habit' | 'final_week' | 'bonus' | 'fatigue_end'`.
- `struggling` applies when `fD < 0.9`.
- `time_cap` applies when the time cap is below the floor.
- `set_reason` stores the first non-`weekly_share` reason.

The learner sees:
- one line: "Today's set: **N questions**, about M min", where M is `round(N·sec/60)`;
- up to 2 chips, mapped as follows:

| Reason | Chip |
|---|---|
| `weekly_share` | "Fits your weekly goal" |
| `warmup` | "Warm-up after a break" |
| `new_learner` | "A quick start" |
| `struggling` | "Shorter set to lock in tricky ones" |
| `time_cap` | "Sized to your pace" |
| `final_week` | "Interview stamina" |
| `short_habit` | "Short and easy to finish" |
| `bonus` | "Extra practice" |

There is no readiness, probability, projection or urgency text (D-02).

### 5.7 Ending a set

**Natural end.** The server counts distinct questions answered in the activity. When the count reaches `set_size`, the turn response carries `activityProgress { answered, setSize, complete: true, endReason: 'set_complete' }`. The client then:
1. renders the closing line;
2. calls `endActivity('completed')` — the server verifies the count and rejects an early `completed`;
3. opens the Session Summary.

**Fatigue end** (`shouldEndSetEarly(answersInSet, learner)`) applies only after 4 or more answers in the set and while answered < `set_size`. It triggers on **any** of:
- (a) accuracy over the last 4 ≤ `aHat − 0.30`, where `aHat` defaults to 0.85 when null;
- (b) median time over the last 4 ≥ 1.5 × the learner's `medianSec`;
- (c) 3 consecutive misses.

When it triggers:
- After (a) or (b), the set ends on the next **correct** answer.
- After (c), the scheduler serves a **recovery question** (the highest-recall due item) and the set ends on it, whether it is right or wrong.
- The response carries `complete: true, endReason: 'fatigue_end'`. `set_reason` becomes `fatigue_end`; `set_size` stays as it was, and the ring fills to 100%.
- Closing line: "Good place to stop — you did the hard part."

**Early exit** by the learner (stop ring) works as today. The summary with options also shows when one or more answers were graded.

### 5.8 Next-step options, bonus sets and the come-back hook

`buildNextOptions(plan, nextSetPlan, ctx)` runs in the summary endpoint. It calls `computeSetPlan` again with the updated `answeredToday` to label the next set. It returns at most 4 options, and "Finish for today" is always present.

| State | Options (in order) | Recommended |
|---|---|---|
| Budget not met | Next set: N questions · 1 engine secondary (e.g. study next topic or mock) · Finish | Next set |
| Study set ended with 3 or more new questions | Quick quiz on this set (next core set, retrieval of this set) · next topic · Finish | Quick quiz |
| Budget met, below soft guidance | Bonus (rotation) · mock / English / study (rotation) · Finish (+ tomorrow teaser) | Bonus |
| At or above soft guidance (≥ 2.5 × daily target **or** ≥ 60 active min today) | **Finish for today** · Bonus | Finish |
| Bonus dismissed twice today | Finish · engine secondary, if any | Finish |

**Come-back hook** (`computeComeBack`): the earliest time `t` such that `t ≥ now + 2 h`, `t ≤ 21:00` local, and at least 5 items have `now < dueAt ≤ t`. It is rounded to the hour.
- Shown in the summary ("6 questions ready again around 3 pm"), the Daily Brief and Welcome back.
- On return, the centre panel opens straight to that set.
- It is in-app only; this plan adds no push notifications.
- If no such time exists, it is omitted and the tomorrow teaser (`plan.reporting.review.next7`) is shown instead.

Choosing an option runs `applyAndStart` (§7). There is one code path for Next Step, summary options and the Daily Brief.

### 5.9 Constants (`params.ts`) and their rationale

| Constant | Value | Why |
|---|---|---|
| `TARGET` | 0.85 | Learning is most efficient at about 85% success (the "85% rule"); matches the engine's existing `RETENTION_TARGET` |
| `STUDY_NEW_MAX` / `STUDY_CAP` | 7 / 10 | Working memory holds only a few new ideas at once; interleaved retrieval right after introduction makes them stick (testing effect) |
| `PRACTICE_CAP` / `FINAL_WEEK_PRACTICE_CAP` | 15 / 20 | About 10–12 min of retrieval; longer sets rehearse interview stamina in the final week |
| `FLOOR` | 5 | Smallest block that is still a real retrieval session and a quick win |
| `SIT_SHORT/STD/LONG` | 8 / 10 / 12 min | Attention drops in long unbroken sessions; short sittings are easy to restart (microlearning) |
| `SEC_DEFAULT` | just_starting 75, slow_simple 60, conversational 45, fluent 35, unknown 60 s | Voice answers take longer at lower English levels; replaced by the learner's own median after 15 answers |
| `STUDY_TIME_MULT` | 1.4 | Study includes the tutor's explanation |
| `MEDIAN_MIN_SAMPLES` | 15 | Enough answers for a stable median |
| `DIFF_GAIN` / `DIFF_MIN` / `DIFF_MAX` | 0.8 / 0.75 / 1.10 | Smooth, bounded response to difficulty |
| `EXIT_SHRINK` / `STREAK_GROW` / `CAL_SHRINK` | 0.8 / 1.05 / 0.9 | Behaviour nudges |
| `F_MIN` / `F_MAX` | 0.7 / 1.15 | No combination swings the size wildly |
| `CATCHUP` | 1.5 | A missed day never creates a punishing day |
| `CORE_DAY_MINUTES` | 40 | Core goal work fits about 40 active minutes; anything more is optional bonus |
| `DAILY_MIN` | 5 | Keeps a daily habit even after the weekly goal is met |
| `TAIL_MIN` | 3 | A 1–2 question leftover counts as met instead of forcing a tiny set |
| `RETURN_DAYS` / `RETURN_CAP` | 4 / 6 | Easy restart after a break; forgetting is steepest after a gap |
| `NEW_ACTIVITIES` / `NEW_SEEN` / `NEW_CAP` | 3 / 20 / 6 | Early wins for new learners |
| `IRREGULAR_DAYS` | 4 | Fewer than 4 active days in 14 → keep sets short and finishable |
| `SPECIAL_CAP` | 10 | The 20-question list needs no repeats within a set |
| `BONUS_SIZE` | 6 | Short optional bursts |
| `SOFT_MULT` / `SOFT_MINUTES` | 2.5 / 60 | Past this, rest is recommended first; the engine already discounts answers repeated within 15 min (`MASSED_GAIN 0.2` vs `SPACED_GAIN 1.2`) |
| `BONUS_DISMISS_LIMIT` | 2 | No nagging |
| `COMEBACK_MIN_GAP_H` / `COMEBACK_MIN_ITEMS` / `COMEBACK_LATEST` | 2 / 5 / 21:00 | Spacing benefit, enough to be worth returning for, no late-night prompts |
| `FATIGUE_MIN_ANSWERS` / `FATIGUE_ACC_DROP` / `FATIGUE_SLOW` / `FATIGUE_MISSES` | 4 / 0.30 / 1.5 / 3 | Stop on a success before effort turns into frustration |

All are `[ASSUMPTION → validate via pilot]`. Pilot metrics, all from existing tables:
- set completion rate and early-exit rate (`learning_activities`);
- fatigue-end rate;
- next-day return rate and same-day return after a come-back hook;
- weekly-goal attainment;
- bonus acceptance and dismissal (`recommendation_events`);
- clean accuracy against 0.85.

Changing a parameter bumps the engine's minor version.

### 5.10 Golden fixture (from `set-sizing-calculator.html`; JS and Python reference agree)

| Persona | First set | Day (core sets) | Reasons |
|---|---|---|---|
| New learner, fluent, 1–3 months | 5 | 5 | new_learner, struggling, weekly_share |
| Slow speaker, 1 month out, Study | 5 | 5 + 5 + 5 | struggling, time_cap, weekly_share |
| Struggling, 1–3 months, Practice | 8 | 8 | struggling, weekly_share |
| Final week, confident, Practice | 16 | 16 + 14 | final_week, weekly_share |
| Back after 6 days | 6 | 6 | warmup, weekly_share |
| 65/20 special list | 5 | 5 | weekly_share |
| Daily budget met by 11 am | 6 (bonus) | — | bonus |
| Very active day (past 2.5× daily) | 6 (bonus, Finish listed first) | — | bonus |

The full inputs are embedded in the asset (`G` object). Copy them into `__tests__/setSize.golden.test.ts`; every row must match exactly.

### 5.11 Properties (all checked on the reference across 40,000 random learners; must hold in TS)

1. Deterministic for the same input.
2. `1 ≤ size ≤ min(modeCap, pool)`, and `size ≥ 5` whenever `pool ≥ 5`.
3. A simulated day of core sets totals between `budget − 2` and `budget + 4`, and core work stays within about `CORE_DAY_MINUTES`.
4. Size never increases within a set (frozen); a fatigue end only shortens it.
5. A bonus is never offered when `bonusDismissals ≥ 2`.
6. No output contains readiness, projection or urgency text.

Also add a **30-day simulation harness** (`__tests__/setSize.simulation.test.ts`). It runs fast/slow × strong/weak × regular/irregular synthetic learners and asserts that sets stay within bounds, no core set's expected time exceeds 12 min, and the weekly goal is reachable at a realistic pace.

### 5.12 Server contract (additive, optional fields only)

```
POST /turn                 -> { ..., activityProgress?: { answered, setSize, complete, endReason?: "set_complete"|"fatigue_end" } }
POST /activity/start|intro -> { ..., setPlan?: { size, kind: "core"|"bonus", estMinutes, reasons: SetReason[] } }
GET  /plan                 -> { ..., nextSet?: { size, estMinutes, reasons } , pacing.explain? (§9.3) }
GET  /activity/:id/summary -> { ..., options: Option[], todayProgress?: { answeredToday, budget },
                                comeBack?: { at, count }, tomorrow?: { due, newItems } }
Option = { id, kind: "next_set"|"switch"|"bonus"|"mock"|"english"|"finish", title, description, chip, recommended, action?: RecommendationActionView }
POST /activity/:id/end { status: "completed"|"exited" }   // server verifies completion
```

The server sends **numbers and codes, never prose**; the client localises. A missing field degrades to today's behaviour.

### 5.13 Report timing (F-04, F-12, F-08, F-10)

- **On-demand refresh (S-11), as specified in plan v2:** applies to today's report and an active activity only. Show "Updating your report…", with a failure fallback; the download works the same way.
- **`activity_ended`:** generates a report only when there are newer answers than the report, except the first write of the day. Remove the three legacy `completeSession` calls, and move the start-of-day marker to the server.
- **Daily Brief:** add the suppression rule in `cardPolicy.ts`.
- **`validateAnswerMessageIds`:** check `role = 'user'` and session membership, and handle a missing link.

### 5.14 PR-B tests and acceptance

- **Tests (red first):** golden and property tests; simulation harness; freezing (idempotent, client cannot write); natural and fatigue end; early `completed` rejected; option ordering for all five states; come-back hook edges (none due, after 21:00, under 2 h); bonus dismissal limit; account switch mid-set; report generated once per activity end; 4-locale parity.
- **Acceptance:** S-1…S-8 in `practice-study-set-and-next-steps.html`.

---

## 6. PR-C — Card stage, stop button, cards, accessibility

**Assets:** `card-stage-and-fit.html`, `stop-button-redesign.html`; card copy from `next-step-cards/`.

### C-1 Card stage

Files: `CenterPanel.tsx`, `CardFrame.tsx`, new `CardStage.tsx` and `useCardFit.ts`.

- **Remove the old slots.** Delete `card-banner-slot` and `card-sheet-overlay`. Every card renders in the stage, which is the chat area above the composer. The composer is never covered.
- **Fit tiers.** `useCardFit` measures the card's natural height `H` with a ResizeObserver, against `A = stageHeight − 24`.
  - Tier 0: everything shown.
  - Tier 1: hide `data-p="3"`.
  - Tier 2: hide `data-p="2"` and `"3"`, use compact padding, drop the subtitle.
- **Fill or centre.** The card **fills** the stage if tier > 0 or `H ≥ 0.55·A`; otherwise it is **centred**.
- **Centred cards:**
  - a scrim with `backdrop-filter: blur(6px)` (plus the `-webkit-` prefix) over the chat only;
  - the chat is `inert` and `aria-hidden`;
  - focus moves to the card heading (`tabIndex=-1`);
  - Esc = "Not now" where the card has it;
  - focus returns to the composer on close.
- **Filled cards:** cover the stage; the chat is `inert`.
- **Reduced motion:** no blur transition.
- **z-index:** stays within the existing scale (card 40 < popover 55 < modal 60 < toast 70).
- **No scrolling:** a card that still overflows at tier 2 uses its **Details** view, which swaps the body and never grows it.
- **Exception (D-7):** the **Interview Report keeps its current design** (current components, no paging). It is a fill card whose body scrolls (`overflow-y:auto; overscroll-behavior:contain`), with the header and buttons fixed. Old reports render as today.
- **Setup card:** `FocusOnboardingCard` (Practice/Study setup) becomes a centred card in the stage and no longer replaces the composer area. It shows "about N questions" from `nextSet`.
- **Buttons:** `CardActionGrid` has one row of up to 3 equal columns at every width, with short labels. A single button spans the full width. Never a 2+1 wrap.

**Measured fit** (headless Chromium on the asset). The stage is the viewport minus header 56, composer 88 and mobile tab bar 52; card padding 24.

| Card | Desktop 1280×720 (576) | Mobile 390×844 (648) | Small 360×640 (444) |
|---|---|---|---|
| Daily Brief | fill · 482/552 ✓ | fill · 552/624 ✓ | fill · tier 2 · 398/420 ✓ |
| Resume interview | centre · 251/552 ✓ | centre · 319/624 ✓ | fill · 319/420 ✓ |
| Interview not started | centre · 254/552 ✓ | centre · 272/624 ✓ | fill · 272/420 ✓ |
| Welcome back | centre · 271/552 ✓ | centre · 271/624 ✓ | fill · 290/420 ✓ |
| Activity in progress | centre · 170/552 ✓ | centre · 170/624 ✓ | centre · 170/420 ✓ |
| Practice / Study setup | centre · 270/552 ✓ | centre · 332/624 ✓ | fill · 332/420 ✓ |
| Practice summary | fill · 523/552 ✓ | fill · 577/624 ✓ | fill · tier 2 · 394/420 ✓ |
| Study summary | fill · 420/552 ✓ | fill · 441/624 ✓ | fill · tier 2 · 367/420 ✓ |
| Interview Report | fill · body scrolls (allowed) | fill · body scrolls (allowed) | fill · body scrolls (allowed) |

No card other than the report needs scrolling at these sizes. PR-E adds 200% zoom and landscape-phone runs; any overflow there falls back to the Details view. Port the asset's `window.__fit` matrix to a Playwright spec that fails on overflow for every card except the report.

### C-2 Stop button "Session ring" (`ActivityExitButton.tsx`)

- **Shape:** 44×44 target. A rose gradient core with a rounded-square glyph, inside a 4 px progress ring:
  - interview: asked / total;
  - Practice/Study: `activityProgress.answered / setSize`.
- **Feedback:** halo on hover/focus, a slow pulse while live, a label pill on desktop hover/focus, and a spinner while `ending`.
- **Rendered only** while `status === 'active'` and not awaiting Ready. Otherwise it has width 0 and opacity 0, is out of the tab order, and is unmounted after the transition.
- **Tokens:** add `status-review-300/600/700` to Tailwind; no hex codes in components.
- **Reduced motion:** opacity only.
- **Names:** keys unchanged ("Exit Interview/Practice/Study"); progress is exposed via `aria-describedby`.
- **Acceptance:** X-1…X-6 in the asset.

### C-3 Cards

Rebuild each card from the asset on the stage primitives (`data-p` tiers, Details view): Daily Brief (with the come-back line), Resume, Interview not started, Welcome back (with the come-back line), Activity in progress, Practice/Study setup, and the Session summaries (with the §5.8 options).

**Interview Report: fix only, no redesign.**
- formatted dates;
- the pass line aligned to the bar track;
- "Passed" / "Not passed" text;
- stable keys;
- `ReportMissedFocusAreas` with bars;
- a per-question focus label;
- duration from `duration_seconds` (omitted when null);
- no "unavailable" line on legacy reports;
- validate `history`, `youSaid` and `focusCategoryId` in `apiClient.ts`.

### C-4 Accessibility (F-11)

- Card headings receive focus.
- `role="dialog"` with `aria-modal="false"` plus an inert chat on the stage; true modals keep modal semantics.
- One `role="status"` per card.
- An announcement when the composer locks.
- The island wrapper gets only `aria-live="polite" aria-atomic="true"`, with no nested live regions. Screen-reader test required; any other island markup change is Stop-and-ask.

### C-5 Tests

- `useCardFit`: tier and mode from mocked heights.
- No banner slot remains.
- Chat is inert while a card is open; blur is on the chat layer only.
- Esc and focus return.
- The report body scrolls while the header and buttons stay fixed.
- The exit button is not focusable with no activity.
- Ring value, reduced motion and RTL.
- Playwright fit spec at 1280×720, 390×844 and 360×640.

---

## 7. Shared flow `applyAndStart(action)`

One function, used by Recommended Next Step, summary options, the Daily Brief and the come-back entry:

1. Snapshot the current settings.
2. Patch settings: focus, weekly target (only if it changes), include-English.
3. `manager.applyRecommendedAction(action)`.
4. `activity.startActivity(...)` (Ready gate as today). The server freezes `set_size` on the first call (§5.2).
5. On success: toast ("Saved · Practice started"); on mobile, `setMobileWorkspace('interview')`.
6. On failure: restore the snapshot, stay put, and show an inline error with Retry. Nothing is half-applied.

This replaces the inline logic in `handleAcceptRecommendedAction` (`App.tsx` ~L673–L716). Keep its tests and add tests for rollback and the mobile switch.

**Mobile contract:** `mobileWorkspace` is `'interview' | 'resources' | 'controls'` (`App.tsx` ~L109, L1386). After success the centre shows whatever is waiting: the Ready card, setup, or the first question.

## 8. PR-D — Left panel (Performance and Reports)

Files: `LeftPanel.tsx`, `analytics/ProgressPanel.tsx`, `analytics/CategoryMastery.tsx`, `panels/PanelSubsection.tsx`, and their i18n keys. Asset: `left-panel-performance-redesign.html`.

1. **Question Bank Coverage.**
   - The chevron collapses or expands the whole subsection; collapsed shows the header only (remove `collapsedPreview`).
   - Expanded shows totals, the ladder bar, and a single "View/Hide focus area details" toggle. That toggle is the only control for the focus-area list.
   - The two states are independent and persisted (`left.questionMastery`, `left.questionMastery.details`).
2. **Remove "Saved focus"** (~L430–L443) together with:
   - `savedFocusConfirmationOpen` and its dialog (~L516);
   - the props `canApplySavedFocus` / `onApplySavedFocus` and their `App.tsx` call sites;
   - its keys and tests. Confirm nothing else references them with `git grep`; no new dependency.
3. **Interview simulations:** remove the "Start" link (~L220–L223) and the "Start Interview Simulation" button (~L236–L240). The empty state becomes plain text. Remove the `onStartSimulation` chain.
4. **Bank journey:** remove "By area →" (~L545–L549), and `onOpenCoverage` if it is unused elsewhere.
5. **Activity:**
   - **Layout:** a 14-day calendar strip (7×2, locale week start) with 4 intensity steps from `facts.last14Days`. Today is outlined and future days are dashed. Show "Active X of 14 days" and a streak chip.
   - **Labels:** weekday letters via `Intl.DateTimeFormat(locale, { weekday: 'narrow' })`. Each cell has a label ("Tue 3 · 12 answers"), plus a hidden table.
   - **Remove hard-coded English** ("Today", "N days ago", "Yes/No").
   - **Remove the footer link:** "Open today's full report →" and the `openReport`/`noReport` footer go. Reports stay reachable from Daily Progress Reports.
6. **Tests:** L-1…L-5; no removed strings in any locale; RTL; persistence; 0, 1 and 14 active days; `last14Days` missing.

## 9. PR-D — Right panel

Files: `RightPanel.tsx` (Next Step ~L481–L537, `acceptRecommendation` L331–L347, weekly goal ~L738–L770), `App.tsx`, `apiClient.ts`, `recommendation/pacing.ts`. Asset: `right-panel-next-step-and-weekly-goal.html`.

### 9.1 Recommended Next Step

The card shows:
- kicker and title;
- mode, focus and time chips;
- a one-line reason;
- a "Saved when you start" preview: mode, focus, **set size from `nextSet`**, and the weekly target only if it changes. It must equal the PATCH body; test this.
- up to 2 reason chips;
- a full-width CTA that runs `applyAndStart`;
- up to 2 "Or" rows from `secondary[]`;
- a busy state (spinner, everything disabled) and an inline error with Retry.

### 9.2 Afterwards

The centre shows whatever is waiting. On mobile the panel switches to the Interview tab after success.

### 9.3 Weekly-goal education

**Always visible:**
- the number and a "Suggested: N" chip;
- a one-line why, e.g. "About 5 a day, 5 days a week: it spreads the 197 answers you still have to work through across the time before your interview".

**Expandable "How this is worked out" (3 steps):**
1. What is left: new, shaky/learning and due questions → answers.
2. Your time: the interview window from the profile → study days at 5 a week.
3. Your pace: answers ÷ days → per day → per week.

It also states that the goal updates after each activity and on profile change, and that the learner may set their own number.

**New: link the goal to today's sets.** One line, "Today: 8 of 14 — that's about 2 short sets", built from `todayProgress` and `nextSet`.

**Server (additive, optional):** `pacing.explain { unseen, weak, due, workload, timeframe, studyDays, dailyTarget, weeklyTarget, usedDefault }`, built from `computePacing`.
- Formula: `workload = 3·unseen + 2·(learning+shaky+lapsed) + due`; `studyDays = ⌊days·5/7⌋`; `daily = clamp(⌈workload/studyDays⌉, 5, 40)`; `weekly = daily·5`.
- Interview windows map to 21 / 60 / 120 / 90 days; with no timeframe the weekly goal is 20.
- The server sends numbers and a timeframe key; the client localises and never recomputes.
- When the field is missing, show a one-line fallback.
- When `usedDefault` is true: "We start you at 20 a week. Add your interview window to your profile to tailor this."
- **D-02:** never show `urgency`, `projectedReadyInDays`, readiness, probability or days-to-ready.

**Tests**
- R-1…R-6.
- Sample learner (35 unseen, 40 weak, 12 due → 197):

  | Window | Study days | Per day | Per week |
  |---|---|---|---|
  | within 1 month | 15 | 14 | 70 |
  | 1–3 months | 42 | 5 | 25 |
  | over 3 months | 85 | 5 (floor) | 25 |
  | waiting for notice | 64 | 5 | 25 |
  | none | — | — | 20 |

- Fallback when `explain` is absent.
- Forbidden-word grep in 4 locales.

## 10. PR-E — Tests, E2E, receipts, locales, visual QA, maintainability

| Task | Change |
|---|---|
| E-1 (F-05) | Component tests for every card, dialog and composer ended state. Server tests for `buildActivitySummary`, `validateAnswerMessageIds`, abandon-all and the `aggregateSession` reasons. |
| E-2 | Playwright: Exit from each mode; ended input; Resume after Exit; Welcome back same day; next-day interruption (clock mocked); cross-version resume (F-15); account switch. A full Practice set to natural end with options; a bonus set; soft-guidance ordering; come-back line; fit spec; one ar-SA run. |
| E-3 (F-17) | Screenshots of every card, the report, panel states and the stop button beside their assets (light/dark, mobile, RTL). |
| E-4 (F-07) | Re-issue the PR-1/2/3 receipts from real runs; set ADR status. Add an ADR for set sizing (`reco-2.0.0`). |
| E-5 (F-21, F-26) | Parity test across all namespaces; add the 7 missing `common.json` keys in es/fr/ar; list uncertain es/fr/ar strings for native review. |
| E-6 (F-23) | Stabilise load-sensitive tests (e.g. `VoiceHub.test.tsx`). |
| E-7 (F-18, F-24) | Optional, only after E-1…E-6 pass. Extract `useActivityCards` and `useExitFlow` from `App.tsx`; move the summary, answer-link and review-builder code out of `handler.ts`; consolidate `FOCUS_CATEGORY_IDS`. Characterisation tests first; no behaviour change. |

## 11. Gates (each PR, from a clean clone)

```
npm ci
npm run verify:governance
npm run lint
npm run typecheck:test
npx supabase start && npx supabase db reset      # PR-A and PR-B (local only)
npm run db:verify && npm run docs:db:check       # PR-A and PR-B
npx vitest run            # record file and test counts; name every failure
npm run build
npm run test:e2e          # record viewports: 1280×800, 1024×600, 390×844, 360×640, plus one ar-SA run
```

- A receipt contains the real output, the commit SHA of the change, and every gate not run, with the reason. A gate marked "not run" blocks the PR.
- On iteration 41, five DB-backed suites failed only because no local Postgres was running. They must run in PR-A and PR-B.

## 12. Rules that apply everywhere

- **Locales:** en-US, es-ES, fr-FR and ar-SA (no `ar-AR`). Every new string goes in all four; list uncertain ones for native review.
- **Layout:** use `useDirection()` and logical CSS. Never use `window.innerWidth` for layout; use ResizeObserver or container queries on the stage.
- **Server owns the numbers.** It computes every number, size, option and explanation. The client never recomputes pacing or set sizes. A missing figure omits its line.
- **Limits:**
  - no new npm dependencies;
  - no `any`, `@ts-ignore` or lint bypasses;
  - API changes are limited to the additive optional fields named here: `activityProgress`, `setPlan`, `nextSet`, `options`, `todayProgress`, `comeBack`, `tomorrow`, `pacing.explain`, `duration_seconds`, `set_size`, `set_reason`.

## 13. Stop-and-ask

Stop and ask the owner before any of the following:
- any migration beyond M-1…M-4;
- any island markup change beyond C-4;
- adding a dependency;
- any other contract change;
- showing `urgency` or any projection;
- push notifications;
- touching auth or CI;
- non-English officer behaviour (R-4 is on hold);
- changing a §5.9 constant outside `params.ts` or without a version bump.

## 14. Asset index (`docs/plans/assets/ui-redesign/`)

| File | Covers | PR |
|---|---|---|
| `index.html` | Entry point | — |
| `set-sizing-calculator.html` | Runnable `computeSetPlan`, golden personas, constants (test fixture) | B |
| `practice-study-set-and-next-steps.html` | Sized set, ring, natural/fatigue end, next set, bonus, soft guidance, come-back, contract, S-1…S-8 | B |
| `card-stage-and-fit.html` | Fill/centre, chat-only blur, tiers, Details swap, report scroll exception, live fit matrix | C |
| `stop-button-redesign.html` | Session ring states, composer demo, X-1…X-6 | C |
| `left-panel-performance-redesign.html` | Coverage, removals, Activity strip, L-1…L-5 | D |
| `right-panel-next-step-and-weekly-goal.html` | Next Step card, mobile switch, weekly-goal explainer, R-1…R-6 | D |

Every asset has light/dark and LTR/RTL toggles. Conflicts are resolved as follows:
- asset vs plan on **layout**: the asset wins;
- asset vs plan on **behaviour**: the plan wins;
- code or governance vs either: stop and ask.

## 15. Verified while writing

**On iteration 41:**

| Check | Result |
|---|---|
| `tsc` | pass |
| `eslint --max-warnings 0` | pass |
| `verify:governance` | pass |
| `build` | pass (pre-existing 1.85 MB chunk warning) |
| full `vitest` | 1423 tests passed; 5 DB suites failed with no local Postgres; `VoiceHub.test.tsx` flaky under load |

**Read for this plan:** the recommendation engine (`params.ts`, `types.ts`, `pacing.ts`, `evidence.ts`, `itemModel.ts`, `stages.ts`, `scheduler/`) and the learner-profile, evidence-capture, recommendation-history and learning-activities migrations.

**Algorithm and assets:**
- The set-sizing algorithm was implemented in Python and in JS. Both produce identical golden results, and the §5.11 properties held across 40,000 random learners.
- All seven assets render with no console errors in light, dark, LTR and RTL.

**Not run:** Playwright E2E against the app, the DB-backed suites, screen-reader checks.
