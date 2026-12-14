// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { computeAggregate } from '../aggregate';
import { getBank } from '../bankAdapter';
import { normalizeEvidence } from '../evidence';
import { computeItemModel } from '../itemModel';
import { TIMEFRAME_DAYS } from '../params';
import { computePacing, computeTargets, computeWorkload, urgencyFor } from '../pacing';
import { answer, snapshot } from './fixtures';
import type { ItemStatus } from '../types';

describe('recommendation pacing', () => {
  it('gives every timeframe its assumed day count and counts down', () => {
    for (const [timeframe, days] of Object.entries(TIMEFRAME_DAYS)) {
      const input = snapshot({ interviewTimeframe: timeframe as keyof typeof TIMEFRAME_DAYS });
      input.profile.learningProfileUpdatedAt = '2026-11-18T12:00:00.000Z';
      const pool = getBank('2020').items;
      const evidence = normalizeEvidence(input);
      const model = computeItemModel(input, evidence, pool);
      const result = computePacing(input, { aggregate: computeAggregate(input, model, pool), model });
      expect(result.assumedDaysLeft).toBe(days - 10);
    }
  });

  it('computes workload with the specified answer weights', () => {
    const byStatus: Record<ItemStatus, number> = {
      unseen: 10,
      learning: 2,
      shaky: 3,
      solid: 4,
      mastered: 5,
      lapsed: 1,
    };
    expect(computeWorkload(byStatus, 7)).toBe(3 * 10 + 2 * (2 + 3 + 1) + 7);
  });

  it('clamps daily and weekly targets and preserves the unknown default', () => {
    expect(computeTargets(1000, 1, 'one_to_three_months')).toEqual({
      dailyTarget: 40,
      proposedWeeklyTarget: 200,
    });
    expect(computeTargets(1, 30, 'one_to_three_months')).toEqual({
      dailyTarget: 5,
      proposedWeeklyTarget: 25,
    });
    expect(computeTargets(100, 10, null).proposedWeeklyTarget).toBe(20);
  });

  it('pins every urgency state', () => {
    expect(urgencyFor(null, 10)).toBe('unknown');
    expect(urgencyFor(0, 10)).toBe('unknown');
    expect(urgencyFor(5, 10)).toBe('final_week');
    expect(urgencyFor(60, 60)).toBe('behind');
    expect(urgencyFor(60, 10)).toBe('relaxed');
    expect(urgencyFor(60, 40)).toBe('on_pace');
  });

  it('uses the weekly target when set and the trailing pace otherwise', () => {
    const input = snapshot({ interviewTimeframe: 'within_1_month' }, { weeklyTarget: 70 }, [
      answer('q-001', '2026-11-27T12:00:00.000Z'),
    ]);
    const pool = getBank('2020').items;
    const model = computeItemModel(input, normalizeEvidence(input), pool);
    const aggregate = computeAggregate(input, model, pool);
    const result = computePacing(input, { aggregate, model });
    expect(result.userWeeklyTarget).toBe(70);
    expect(result.projectedReadyInDays).toBeGreaterThan(0);

    input.settings.weeklyTarget = null;
    const fromTrailing = computePacing(input, { aggregate, model });
    expect(fromTrailing.userWeeklyTarget).toBeNull();
    expect(fromTrailing.projectedReadyInDays).toBeGreaterThan(0);
  });

  it('explains the weekly goal with the plan\'s sample learner', () => {
    const byStatus = {
      unseen: 35,
      learning: 25,
      shaky: 15,
      solid: 5,
      mastered: 5,
      lapsed: 0,
    };
    const dueItems = Object.fromEntries(
      Array.from({ length: 12 }, (_, index) => [`due-${index}`, {
        itemId: `due-${index}`,
        status: 'learning' as const,
        pKnow: 0.5,
        sigma: 0.1,
        dueAt: '2026-11-01T00:00:00.000Z',
        overdueRatio: 1,
        halfLifeDays: 1,
        lastSuccessAt: '2026-11-01T00:00:00.000Z',
        attempts: 1,
        wasMastered: false,
        unassistedSuccesses: 0,
        distinctSuccessDates: 0,
      }]),
    );
    const aggregate = {
      overall: {
        coverage: 0.5,
        byStatus,
        distinctItemsSeen: 45,
        lastActivityAt: '2026-11-27T12:00:00.000Z',
        activeDaysLast14: 5,
        answersSinceLastMock: 20,
        daysSinceLastMock: 4,
        lastMockResults: [],
      },
      categories: [],
      activity: {
        lastActivityAt: '2026-11-27T12:00:00.000Z',
        daysSinceLastActivity: 1,
        activeDaysLast14: 5,
        trailingPace: 2,
        answersSinceLastMock: 20,
        daysSinceLastMock: 4,
        activeDaysSinceLastMock: 3,
        lastModeChosen: null,
      },
    };
    const model = {
      items: dueItems,
      calibration: { gap: null, label: 'unknown' as const },
      distinctItemsSeen: 45,
      prior: {
        selfMean: 0.5,
        observedMean: null,
        blendWeight: 0,
        mean: 0.5,
        alpha0: 1,
        beta0: 1,
        distinctItemsSeen: 45,
      },
    };
    const expected: Record<string, { studyDays: number | null; dailyTarget: number | null; weeklyTarget: number }> = {
      within_1_month: { studyDays: 15, dailyTarget: 14, weeklyTarget: 70 },
      one_to_three_months: { studyDays: 42, dailyTarget: 5, weeklyTarget: 25 },
      over_3_months: { studyDays: 85, dailyTarget: 5, weeklyTarget: 25 },
      awaiting_notice: { studyDays: 64, dailyTarget: 5, weeklyTarget: 25 },
    };
    for (const [timeframe, row] of Object.entries(expected)) {
      const input = snapshot({ interviewTimeframe: timeframe as keyof typeof TIMEFRAME_DAYS });
      input.profile.learningProfileUpdatedAt = input.now;
      const result = computePacing(input, { aggregate, model });
      expect(result.workload).toBe(197);
      expect(result.explain).toEqual({
        unseen: 35,
        weak: 40,
        due: 12,
        workload: 197,
        timeframe,
        studyDays: row.studyDays,
        dailyTarget: row.dailyTarget,
        weeklyTarget: row.weeklyTarget,
        usedDefault: false,
      });
    }

    const noWindow = snapshot();
    noWindow.profile.learningProfileUpdatedAt = noWindow.now;
    const fallback = computePacing(noWindow, { aggregate, model });
    expect(fallback.explain).toEqual({
      unseen: 35,
      weak: 40,
      due: 12,
      workload: 197,
      timeframe: null,
      studyDays: null,
      dailyTarget: null,
      weeklyTarget: 20,
      usedDefault: true,
    });
  });
});
