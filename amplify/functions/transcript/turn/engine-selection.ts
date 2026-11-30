// F-17 PLAN-REC-01 PR-H: engine-backed item selection for the transcript
// Lambda. These helpers stay inert while RECOMMENDATION_ENGINE_MODE is off or
// shadow; only `on` makes them user-visible. The handler keeps its response
// contract and uses these helpers to replace the legacy selectors.

import { computePlan, selectNextItem } from '../../shared/recommendation';
import { buildLearnerSnapshot } from '../../shared/recommendation/io/snapshotBuilder';
import type { RecommendationDb } from '../../shared/recommendation/io/supabase';
import type {
  ExamMasterySnapshot,
  ExamSelectionState,
  RecommendationPlan,
} from '../../shared/recommendation/types';
import { allItems, getItem } from './bank';
import { filterItemsByFocus } from './focus';
import type { ModeOnboardingStats } from './mode-onboarding';
import type { MockExamMasterySnapshot } from './mock-exam-selector';
import type { CivicsItem, TestVersion } from './types';

interface EngineFocus {
  all: boolean;
  categoryIds: string[];
  labels?: string[];
}

/** Builds the same plan the /recommendations endpoint would return. */
export async function buildEnginePlan(
  db: RecommendationDb,
  userId: string,
  testVersion: TestVersion,
  now?: string,
): Promise<RecommendationPlan> {
  const snapshot = await buildLearnerSnapshot(
    db,
    userId,
    now ?? new Date().toISOString(),
    { testVersionOverride: testVersion },
  );
  return computePlan(snapshot);
}

/**
 * D-13: mastered means the engine's `mastered` status. Lapsed and every other
 * seen status stay in the weak pool, as the protected Standard mix expects.
 */
export function engineExamState(
  plan: RecommendationPlan,
  legacyMastery: readonly MockExamMasterySnapshot[],
  previousMissItemIds: readonly string[],
): ExamSelectionState {
  const mastery: ExamMasterySnapshot[] = legacyMastery.map((snapshot) => ({
    itemId: snapshot.itemId,
    attempts: snapshot.attempts,
    correctCount: snapshot.correctCount,
    lastSeenAt: snapshot.lastSeenAt,
    mastered: plan.items[snapshot.itemId]?.status === 'mastered',
  }));
  return {
    askedItemIds: [],
    mastery,
    previousMissItemIds: [...previousMissItemIds],
  };
}

/** Practice and Study entry gates read counts from engine item statuses. */
export function engineModeProgressStats(
  plan: RecommendationPlan,
  testVersion: TestVersion,
  focus: EngineFocus,
): ModeOnboardingStats {
  const items = allItems(testVersion);
  const focusPool = focus.all ? items : filterItemsByFocus(items, focus.categoryIds);

  const count = (pool: readonly CivicsItem[]) => {
    let mastered = 0;
    let practicedNotMastered = 0;
    let notPracticed = 0;
    for (const item of pool) {
      const status = plan.items[item.id]?.status ?? 'unseen';
      if (status === 'unseen') notPracticed += 1;
      else if (status === 'mastered') mastered += 1;
      else practicedNotMastered += 1;
    }
    return { mastered, practicedNotMastered, notPracticed };
  };

  return {
    overall: count(items),
    focus: count(focusPool.length > 0 ? focusPool : items),
    focusLabels: focus.labels ?? [],
    allFocusAreas: focus.all,
  };
}

/** D-12: every format limit comes from the plan, never a bank-size constant. */
export function engineExamLimits(plan: RecommendationPlan): {
  questionsAsked: number;
  passMark: number;
  failAtIncorrect: number;
} {
  return {
    questionsAsked: plan.examFormat.questionsAsked,
    passMark: plan.examFormat.passMark,
    failAtIncorrect: plan.examFormat.failAtIncorrect,
  };
}

export function selectEngineQuestion(params: {
  plan: RecommendationPlan;
  mode: 'practice' | 'study';
  focus: EngineFocus;
  askedThisSessionIds: string[];
  currentItemId?: string | null;
  seed?: string;
}): { item: CivicsItem; cycleRestarted: boolean } | null {
  const selected = selectNextItem({
    plan: params.plan,
    mode: params.mode,
    focus: { all: params.focus.all, categoryIds: params.focus.categoryIds },
    askedThisSessionIds: params.askedThisSessionIds,
    currentItemId: params.currentItemId,
    seed: params.seed,
  });
  if (!selected) return null;
  const item = getItem(selected.itemId, params.plan.examFormat.testVersion);
  return item ? { item, cycleRestarted: selected.cycleRestarted } : null;
}

export function selectEngineExamQuestion(params: {
  plan: RecommendationPlan;
  askedThisSessionIds: string[];
  mastery: readonly MockExamMasterySnapshot[];
  previousMissItemIds: readonly string[];
  seed?: string;
}): CivicsItem | null {
  const selected = selectNextItem({
    plan: params.plan,
    mode: 'standard',
    askedThisSessionIds: params.askedThisSessionIds,
    seed: params.seed,
    examState: engineExamState(
      params.plan,
      params.mastery,
      params.previousMissItemIds,
    ),
  });
  if (!selected) return null;
  return getItem(selected.itemId, params.plan.examFormat.testVersion);
}
