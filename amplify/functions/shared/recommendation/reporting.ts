// F-08 PR-2: the plan's reporting summary. It reuses the same builders as the
// stored report facts so the left panel and the report cannot disagree.

import { buildReviewSummary, buildSimulations, firstTryWindow } from '../reporting/compute';
import type { ActivitySignals, LearnerSnapshot, PlanReporting, RecommendationPlan } from './types';

export function computePlanReporting(
  snapshot: LearnerSnapshot,
  plan: RecommendationPlan,
  activity: ActivitySignals,
): PlanReporting {
  return {
    v: 1,
    review: buildReviewSummary(plan, snapshot.accountTimezone, snapshot.localDate ?? snapshot.now.slice(0, 10)),
    firstTry30d: firstTryWindow(snapshot, snapshot.now),
    activity: {
      activeDaysLast14: activity.activeDaysLast14,
      daysSinceLastMock: activity.daysSinceLastMock,
    },
    // The plan snapshot does not load per-answer exam rows, so most-missed
    // chips stay empty here; the stored report facts carry them.
    simulations: buildSimulations(snapshot, plan, []),
  };
}
