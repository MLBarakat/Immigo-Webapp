// F-17 PLAN-REC-01 PR-06: category and overall aggregates from the item model.

import { computeActivitySignals } from './activity';
import { getBank, normalizeCategoryId } from './bankAdapter';
import { getExamFormat } from './examFormats';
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

  const categories: CategoryAggregate[] = bank.categories.map((category) => {
    const categoryId = normalizeCategoryId(category.id, bank.version) ?? category.id;
    const categoryItems = poolItems.filter((item) => normalizeCategoryId(item.studyCategoryId, bank.version) === categoryId);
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

    const status = coverage < 0.2
      ? 'new'
      : meanKnow < 0.55 ? 'weak' : meanKnow >= 0.8 ? 'strong' : 'developing';

    return {
      categoryId,
      title: category.title,
      poolSize: categoryItems.length,
      seen,
      coverage,
      meanKnow,
      dueCount: states.filter((state) => state.overdueRatio > 0).length,
      statusCounts,
      marginalGain: null,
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
