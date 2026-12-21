// F-17 PLAN-REC-01 PR-06: category and overall aggregates from the item model.

import { computeActivitySignals } from './activity';
import { getBank, normalizeCategoryId } from './bankAdapter';
import { getExamFormat } from './examFormats';
import { CATEGORY_NEW_COVERAGE, CATEGORY_STRONG_KNOW, CATEGORY_WEAK_KNOW, FOCUS_MAX_CATEGORIES } from './params';
import { resolvePool } from './pool';
import type {
  AggregateResult,
  BankItem,
  CategoryAggregate,
  ItemModelResult,
  ItemStatus,
  LearnerSnapshot,
} from './types';

function emptyCounts(): Record<ItemStatus, number> {
  const result: Record<ItemStatus, number> = {
    unseen: 0,
    lapsed: 0,
    mastered: 0,
    solid: 0,
    shaky: 0,
    learning: 0,
  };
  return result;
}

export function computeAggregate(
  snapshot: LearnerSnapshot,
  model: ItemModelResult,
  poolItems: readonly BankItem[],
  marginalGains: Readonly<Record<string, number>> = {},
): AggregateResult {
  const activity = computeActivitySignals(snapshot);
  const pool = resolvePool(snapshot, 'standard');
  const bank = getBank(pool.version);
  const format = getExamFormat(pool.formatId);
  const completedMocks = snapshot.mockExams
    .filter((exam) => exam.status === 'completed' && exam.completedAt !== null)
    .sort((left, right) =>
      (right.completedAt ?? '').localeCompare(left.completedAt ?? ''))
    .slice(0, 2);

  const itemsByCategory = new Map<string, BankItem[]>();
  for (const item of poolItems) {
    const categoryId = normalizeCategoryId(item.studyCategoryId, bank.version);
    if (categoryId === null) continue;
    const group = itemsByCategory.get(categoryId);
    if (group) group.push(item);
    else itemsByCategory.set(categoryId, [item]);
  }

  // Several legacy bank categories normalize to the same study category (the
  // 2008 bank maps three onto "system-of-government"). Count each normalized
  // category once, or its pool is multiplied and the bank total overshoots.
  const seenCategoryIds = new Set<string>();
  const uniqueCategories = bank.categories.filter((category) => {
    const id = normalizeCategoryId(category.id, bank.version) ?? category.id;
    if (seenCategoryIds.has(id)) return false;
    seenCategoryIds.add(id);
    return true;
  });
  const categories: CategoryAggregate[] = uniqueCategories.map((category) => {
    const categoryId = normalizeCategoryId(category.id, bank.version) ?? category.id;
    const categoryItems = itemsByCategory.get(categoryId) ?? [];
    const states = categoryItems
      .map((item) => model.items[item.id])
      .filter((state) => state !== undefined);
    const seen = states.filter((state) => state.attempts > 0).length;
    const meanKnow = states.length > 0
      ? states.reduce((sum, state) => sum + state.pKnow, 0) / states.length
      : 0;
    const coverage = categoryItems.length > 0 ? seen / categoryItems.length : 0;
    const statusCounts = emptyCounts();
    for (const state of states) statusCounts[state.status] += 1;

    const status = coverage < CATEGORY_NEW_COVERAGE
      ? 'new'
      : meanKnow < CATEGORY_WEAK_KNOW
        ? 'weak'
        : meanKnow >= CATEGORY_STRONG_KNOW ? 'strong' : 'developing';
    const categoryGain = categoryItems
      .map((item) => marginalGains[item.id] ?? 0)
      .sort((left, right) => right - left)
      .slice(0, FOCUS_MAX_CATEGORIES)
      .reduce((sum, gain) => sum + gain, 0);

    return {
      categoryId,
      title: category.title,
      poolSize: categoryItems.length,
      seen,
      coverage,
      meanKnow,
      dueCount: states.filter((state) => state.overdueRatio > 0).length,
      statusCounts,
      marginalGain: categoryGain,
      status,
    };
  });

  const byStatus = emptyCounts();
  for (const item of poolItems) {
    const state = model.items[item.id];
    if (state) byStatus[state.status] += 1;
  }

  return {
    overall: {
      coverage: poolItems.length > 0 ? model.distinctItemsSeen / poolItems.length : 0,
      byStatus,
      distinctItemsSeen: model.distinctItemsSeen,
      lastActivityAt: activity.lastActivityAt,
      activeDaysLast14: activity.activeDaysLast14,
      answersSinceLastMock: activity.answersSinceLastMock,
      daysSinceLastMock: activity.daysSinceLastMock,
      lastMockResults: completedMocks.map((exam) => ({
        examId: exam.id,
        thresholdReached: (exam.correctCount ?? 0) >= format.passMark,
      })),
    },
    categories,
    activity,
  };
}
