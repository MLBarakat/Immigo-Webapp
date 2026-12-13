// Plan v4 §5.2/§5.3: server-side set sizing.
//
// The client never writes set_size or set_reason. On the first server call that
// references an unfrozen Practice/Study activity this module builds the same
// snapshot the recommendation engine uses, computes the plan and freezes it
// idempotently through the service role.

import { computePlan } from '../../shared/recommendation';
import { buildLearnerSnapshot } from '../../shared/recommendation/io/snapshotBuilder';
import type { RecommendationDb } from '../../shared/recommendation/io/supabase';
import { STUDY_DAYS_PER_WEEK } from '../../shared/recommendation/params';
import {
  computeSetPlan,
  shouldEndSetEarly,
  type SetAnswerSignal,
  type SetPlan,
  type SetPlanInput,
} from '../../shared/recommendation/setSize';
import { addDayKey, localDate } from '../../shared/recommendation/time';
import type {
  ActivityRecord,
  GradedAnswer,
  LearnerSnapshot,
  RecommendationPlan,
  SimulationMode,
} from '../../shared/recommendation/types';

export interface SetPlanView {
  size: number;
  kind: 'core' | 'bonus';
  estMinutes: number;
  reasons: ReturnType<typeof computeSetPlan>['reasons'];
}

export interface ActivityProgress {
  answered: number;
  setSize: number;
  complete: boolean;
  endReason?: 'set_complete' | 'fatigue_end';
  /** §5.7(c): one recovery question is served before the set ends. */
  serveRecovery?: boolean;
}

const MAX_GAP_SECONDS = 300;

function distinct(values: Iterable<string>): number {
  return new Set(values).size;
}

function daysSinceMonday(dayKey: string): number {
  const day = new Date(`${dayKey}T00:00:00.000Z`).getUTCDay();
  return (day + 6) % 7;
}

function answersInMode(snapshot: LearnerSnapshot, mode: SimulationMode): GradedAnswer[] {
  return snapshot.gradedAnswers
    .filter((answer) => answer.simulationMode === mode)
    .slice()
    .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
}

