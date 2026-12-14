// F-17 PLAN-REC-01 PR-07: pacing, workload, targets and urgency.

import {
  BUFFER_DAYS,
  DAILY_MAX,
  DAILY_MIN,
  FINAL_WEEK_DAYS,
  NEW_ITEM_ANSWERS,
  STUDY_DAYS_PER_WEEK,
  TIMEFRAME_DAYS,
  WEAK_ITEM_ANSWERS,
} from './params';
import { diffDays } from './time';
import type {
  AggregateResult,
  InterviewTimeframe,
  ItemModelResult,
  ItemStatus,
  LearnerSnapshot,
  PacingExplain,
  PacingResult,
  Urgency,
} from './types';

export interface PacingInput {
  aggregate: AggregateResult;
  model: ItemModelResult;
}

export function computeWorkload(byStatus: Record<ItemStatus, number>, dueCount: number): number {
  return NEW_ITEM_ANSWERS * byStatus.unseen
    + WEAK_ITEM_ANSWERS * (byStatus.learning + byStatus.shaky + byStatus.lapsed)
    + dueCount;
}

export function computeTargets(
  workload: number,
  studyDays: number,
  timeframe: InterviewTimeframe | null,
): { dailyTarget: number; proposedWeeklyTarget: number } {
  const dailyTarget = Math.min(
    DAILY_MAX,
    Math.max(DAILY_MIN, Math.ceil(workload / Math.max(1, studyDays))),
  );
  const proposedWeeklyTarget = timeframe === null ? 20 : dailyTarget * 5;
  return { dailyTarget, proposedWeeklyTarget };
}

export function urgencyFor(
  assumedDaysLeft: number | null,
  projectedReadyInDays: number | null,
): Urgency {
  if (assumedDaysLeft === null || assumedDaysLeft <= 0) return 'unknown';
  if (assumedDaysLeft <= FINAL_WEEK_DAYS) return 'final_week';
  if (projectedReadyInDays !== null && projectedReadyInDays > assumedDaysLeft - BUFFER_DAYS) {
    return 'behind';
  }
  if (projectedReadyInDays !== null && projectedReadyInDays < assumedDaysLeft / 2) {
    return 'relaxed';
  }
  return 'on_pace';
}

export function computePacing(snapshot: LearnerSnapshot, input: PacingInput): PacingResult {
  const timeframe = snapshot.profile.interviewTimeframe;
  const profileUpdatedAt = snapshot.profile.learningProfileUpdatedAt;
  const daysSinceProfileUpdate = profileUpdatedAt === null
    ? 0
    : Math.max(0, Math.floor(diffDays(profileUpdatedAt, snapshot.now)));
  const assumedDaysLeft = timeframe === null
    ? null
    : TIMEFRAME_DAYS[timeframe] - daysSinceProfileUpdate;
  const dueCount = Object.values(input.model.items)
    .filter((state) => state.overdueRatio > 0)
    .length;
  const workload = computeWorkload(input.aggregate.overall.byStatus, dueCount);
  const studyDays = assumedDaysLeft === null
    ? 1
    : Math.max(1, Math.floor((assumedDaysLeft * STUDY_DAYS_PER_WEEK) / 7));
  const { dailyTarget, proposedWeeklyTarget } = computeTargets(workload, studyDays, timeframe);
  const userWeeklyTarget = snapshot.settings.weeklyTarget;
  const pace = userWeeklyTarget !== null && userWeeklyTarget > 0
    ? userWeeklyTarget / 7
    : Math.max(1, input.aggregate.activity.trailingPace);
  const projectedReadyInDays = workload === 0 ? 0 : Math.ceil(workload / pace);
  const explain: PacingExplain = {
    unseen: input.aggregate.overall.byStatus.unseen,
    weak: input.aggregate.overall.byStatus.learning
      + input.aggregate.overall.byStatus.shaky
      + input.aggregate.overall.byStatus.lapsed,
    due: dueCount,
    workload,
    timeframe,
    studyDays: timeframe === null ? null : studyDays,
    dailyTarget: timeframe === null ? null : dailyTarget,
    weeklyTarget: proposedWeeklyTarget,
    usedDefault: timeframe === null,
  };

  return {
    timeframe,
    assumedDaysLeft,
    urgency: urgencyFor(assumedDaysLeft, projectedReadyInDays),
    dailyTarget,
    proposedWeeklyTarget,
    userWeeklyTarget,
    projectedReadyInDays,
    workload,
    studyDays,
    daysSinceLastActivity: input.aggregate.activity.daysSinceLastActivity,
    explain,
  };
}
