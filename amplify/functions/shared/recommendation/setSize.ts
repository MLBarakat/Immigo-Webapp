// Plan v4 §5: adaptive set sizing (engine reco-2.0.0).
//
// Pure functions only. Every constant lives in params.ts. The TypeScript in
// computeSetPlan reproduces the reference (set-sizing-reference.py and
// set-sizing-calculator.html) exactly, including Math.floor(x + 0.5) rounding.

import { SET_PARAMS, type SetParams } from './params';
import type { CalibrationLabel, SimulationMode, SpokenEnglishLevel, StageId, StageOverlay } from './types';

export type SetPlanMode = Extract<SimulationMode, 'practice' | 'study'>;

export type SetReason =
  | 'weekly_share'
  | 'time_cap'
  | 'pool_limit'
  | 'warmup'
  | 'new_learner'
  | 'struggling'
  | 'early_exits'
  | 'short_habit'
  | 'final_week'
  | 'bonus'
  | 'fatigue_end';

export interface SetPlanInput {
  mode: SetPlanMode;
  /** Weekly graded-answer target (settings, else the pacing proposal). */
  weeklyTarget: number;
  weekBeforeToday: number;
  studyDaysLeft: number;
  dailyTarget: number;
  answeredToday: number;
  stage: StageId;
  activities: number;
  seen: number;
  spoken: SpokenEnglishLevel | null;
  medianSec: number | null;
  samples: number;
  /** Mean recall of the next capacity questions; null means "unknown". */
  pHat: number;
  aHat: number | null;
  earlyExits?: number;
  completedStreak?: number;
  calibration?: CalibrationLabel;
  daysSinceLast?: number | null;
  activeDays14?: number;
  pool: number;
  special?: boolean;
  activeMinutesToday?: number;
  bonusDismissals?: number;
  overlays?: StageOverlay[];
}

export type SetPlanKind = 'core' | 'bonus' | 'none';

