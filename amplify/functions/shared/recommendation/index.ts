// F-17 PLAN-REC-01 PR-07: the public, pure recommendation plan entry point.
// computePlan wires the pool, item model, aggregates, readiness, English,
// pacing, stage machine and policy into one deterministic snapshot-in/plan-out
// contract. It never reads a clock, never throws for expected degradation, and
// never renders user-facing text.

import { computeAggregate } from './aggregate';
import { computeEnglish } from './english';
import { getExamFormat } from './examFormats';
import { normalizeEvidence } from './evidence';
import { computeItemModel } from './itemModel';
import { isProfileComplete } from './onboardingTable';
import { computePacing } from './pacing';
import { computePolicy } from './policy';
import { resolvePool } from './pool';
import { computePlanReporting } from './reporting';
import { computeMarginalGains, computeReadiness } from './readiness';
import { computeStage } from './stages';
import { toMillis } from './time';
import { ENGINE_VERSION, MOCK_RECENCY_DAYS, PRIOR_MEAN } from './params';
import type {
  LearnerSnapshot,
  MockExam,
  RecommendationPlan,
  StageResult,
} from './types';

function latestCompletedMock(snapshot: LearnerSnapshot): MockExam | null {
  return snapshot.mockExams
    .filter((exam) => exam.status === 'completed' && exam.completedAt !== null)
    .sort((left, right) =>
      toMillis(right.completedAt ?? right.createdAt) - toMillis(left.completedAt ?? left.createdAt))[0] ?? null;
}

function recentPassingMock(snapshot: LearnerSnapshot, passMark: number): boolean {
  const latest = latestCompletedMock(snapshot);
  if (!latest?.completedAt) return false;
  if ((latest.correctCount ?? 0) < passMark) return false;
  return (toMillis(snapshot.now) - toMillis(latest.completedAt)) / (24 * 60 * 60 * 1000)
    <= MOCK_RECENCY_DAYS;
}

function mockCompletedSince(snapshot: LearnerSnapshot, createdAt: string | null): boolean {
  if (createdAt === null) return false;
  return snapshot.mockExams.some((exam) =>
    exam.status === 'completed'
    && exam.completedAt !== null
    && toMillis(exam.completedAt) > toMillis(createdAt));
}

export { selectNextItem } from './scheduler';
export type {
  ExamMasterySnapshot,
  ExamSelectionState,
  SelectedItem,
  SelectNextItemInput,
} from './types';

export function computePlan(snapshot: LearnerSnapshot): RecommendationPlan {
  const pool = resolvePool(snapshot, 'standard');
  const format = getExamFormat(pool.formatId);
  const evidence = normalizeEvidence(snapshot);
  const model = computeItemModel(snapshot, evidence, pool.items);
  const readinessInput = {
    snapshot,
    poolItems: pool.items,
    model,
    format,
  };
  const readiness = computeReadiness(readinessInput);
  const gains = computeMarginalGains(readinessInput, readiness.probability ?? undefined);
  const aggregate = computeAggregate(snapshot, model, pool.items, gains.gains);
  const english = computeEnglish(snapshot, format);
  const pacing = computePacing(snapshot, { aggregate, model });
  const previous = snapshot.previousSnapshot;
  const recentMockResults = aggregate.overall.lastMockResults;
  const stage: StageResult = computeStage(snapshot, {
    aggregate,
    readiness,
    pacing,
    motivation: snapshot.profile.learningMotivation,
    recentPassingMock: recentPassingMock(snapshot, format.passMark),
    mockCompletedSincePrevious: mockCompletedSince(snapshot, previous?.createdAt ?? null),
    previousStage: previous?.stage ?? null,
    previousReadiness: previous?.readiness ?? null,
    enteredAt: previous?.createdAt ?? snapshot.now,
    recentMockResults,
  });
  const policy = computePolicy({
    snapshot,
    pool,
    format,
    aggregate,
    model,
    readiness,
    english,
    pacing,
    stage,
  });

  const items: RecommendationPlan['items'] = {};
  for (const item of pool.items) {
    const state = model.items[item.id];
    if (!state) continue;
    items[item.id] = {
      status: state.status,
      pKnow: state.pKnow,
      dueAt: state.dueAt,
    };
  }

  const plan: RecommendationPlan = {
    engineVersion: ENGINE_VERSION,
    generatedAt: snapshot.now,
    degraded: snapshot.degradedReasons.length > 0,
    degradedReasons: [...snapshot.degradedReasons],
    profile: {
      ...snapshot.profile,
      profileComplete: isProfileComplete(snapshot.profile),
    },
    examFormat: {
      testVersion: pool.version,
      poolKind: pool.kind,
      poolSize: format.poolSize,
      questionsAsked: format.questionCount,
      passMark: format.passMark,
      failAtIncorrect: format.earlyStopIncorrect,
      englishRequired: format.englishRequired,
    },
    stage,
    readiness,
    english,
    coverage: {
      seen: model.distinctItemsSeen,
      mastered: aggregate.overall.byStatus.mastered,
      poolSize: pool.items.length,
      byStatus: aggregate.overall.byStatus,
    },
    categories: aggregate.categories,
    pacing,
    primary: policy.primary,
    secondary: policy.secondary,
    sessionPlan: policy.sessionPlan,
    itemQueue: [],
    items,
    reasons: policy.reasons,
    calibration: {
      selfRatedPrior: PRIOR_MEAN[snapshot.profile.selfRatedCivics ?? 'missing'],
      measuredFirstAttemptRate: model.prior.observedMean,
      gap: model.calibration.label,
    },
  };

  plan.reporting = computePlanReporting(snapshot, plan, aggregate.activity);
  return plan;
}