/** Per-question gaps inside each activity, with the first gap from started_at. */
function activityGaps(
  snapshot: LearnerSnapshot,
  mode: SimulationMode,
  timeZone: string,
  onlyLocalDate?: string,
): { byActivity: Map<string, number[]> } {
  const byActivity = new Map<string, number[]>();
  const answers = answersInMode(snapshot, mode).filter((answer) => answer.activityId !== null);
  const startedAt = new Map(snapshot.activities.map((activity) => [activity.id, activity.startedAt]));
  const grouped = new Map<string, GradedAnswer[]>();
  for (const answer of answers) {
    if (answer.activityId === null) continue;
    const list = grouped.get(answer.activityId) ?? [];
    list.push(answer);
    grouped.set(answer.activityId, list);
  }
  for (const [activityId, list] of grouped) {
    if (onlyLocalDate !== undefined) {
      const activity = snapshot.activities.find((entry) => entry.id === activityId);
      const day = activity ? localDate(activity.startedAt, timeZone) : null;
      if (day !== onlyLocalDate) continue;
    }
    let previous = startedAt.get(activityId) ?? list[0]?.createdAt;
    if (!previous) continue;
    const gaps: number[] = [];
    for (const answer of list) {
      const gap = (Date.parse(answer.createdAt) - Date.parse(previous)) / 1000;
      if (gap > 0 && gap <= MAX_GAP_SECONDS) gaps.push(gap);
      previous = answer.createdAt;
    }
    if (gaps.length > 0) byActivity.set(activityId, gaps);
  }
  return { byActivity };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function weightedAccuracy(snapshot: LearnerSnapshot, mode: SimulationMode): number | null {
  const answers = answersInMode(snapshot, mode);
  const activityIds = [...new Set(answers.map((answer) => answer.activityId).filter((id): id is string => id !== null))];
  if (activityIds.length < 2) return null;
  const recent = activityIds.slice(-2);
  const rows = answers.filter((answer) => answer.activityId !== null && recent.includes(answer.activityId));
  if (rows.length === 0) return null;
  let total = 0;
  for (const answer of rows) {
    const base = answer.verdict === 'correct' ? 1 : answer.verdict === 'partial' ? 0.5 : 0;
    const weight = answer.usedHint ? 0.7 : answer.reasked ? 0.8 : 1;
    total += base * weight;
  }
  return total / rows.length;
}

function earlyExitCount(activities: ActivityRecord[], mode: SimulationMode): number {
  return activities
    .filter((activity) => activity.mode === mode)
    .slice(0, 5)
    .filter((activity) =>
      (activity.outcome === 'exited' || activity.outcome === 'interrupted')
      && activity.setSize !== null
      && activity.answeredCount < activity.setSize)
    .length;
}

function completedStreak(activities: ActivityRecord[], mode: SimulationMode): number {
  let streak = 0;
  for (const activity of activities.filter((entry) => entry.mode === mode)) {
    if (activity.outcome === 'completed') streak += 1;
    else break;
  }
  return streak;
}

function activeDaysLast14(snapshot: LearnerSnapshot, timeZone: string): number {
  const today = snapshot.localDate ?? localDate(snapshot.now, timeZone);
  const from = addDayKey(today, -13);
  return distinct(
    snapshot.gradedAnswers
      .map((answer) => localDate(answer.createdAt, timeZone))
      .filter((day) => day >= from && day <= today),
  );
}

/** §5.3: every input comes from data the app already collects. */
export function buildSetPlanInput(
  snapshot: LearnerSnapshot,
  plan: RecommendationPlan,
  mode: 'practice' | 'study',
): SetPlanInput {
  const timeZone = snapshot.accountTimezone;
  const today = snapshot.localDate ?? localDate(snapshot.now, timeZone);
  const mondayOffset = daysSinceMonday(today);
  const weekStart = addDayKey(today, -mondayOffset);
  const answers = answersInMode(snapshot, mode);
  const dayOf = (answer: GradedAnswer): string => localDate(answer.createdAt, timeZone);

  const weekBeforeToday = distinct(
    answers.filter((answer) => {
      const day = dayOf(answer);
      return day >= weekStart && day < today;
    }).map((answer) => answer.itemId),
  );
  const answeredToday = distinct(
    answers.filter((answer) => dayOf(answer) === today).map((answer) => answer.itemId),
  );
  const activeDaysThisWeekBefore = distinct(
    answers.filter((answer) => {
      const day = dayOf(answer);
      return day >= weekStart && day < today;
    }).map(dayOf),
  );
  const daysLeftInWeek = 7 - mondayOffset;
  const studyDaysLeft = Math.max(1, Math.min(
    daysLeftInWeek,
    STUDY_DAYS_PER_WEEK - activeDaysThisWeekBefore,
  ));

  const gaps = activityGaps(snapshot, mode, timeZone);
  const allGaps = [...gaps.byActivity.values()].flat();
  const recentGaps = allGaps.slice(-30);
  const medianSec = median(recentGaps);

  const queue = plan.itemQueue;
  const pHat = queue.length > 0
    ? queue.reduce((sum, entry) => sum + (plan.items[entry.itemId]?.pKnow ?? 0), 0) / queue.length
    : 0.5;

  const todayMinutes = [...activityGaps(snapshot, mode, timeZone, today).byActivity.values()]
    .flat()
    .reduce((sum, seconds) => sum + seconds, 0) / 60;
  const bonusDismissals = snapshot.recentEvents.filter((event) =>
    event.event === 'dismissed'
    && `${event.actionType} ${event.actionId}`.toLowerCase().includes('bonus')
    && localDate(event.createdAt, timeZone) === today).length;

  return {
    mode,
    weeklyTarget: snapshot.settings.weeklyTarget ?? plan.pacing.proposedWeeklyTarget,
    weekBeforeToday,
    studyDaysLeft,
    dailyTarget: plan.pacing.dailyTarget,
    answeredToday,
    stage: plan.stage.id,
    activities: snapshot.activities.filter((activity) => activity.mode === mode).length,
    seen: plan.coverage.seen,
    spoken: snapshot.profile.spokenEnglishLevel,
    medianSec,
    samples: recentGaps.length,
    pHat,
    aHat: weightedAccuracy(snapshot, mode),
    earlyExits: earlyExitCount(snapshot.activities, mode),
    completedStreak: completedStreak(snapshot.activities, mode),
    calibration: plan.calibration.gap,
    daysSinceLast: plan.pacing.daysSinceLastActivity,
    activeDays14: activeDaysLast14(snapshot, timeZone),
    pool: queue.length,
    special: snapshot.profile.ageResidencyException === 'special_65_20',
    activeMinutesToday: todayMinutes,
    bonusDismissals,
    overlays: plan.stage.overlays,
  };
}

export function setPlanView(plan: SetPlan): SetPlanView | null {
  if (plan.kind === 'none') return null;
  return {
    size: plan.size,
    kind: plan.kind,
    estMinutes: Math.max(1, Math.round((plan.size * (plan.sec ?? 60)) / 60)),
    reasons: plan.reasons,
  };
}

/**
 * §5.8: the ended set kind comes from the frozen activity row, never from the
 * next plan. A row without a frozen size has no set to label.
 */
export function endedSetKind(activity: {
  setSize: number | null;
  setReason: string | null;
}): 'core' | 'bonus' | 'none' {
  if (activity.setSize === null) return 'none';
  return activity.setReason === 'bonus' ? 'bonus' : 'core';
}

/** New Study questions are items answered here with no earlier answer. */
export function studyNewIntroduced(
  answers: Array<{ itemId: string }>,
  earlierItemIds: Iterable<string>,
): number {
  const earlier = new Set(earlierItemIds);
  return new Set(
    answers
      .map((answer) => answer.itemId)
      .filter((itemId) => !earlier.has(itemId)),
  ).size;
}

export interface SetSizeWriter {
  /** Writes set_size/set_reason only when the row is still unfrozen. */
  write(activityId: string, plan: SetPlan): Promise<void>;
}

/**
 * They freeze once per activity. A frozen row is returned untouched, so the
 * call is idempotent and the client can never grow the set mid-way.
 */
export async function freezeSetSize(params: {
  db: RecommendationDb;
  writer: SetSizeWriter;
  userId: string;
  activityId: string;
  mode: 'practice' | 'study';
  testVersion: '2008' | '2020';
  now: string;
}): Promise<SetPlan | null> {
  const { db, userId, activityId, mode, testVersion, now } = params;
  const existing = await db.from('learning_activities')
    .select('id,set_size')
    .eq('id', activityId)
    .eq('user_id', userId)
    .maybeSingle();
  if (existing.error || !existing.data) return null;
  if (typeof existing.data.set_size === 'number') return null;

  const snapshot = await buildLearnerSnapshot(db, userId, now, { testVersionOverride: testVersion });
  const plan = computePlan(snapshot);
  const setPlan = computeSetPlan(buildSetPlanInput(snapshot, plan, mode));
  if (setPlan.kind === 'none') return null;
  await params.writer.write(activityId, setPlan);
  return setPlan;
}

/**
 * §5.7: counts distinct questions answered in the activity, then applies the
 * natural end and the fatigue end. Gaps over five minutes are idle and dropped.
 */
export function evaluateActivityProgress(params: {
  activityId: string;
  setSize: number;
  startedAt: string;
  answers: Array<{ itemId: string; verdict: string; createdAt: string }>;
  aHat: number | null;
  medianSec: number | null;
  /**
   * §5.7(c): the fatigue marker was already stored before this turn, so the
   * answer just committed was the recovery question. The set ends on it
   * whether it was right or wrong.
   */
  recoveryPending?: boolean;
}): ActivityProgress {
  const ordered = [...params.answers].sort(
    (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt),
  );
  const answered = distinct(ordered.map((answer) => answer.itemId));
  const signals: SetAnswerSignal[] = [];
  let previous = params.startedAt;
  for (const answer of ordered) {
    const ms = (Date.parse(answer.createdAt) - Date.parse(previous));
    previous = answer.createdAt;
    signals.push({
      correct: answer.verdict === 'correct',
      ms: ms > 0 && ms <= MAX_GAP_SECONDS * 1000 ? ms : null,
    });
  }

  if (answered >= params.setSize) {
    return { answered, setSize: params.setSize, complete: true, endReason: 'set_complete' };
  }
  if (params.recoveryPending) {
    return { answered, setSize: params.setSize, complete: true, endReason: 'fatigue_end' };
  }
  const fatigue = shouldEndSetEarly({
    answersInSet: signals,
    answered,
    setSize: params.setSize,
    aHat: params.aHat,
    medianSec: params.medianSec,
  });
  if (fatigue.end) {
    return { answered, setSize: params.setSize, complete: true, endReason: 'fatigue_end' };
  }
  if (fatigue.serveRecovery) {
    return { answered, setSize: params.setSize, complete: false, serveRecovery: true };
  }
  return { answered, setSize: params.setSize, complete: false };
}

