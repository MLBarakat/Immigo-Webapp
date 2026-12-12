import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION } from '../params';
import { computeSetPlan, type SetPlanInput } from '../setSize';

/**
 * Plan v4 §5.10: the golden fixture embedded in the asset. The TypeScript must
 * reproduce every row exactly. Values were dumped from
 * docs/plans/assets/ui-redesign/set-sizing-reference.py.
 */
const G: Record<string, SetPlanInput> = {
  new_fluent: {
    mode: 'practice', weeklyTarget: 25, weekBeforeToday: 0, studyDaysLeft: 5, dailyTarget: 5,
    answeredToday: 0, stage: 'foundation', activities: 0, seen: 0, spoken: 'fluent',
    medianSec: null, samples: 0, pHat: 0.35, aHat: null, pool: 100,
  },
  slow_1month_study: {
    mode: 'study', weeklyTarget: 70, weekBeforeToday: 0, studyDaysLeft: 5, dailyTarget: 14,
    answeredToday: 0, stage: 'foundation', activities: 6, seen: 30, spoken: 'just_starting',
    medianSec: null, samples: 0, pHat: 0.6, aHat: 0.8, pool: 70, activeDays14: 8,
  },
  struggling: {
    mode: 'practice', weeklyTarget: 50, weekBeforeToday: 20, studyDaysLeft: 3, dailyTarget: 10,
    answeredToday: 0, stage: 'building', activities: 20, seen: 60, spoken: 'conversational',
    medianSec: 48, samples: 80, pHat: 0.6, aHat: 0.64, pool: 40, activeDays14: 9,
  },
  final_week: {
    mode: 'practice', weeklyTarget: 150, weekBeforeToday: 60, studyDaysLeft: 3, dailyTarget: 30,
    answeredToday: 0, stage: 'rehearsing', overlays: ['final_week'], activities: 40, seen: 100,
    spoken: 'fluent', medianSec: 40, samples: 300, pHat: 0.88, aHat: 0.92, completedStreak: 6,
    pool: 100, activeDays14: 12,
  },
  returning: {
    mode: 'practice', weeklyTarget: 25, weekBeforeToday: 0, studyDaysLeft: 4, dailyTarget: 5,
    answeredToday: 0, stage: 'building', activities: 15, seen: 50, spoken: 'conversational',
    medianSec: 45, samples: 60, pHat: 0.7, aHat: 0.8, daysSinceLast: 6, pool: 30, activeDays14: 5,
  },
  special_list: {
    mode: 'practice', weeklyTarget: 20, weekBeforeToday: 0, studyDaysLeft: 5, dailyTarget: 5,
    answeredToday: 0, stage: 'building', activities: 8, seen: 20, spoken: 'slow_simple',
    special: true, medianSec: null, samples: 0, pHat: 0.75, aHat: 0.8, pool: 20, activeDays14: 6,
  },
  budget_met: {
    mode: 'practice', weeklyTarget: 25, weekBeforeToday: 10, studyDaysLeft: 3, dailyTarget: 5,
    answeredToday: 6, stage: 'building', activities: 10, seen: 40, spoken: 'fluent',
    medianSec: null, samples: 0, pHat: 0.8, aHat: null, pool: 40,
  },
  soft_guidance: {
    mode: 'practice', weeklyTarget: 25, weekBeforeToday: 20, studyDaysLeft: 3, dailyTarget: 5,
    answeredToday: 14, stage: 'building', activities: 12, seen: 40, spoken: 'fluent',
    medianSec: null, samples: 0, pHat: 0.8, aHat: null, pool: 40,
  },
};

function simulateDay(input: SetPlanInput): number[] {
  const sizes: number[] = [];
  const working: SetPlanInput = { ...input };
  for (let index = 0; index < 20; index += 1) {
    const plan = computeSetPlan(working);
    if (plan.kind !== 'core') break;
    sizes.push(plan.size);
    working.answeredToday += plan.size;
    working.activities += 1;
    working.daysSinceLast = 0;
    working.overlays = (working.overlays ?? []).filter((overlay) => overlay !== 'returning');
  }
  return sizes;
}

const EXPECTED = {
  new_fluent: { size: 5, kind: 'core', day: [5], reasons: ['new_learner', 'struggling', 'weekly_share'] },
  slow_1month_study: { size: 5, kind: 'core', day: [5, 5, 5], reasons: ['struggling', 'time_cap', 'weekly_share'] },
  struggling: { size: 8, kind: 'core', day: [8], reasons: ['struggling', 'weekly_share'] },
  final_week: { size: 16, kind: 'core', day: [16, 14], reasons: ['final_week', 'weekly_share'] },
  returning: { size: 6, kind: 'core', day: [6], reasons: ['warmup', 'weekly_share'] },
  special_list: { size: 5, kind: 'core', day: [5], reasons: ['weekly_share'] },
  budget_met: { size: 6, kind: 'bonus', day: [], reasons: ['bonus'], finishFirst: false },
  soft_guidance: { size: 6, kind: 'bonus', day: [], reasons: ['bonus'], finishFirst: true },
} as const;

describe('set sizing golden fixture (engine reco-2.0.0)', () => {
  it('pins the engine version', () => {
    expect(ENGINE_VERSION).toBe('reco-2.0.0');
  });

  for (const [name, input] of Object.entries(G)) {
    it(`reproduces ${name}`, () => {
      const plan = computeSetPlan(input);
      const expected = EXPECTED[name as keyof typeof EXPECTED];
      expect(plan.size).toBe(expected.size);
      expect(plan.kind).toBe(expected.kind);
      expect(plan.reasons).toEqual(expected.reasons);
      expect(simulateDay(input)).toEqual(expected.day);
      if ('finishFirst' in expected) {
        expect(plan.finishFirst).toBe(expected.finishFirst);
      }
    });
  }
});