export interface SetPlan {
  kind: SetPlanKind;
  /** Frozen number of questions; 0 when kind is none. */
  size: number;
  reasons: SetReason[];
  setsToday?: number;
  budget?: number;
  remaining?: number;
  capacity?: number;
  timeCap?: number;
  modeCap?: number;
  /** Estimated seconds per question, after the Study multiplier. */
  sec?: number;
  sit?: number;
  s?: number;
  fD?: number;
  F?: number;
  base?: number;
  /** Bonus only: put "Finish for today" first. */
  finishFirst?: boolean;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/** The reference rounds half up, not toward zero. */
const rnd = (value: number): number => Math.floor(value + 0.5);

export function computeSetPlan(input: SetPlanInput, P: SetParams = SET_PARAMS): SetPlan {
  const overlays = input.overlays ?? [];
  const finalWeek = overlays.includes('final_week');
  const returning = overlays.includes('returning') || (input.daysSinceLast ?? 0) >= P.RETURN_DAYS;
  const pool = input.pool;
  const reasons: SetReason[] = [];

  if (pool <= 0) return { kind: 'none', size: 0, reasons: ['pool_limit'] };

  // 0 speed
  let sec = input.medianSec && input.samples >= P.MEDIAN_MIN_SAMPLES
    ? input.medianSec
    : P.SEC_DEFAULT[input.spoken ?? 'null'];
  if (input.mode === 'study') sec *= P.STUDY_TIME_MULT;

  // 1 today's budget
  let budget = Math.ceil(Math.max(0, input.weeklyTarget - input.weekBeforeToday) / Math.max(1, input.studyDaysLeft));
  budget = Math.min(budget, Math.ceil(P.CATCHUP * input.dailyTarget));
  budget = Math.min(budget, Math.max(P.DAILY_MIN, Math.floor((P.CORE_DAY_MINUTES * 60) / sec)));
  budget = Math.max(budget, P.DAILY_MIN);
  let rem = budget - input.answeredToday;
  if (rem > 0 && rem < P.TAIL_MIN && input.answeredToday > 0) rem = 0;

  if (rem <= 0) {
    if ((input.bonusDismissals ?? 0) >= P.BONUS_DISMISS_LIMIT) {
      return { kind: 'none', size: 0, reasons: ['bonus'], budget };
    }
    const finishFirst = input.answeredToday >= P.SOFT_MULT * input.dailyTarget
      || (input.activeMinutesToday ?? 0) >= P.SOFT_MINUTES;
    return { kind: 'bonus', size: Math.min(P.BONUS_SIZE, pool), reasons: ['bonus'], finishFirst, budget };
  }

  // 2 capacity
  const early = input.activities < P.NEW_ACTIVITIES || input.seen < P.NEW_SEEN;
  const stage = input.stage;
  const sit = stage === 'profile_only' || stage === 'foundation' || input.activities < P.NEW_ACTIVITIES
    ? P.SIT_SHORT
    : stage === 'rehearsing' || stage === 'ready' || finalWeek
      ? P.SIT_LONG
      : P.SIT_STD;
  const timeCap = Math.floor((sit * 60) / sec);
  let modeCap: number = input.mode === 'study'
    ? P.STUDY_CAP
    : finalWeek
      ? P.FINAL_WEEK_PRACTICE_CAP
      : P.PRACTICE_CAP;
  if (input.special) modeCap = Math.min(modeCap, P.SPECIAL_CAP);
  const capacity = Math.max(P.FLOOR, Math.min(timeCap, modeCap));
  const binding = timeCap < modeCap && capacity === Math.max(P.FLOOR, timeCap) ? 'time_cap' : 'mode_cap';

  // 3 difficulty (85% target)
  const s = input.aHat === null || input.aHat === undefined
    ? input.pHat
    : 0.5 * input.pHat + 0.5 * input.aHat;
  const fD = clamp(1 + P.DIFF_GAIN * (s - P.TARGET), P.DIFF_MIN, P.DIFF_MAX);

  // 4 behaviour
  const fE = (input.earlyExits ?? 0) >= 2
    ? P.EXIT_SHRINK
    : (input.completedStreak ?? 0) >= 5
      ? P.STREAK_GROW
      : 1;
  const fC = input.calibration === 'self_higher' && input.mode === 'practice' ? P.CAL_SHRINK : 1;
  const F = clamp(fD * fE * fC, P.F_MIN, P.F_MAX);
  const hard = [capacity, pool];
  if (returning) {
    hard.push(P.RETURN_CAP);
    reasons.push('warmup');
  }
  if (early) {
    hard.push(P.NEW_CAP);
    reasons.push('new_learner');
  }
  if ((input.activeDays14 ?? 14) < P.IRREGULAR_DAYS && !early) {
    hard.push(Math.max(P.FLOOR, Math.ceil(input.dailyTarget / 2)));
    reasons.push('short_habit');
  }
  const upper = Math.min(...hard);

  // 5 even split + clamp
  const sets = Math.ceil(rem / capacity);
  const base = Math.ceil(rem / sets);
  const raw = rnd(base * F);
  let size = clamp(raw, Math.min(P.FLOOR, pool), upper);
  size = Math.min(size, Math.max(rem, Math.min(P.FLOOR, pool)));

  if (fD < P.STRUGGLE_FD) reasons.push('struggling');
  if (fE < 1) reasons.push('early_exits');
  if (finalWeek && input.mode === 'practice') reasons.push('final_week');
  if (size === pool && pool < base) reasons.push('pool_limit');
  if (binding === 'time_cap' && timeCap < P.FLOOR) reasons.push('time_cap');
  reasons.push('weekly_share');

  return {
    kind: 'core',
    size,
    setsToday: sets,
    budget,
    remaining: rem,
    capacity,
    timeCap,
    modeCap,
    sec: Math.round(sec),
    sit,
    s: Number(s.toFixed(3)),
    fD: Number(fD.toFixed(3)),
    F: Number(F.toFixed(3)),
    base,
    reasons,
  };
}

/** The first non-`weekly_share` reason is stored on the activity row. */
export function primarySetReason(plan: SetPlan): SetReason {
  return plan.reasons.find((reason) => reason !== 'weekly_share') ?? 'weekly_share';
}

// ---------------------------------------------------------------------------
// Fatigue end (§5.7)
// ---------------------------------------------------------------------------

export interface SetAnswerSignal {
  correct: boolean;
  /** Time spent on the answer in milliseconds; null when not measured. */
  ms: number | null;
}

export type FatigueTrigger = 'accuracy' | 'pace' | 'misses';

export interface FatigueDecision {
  /** End the set now, after this answer. */
  end: boolean;
  /** Show one recovery question next, then end whatever the outcome. */
  serveRecovery: boolean;
  trigger: FatigueTrigger | null;
}

const NO_END: FatigueDecision = { end: false, serveRecovery: false, trigger: null };

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

/**
 * §5.7: applies after four or more answers in the set and while the set is
 * unfinished. Accuracy and pace end the set on a correct answer; three
 * consecutive misses serve one recovery question that ends the set either way.
 */
export function shouldEndSetEarly(
  input: {
    answersInSet: SetAnswerSignal[];
    answered: number;
    setSize: number;
    aHat: number | null;
    medianSec: number | null;
    /** True when the question just answered was the recovery question. */
    lastWasRecovery?: boolean;
  },
  P: SetParams = SET_PARAMS,
): FatigueDecision {
  const { answersInSet, answered, setSize } = input;
  if (answered >= setSize) return NO_END;
  if (answersInSet.length < P.FATIGUE_MIN_ANSWERS) return NO_END;

  const lastFour = answersInSet.slice(-4);
  const trailingMisses = (() => {
    let count = 0;
    for (let index = answersInSet.length - 1; index >= 0; index -= 1) {
      if (answersInSet[index].correct) break;
      count += 1;
    }
    return count;
  })();

  if (trailingMisses >= P.FATIGUE_MISSES) {
    if (input.lastWasRecovery) return endsAfterRecovery();
    return { end: false, serveRecovery: true, trigger: 'misses' };
  }

  const accuracy = lastFour.filter((answer) => answer.correct).length / lastFour.length;
  const target = input.aHat ?? P.DEFAULT_AHAT;
  const slow = input.medianSec !== null
    ? median(lastFour.map((answer) => answer.ms ?? 0)) >= P.FATIGUE_SLOW * input.medianSec
    : false;
  const lowAccuracy = accuracy <= target - P.FATIGUE_ACC_DROP;

  if (!lowAccuracy && !slow) return NO_END;
  const last = answersInSet[answersInSet.length - 1];
  return {
    // End on a success: the trigger fires again on the answer that is correct.
    end: last.correct,
    serveRecovery: false,
    trigger: lowAccuracy ? 'accuracy' : 'pace',
  };
}

/**
 * §5.7 (c): once the recovery question is served, the set ends on it whether
 * it is right or wrong.
 */
export function endsAfterRecovery(): FatigueDecision {
  return { end: true, serveRecovery: false, trigger: 'misses' };
}

// ---------------------------------------------------------------------------
// Come-back hook (§5.8)
// ---------------------------------------------------------------------------

export interface ComeBackItem {
  dueAt: string | null;
}

export interface ComeBack {
  /** ISO instant, rounded to the local hour. */
  at: string;
  count: number;
}

function zonedOffsetMs(instant: number, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date(instant));
  const value = (type: string): number => Number(parts.find((part) => part.type === type)?.value ?? '0');
  const asUtc = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour') % 24,
    value('minute'),
    value('second'),
  );
  return asUtc - instant;
}

