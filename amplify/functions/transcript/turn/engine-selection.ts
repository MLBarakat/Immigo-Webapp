// F-17 PLAN-REC-01 PR-H: engine-backed item selection for the transcript
// Lambda. These helpers stay inert while RECOMMENDATION_ENGINE_MODE is off or
// shadow; only `on` makes them user-visible. The handler keeps its response
// contract and uses these helpers to replace the legacy selectors.

import { computePlan, selectNextItem } from '../../shared/recommendation';
import { getExamFormat } from '../../shared/recommendation/examFormats';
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
import type { CivicsItem, TestVersion } from './types';

/** Raw attempt facts; the engine alone classifies them as mastered or not. */
export interface ExamAttemptSnapshot {
  itemId: string;
  attempts: number;
  correctCount: number;
  lastSeenAt: number;
}

export interface PreviousExamSummary {
  correct: number;
  incorrect: number;
  total: number;
  passed: boolean;
  endedEarly: boolean;
  questionIds: string[];
}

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
  attempts: readonly ExamAttemptSnapshot[],
  previousMissItemIds: readonly string[],
): ExamSelectionState {
  const mastery: ExamMasterySnapshot[] = attempts.map((snapshot) => ({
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
  return countModeProgress(testVersion, focus, (itemId) =>
    plan.items[itemId]?.status ?? 'unseen');
}

/**
 * Non-recommending onboarding counts for `off`/`shadow`. Attempted items are
 * reported only as practiced; no legacy accuracy threshold classifies mastery.
 */
export function neutralModeProgressStats(
  testVersion: TestVersion,
  focus: EngineFocus,
  attemptedItemIds: readonly string[] = [],
): ModeOnboardingStats {
  const attempted = new Set(attemptedItemIds);
  return countModeProgress(testVersion, focus, (itemId) =>
    attempted.has(itemId) ? 'practiced' : 'unseen');
}

function countModeProgress(
  testVersion: TestVersion,
  focus: EngineFocus,
  statusFor: (itemId: string) => string,
): ModeOnboardingStats {
  const items = allItems(testVersion);
  const focusPool = focus.all ? items : filterItemsByFocus(items, focus.categoryIds);

  const count = (pool: readonly CivicsItem[]) => {
    let mastered = 0;
    let practicedNotMastered = 0;
    let notPracticed = 0;
    for (const item of pool) {
      const status = statusFor(item.id);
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
  mastery: readonly ExamAttemptSnapshot[];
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

/**
 * Non-recommending bank-order fallback used when the engine is unavailable.
 * It carries no mastery or focus policy; the engine remains the only source of
 * personalized selection.
 */
export function fallbackModeSelection(params: {
  version: TestVersion;
  focus: EngineFocus;
  askedThisSessionIds: readonly string[];
  currentItemId?: string | null;
}): { item: CivicsItem; cycleRestarted: boolean } {
  const ordered = params.focus.all
    ? allItems(params.version)
    : filterItemsByFocus(allItems(params.version), params.focus.categoryIds);
  const pool = ordered.length > 0 ? ordered : allItems(params.version);
  const poolIds = new Set(pool.map((item) => item.id));

  // Reconstruct the strict lifetime pass from ordered evidence. A completed
  // pass is announced once, on the pick that starts the next pass; it must not
  // reappear while that next pass is in progress.
  const remaining = new Set<string>();
  let completedPass = false;
  for (const itemId of params.askedThisSessionIds) {
    if (!poolIds.has(itemId)) continue;
    if (remaining.size === 0 && completedPass) completedPass = false;
    remaining.add(itemId);
    if (remaining.size === poolIds.size) {
      remaining.clear();
      completedPass = true;
    }
  }

  const asked = new Set(params.askedThisSessionIds);
  const unasked = pool.filter((item) => !asked.has(item.id));
  const candidates = unasked.length > 0 ? unasked : pool;
  const currentIndex = candidates.findIndex((item) => item.id === params.currentItemId);
  const start = currentIndex >= 0 ? currentIndex + 1 : 0;
  const item = candidates[start % candidates.length];
  return { item, cycleRestarted: completedPass && remaining.size === 0 };
}

export function fallbackExamSelection(params: {
  version: TestVersion;
  askedItemIds: readonly string[];
}): CivicsItem | null {
  const asked = new Set(params.askedItemIds);
  return allItems(params.version).find((item) => !asked.has(item.id)) ?? null;
}

/** Score facts from the most recent completed interview with a real report. */
export function summarizePreviousExam(
  version: TestVersion,
  row: {
    correct_count: number;
    incorrect_count: number;
    question_ids?: string[] | null;
  } | null | undefined,
): PreviousExamSummary | null {
  if (!row) return null;
  const format = getExamFormat(version);
  const correct = Math.max(0, row.correct_count);
  const incorrect = Math.max(0, row.incorrect_count);
  const total = correct + incorrect;
  return {
    correct,
    incorrect,
    total,
    passed: correct >= format.passMark,
    endedEarly: total < format.questionCount,
    questionIds: row.question_ids ?? [],
  };
}
