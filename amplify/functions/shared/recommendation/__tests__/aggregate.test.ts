// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getBank, normalizeCategoryId } from '../bankAdapter';
import { computeActivitySignals } from '../activity';
import { computeAggregate } from '../aggregate';
import { normalizeEvidence } from '../evidence';
import { computeItemModel } from '../itemModel';
import { resolvePool } from '../pool';
import { answer, snapshot } from './fixtures';

describe('recommendation aggregates and activity signals', () => {
  it('aggregates category and overall coverage from the production bank table', () => {
    const category = getBank('2020').categories[0];
    const categoryIds = getBank('2020').items
      .filter((item) => item.studyCategoryId === normalizeCategoryId(category.title, '2020'))
      .map((item) => item.id);
    const firstTwo = categoryIds.slice(0, 2);
    const input = snapshot({}, {}, firstTwo.map((itemId) =>
      answer(itemId, '2026-11-27T10:00:00.000Z')));
    const evidence = normalizeEvidence(input);
    const pool = resolvePool(input, 'standard');
    const model = computeItemModel(input, evidence, pool.items);
    const aggregate = computeAggregate(input, model, pool.items);

    expect(aggregate.overall.distinctItemsSeen).toBe(2);
    expect(aggregate.overall.coverage).toBe(2 / 128);
    expect(Object.values(aggregate.overall.byStatus).reduce((sum, count) => sum + count, 0)).toBe(128);

    const row = aggregate.categories.find((entry) => entry.categoryId === normalizeCategoryId(category.title, '2020'));
    expect(row).toBeDefined();
    expect(row?.poolSize).toBe(categoryIds.length);
    expect(row?.seen).toBe(2);
    expect(row?.coverage).toBe(2 / categoryIds.length);
    expect(row?.meanKnow).toBeCloseTo(
      categoryIds.reduce((sum, itemId) => sum + (model.items[itemId]?.pKnow ?? 0), 0) / categoryIds.length,
      10,
    );
    expect(Object.values(row?.statusCounts ?? {}).reduce((sum, count) => sum + count, 0)).toBe(categoryIds.length);
  });

  it('computes local-day activity, mock recency and last chosen mode', () => {
    const input = snapshot(
      { preferredMode: 'standard' },
      {},
      [
        answer('q-001', '2026-11-10T12:00:00.000Z', { sessionId: 'old' }),
        answer('q-002', '2026-11-20T12:00:00.000Z', { sessionId: 'before-mock' }),
        answer('q-003', '2026-11-25T23:59:00.000Z', { sessionId: 'mock' }),
        answer('q-004', '2026-11-27T12:00:00.000Z', { sessionId: 'after-mock' }),
      ],
    );
    input.now = '2026-11-28T12:00:00.000Z';
    input.mockExams = [{
      id: 'exam-1',
      status: 'completed',
      correctCount: 7,
      incorrectCount: 3,
      questionIds: [],
      currentIndex: 10,
      includeEnglishSimulation: true,
      readingPassed: true,
      writingPassed: true,
      reviewDecision: null,
      completedAt: '2026-11-25T12:00:00.000Z',
      createdAt: '2026-11-25T10:00:00.000Z',
    }];
    input.sessions = [{
      id: 'session-9',
      localDate: '2026-11-26',
      currentMode: 'practice',
      startedAt: '2026-11-26T09:00:00.000Z',
      endedAt: '2026-11-26T09:30:00.000Z',
    }];
    input.previousSnapshot = {
      stage: 'building',
      createdAt: '2026-11-25T00:00:00.000Z',
      primaryMode: 'standard',
      readiness: 0.55,
    };

    const signals = computeActivitySignals(input);
    expect(signals.lastActivityAt).toBe('2026-11-27T12:00:00.000Z');
    expect(signals.daysSinceLastActivity).toBe(1);
    expect(signals.activeDaysLast14).toBe(3);
    expect(signals.trailingPace).toBe(1);
    expect(signals.answersSinceLastMock).toBe(2);
    expect(signals.daysSinceLastMock).toBe(3);
    expect(signals.activeDaysSinceLastMock).toBe(2);
    expect(signals.lastModeChosen).toEqual({
      mode: 'practice',
      startedAt: '2026-11-26T09:00:00.000Z',
      differedFromPreviousRecommendation: true,
    });
  });

  it('keeps the latest two completed mock outcomes for readiness context', () => {
    const input = snapshot();
    input.mockExams = [
      {
        id: 'exam-old',
        status: 'completed',
        correctCount: 6,
        incorrectCount: 4,
        questionIds: [],
        currentIndex: 10,
        includeEnglishSimulation: true,
        readingPassed: null,
        writingPassed: null,
        reviewDecision: null,
        completedAt: '2026-11-01T12:00:00.000Z',
        createdAt: '2026-11-01T10:00:00.000Z',
      },
      {
        id: 'exam-new',
        status: 'completed',
        correctCount: 12,
        incorrectCount: 8,
        questionIds: [],
        currentIndex: 20,
        includeEnglishSimulation: true,
        readingPassed: null,
        writingPassed: null,
        reviewDecision: null,
        completedAt: '2026-11-20T12:00:00.000Z',
        createdAt: '2026-11-20T10:00:00.000Z',
      },
    ];
    const evidence = normalizeEvidence(input);
    const pool = resolvePool(input, 'standard');
    const aggregate = computeAggregate(input, computeItemModel(input, evidence, pool.items), pool.items);
    expect(aggregate.overall.lastMockResults).toEqual([
      { examId: 'exam-new', thresholdReached: true },
      { examId: 'exam-old', thresholdReached: false },
    ]);
  });

  it.each(['2008', '2020'] as const)(
    'category pools add up to the %s bank total (no category counted twice)',
    (version) => {
      const input = snapshot({}, { questionBankTestVersion: version });
      const evidence = normalizeEvidence(input);
      const pool = resolvePool(input, 'standard');
      const model = computeItemModel(input, evidence, pool.items);
      const aggregate = computeAggregate(input, model, pool.items);

      const ids = aggregate.categories.map((entry) => entry.categoryId);
      expect(new Set(ids).size).toBe(ids.length);
      const total = aggregate.categories.reduce((sum, entry) => sum + entry.poolSize, 0);
      expect(total).toBe(pool.items.length);
      expect(total).toBe(version === '2008' ? 100 : 128);
    },
  );
});
