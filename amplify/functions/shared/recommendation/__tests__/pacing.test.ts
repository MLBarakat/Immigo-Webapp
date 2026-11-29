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
});