/** Convert a local wall-clock time to its UTC instant (DST-safe enough for a day). */
function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  timeZone: string,
): number {
  const guess = Date.UTC(year, month - 1, day, hour, 0, 0, 0);
  let instant = guess - zonedOffsetMs(guess, timeZone);
  instant = guess - zonedOffsetMs(instant, timeZone);
  return instant;
}

function localParts(instant: number, timeZone: string): { year: number; month: number; day: number; hour: number } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date(instant));
  const value = (type: string): number => Number(parts.find((part) => part.type === type)?.value ?? '0');
  return { year: value('year'), month: value('month'), day: value('day'), hour: value('hour') % 24 };
}

/**
 * §5.8: the earliest hour, at least two hours from now and no later than 21:00
 * local, at which at least five items become due. Omitted when no such hour
 * exists (fewer than five due, or it is already past 21:00 local).
 */
export function computeComeBack(
  items: ComeBackItem[],
  now: string,
  timeZone: string,
  P: SetParams = SET_PARAMS,
): ComeBack | null {
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) return null;
  const earliest = nowMs + P.COMEBACK_MIN_GAP_H * 60 * 60 * 1000;
  const today = localParts(nowMs, timeZone);
  if (today.hour >= P.COMEBACK_LATEST_HOUR) return null;

  const dueCount = (at: number): number => items.filter((item) => {
    if (item.dueAt === null) return false;
    const due = Date.parse(item.dueAt);
    return Number.isFinite(due) && due > nowMs && due <= at;
  }).length;

  const startParts = localParts(earliest, timeZone);
  // Start at the next whole local hour at or after the minimum gap.
  let hour = startParts.hour;
  const startOnHour = zonedWallTimeToUtc(startParts.year, startParts.month, startParts.day, hour, timeZone);
  if (startOnHour < earliest) hour += 1;

  for (; hour <= P.COMEBACK_LATEST_HOUR; hour += 1) {
    const candidate = zonedWallTimeToUtc(startParts.year, startParts.month, startParts.day, hour, timeZone);
    if (candidate < earliest) continue;
    const count = dueCount(candidate);
    if (count >= P.COMEBACK_MIN_ITEMS) {
      return { at: new Date(candidate).toISOString(), count };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Next-step options (§5.8)
// ---------------------------------------------------------------------------

export type NextOptionKind = 'next_set' | 'quick_quiz' | 'switch' | 'bonus' | 'mock' | 'english' | 'finish';

export interface NextOption {
  id: string;
  kind: NextOptionKind;
  /** Optional label code; the client localises it. */
  label?: 'study_next_topic' | 'practice_weak' | 'mock' | 'english' | 'tomorrow';
  size?: number;
  estMinutes?: number;
  recommended: boolean;
}

export interface NextOptionsContext {
  /** The set that just ended, if any. */
  endedKind: 'core' | 'bonus' | 'none';
  /** New questions introduced in the ended Study set. */
  studyNewIntroduced?: number;
  mockTakenInLast24h?: boolean;
  englishEnabled?: boolean;
  /** Remaining days of review data for the tomorrow teaser. */
  tomorrowDue?: number;
  bonusDismissals?: number;
}

/**
 * §5.8: at most four options with "Finish for today" always present. The next
 * core plan is computed by the caller from updated counts.
 */
export function buildNextOptions(
  next: SetPlan,
  context: NextOptionsContext,
): NextOption[] {
  const options: NextOption[] = [];
  const estimate = (size: number): number => Math.max(1, Math.round((size * (next.sec ?? 60)) / 60));
  const dismissed = (context.bonusDismissals ?? 0) >= 2;

  if (next.kind === 'core') {
    const quickQuiz = context.endedKind !== 'none'
      && context.studyNewIntroduced !== undefined
      && context.studyNewIntroduced >= 3;
    options.push({
      id: 'next-set',
      kind: quickQuiz ? 'quick_quiz' : 'next_set',
      size: next.size,
      estMinutes: estimate(next.size),
      recommended: !next.finishFirst,
    });
    if (context.mockTakenInLast24h === false) {
      options.push({ id: 'mock', kind: 'mock', label: 'mock', recommended: false });
    } else if (context.englishEnabled) {
      options.push({ id: 'english', kind: 'english', label: 'english', recommended: false });
    } else {
      options.push({ id: 'switch', kind: 'switch', label: 'study_next_topic', recommended: false });
    }
  } else if (next.kind === 'bonus') {
    if (!dismissed) {
      const bonus: NextOption = {
        id: 'bonus',
        kind: 'bonus',
        size: next.size,
        estMinutes: estimate(next.size),
        recommended: !next.finishFirst,
      };
      if (next.finishFirst) {
        // Soft guidance: Finish first, the bonus stays available below it.
        options.push({ id: 'finish', kind: 'finish', recommended: true });
        options.push(bonus);
      } else {
        options.push(bonus);
      }
    }
    if (context.mockTakenInLast24h === false) {
      options.push({ id: 'mock', kind: 'mock', label: 'mock', recommended: false });
    } else if (context.englishEnabled) {
      options.push({ id: 'english', kind: 'english', label: 'english', recommended: false });
    }
  }

  if (!options.some((option) => option.kind === 'finish')) {
    options.push({ id: 'finish', kind: 'finish', recommended: options.length === 0 });
  }
  return options.slice(0, 4);
}
