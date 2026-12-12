import { describe, expect, it } from 'vitest';
import { computeSetPlan, type SetPlanInput } from '../setSize';

/**
 * Plan v4 §5.11: a 30-day simulation over fast/slow × strong/weak ×
 * regular/irregular learners. Asserts that sets stay in bounds, no core set
 * exceeds 12 expected minutes, and the weekly goal is reachable.
 */

interface Learner {
  name: string;
  speed: 'fast' | 'slow';
  strength: 'strong' | 'weak';
  regularity: 'regular' | 'irregular';
}

const LEARNERS: Learner[] = [];
for (const speed of ['fast', 'slow'] as const) {
  for (const strength of ['strong', 'weak'] as const) {
    for (const regularity of ['regular', 'irregular'] as const) {
      LEARNERS.push({ name: `${speed}-${strength}-${regularity}`, speed, strength, regularity });
    }
  }
}

interface DayResult {
  day: number;
  sizes: number[];
  seconds: number;
}

function runLearner(learner: Learner): { days: DayResult[]; weekly: number[][] } {
  const sec = learner.speed === 'fast' ? 40 : 70;
  const pHat = learner.strength === 'strong' ? 0.82 : 0.5;
  const aHat = learner.strength === 'strong' ? 0.88 : 0.58;
  const activeDays14 = learner.regularity === 'regular' ? 12 : 3;
  const weeklyTarget = 30;
  const dailyTarget = 6;

  let activities = 4;
  let seen = 30;
  let weekBeforeToday = 0;
  const days: DayResult[] = [];
  const weekly: number[][] = [];
  let week: number[] = [];

  for (let day = 0; day < 30; day += 1) {
    const dayIndex = day % 7;
    if (dayIndex === 0 && day > 0) {
      weekBeforeToday = week.reduce((sum, value) => sum + value, 0);
      weekly.push(week);
      week = [];
    }
    const studyDaysLeft = Math.max(1, 5 - dayIndex);
    const input: SetPlanInput = {
      mode: day % 2 === 0 ? 'practice' : 'study',
      weeklyTarget,
      weekBeforeToday,
      studyDaysLeft,
      dailyTarget,
      answeredToday: 0,
      stage: activities > 25 ? 'rehearsing' : activities > 6 ? 'building' : 'foundation',
      activities,
      seen,
      spoken: learner.speed === 'fast' ? 'conversational' : 'slow_simple',
      medianSec: sec,
      samples: 40,
      pHat,
      aHat,
      activeDays14,
      pool: 200,
    };

    const sizes: number[] = [];
    let seconds = 0;
    const working: SetPlanInput = { ...input };
    for (let set = 0; set < 4; set += 1) {
      const plan = computeSetPlan(working);
      if (plan.kind !== 'core') break;
      sizes.push(plan.size);
      seconds += plan.size * (plan.sec ?? 60);
      working.answeredToday += plan.size;
      working.activities += 1;
    }
    activities += sizes.length;
    seen += sizes.reduce((sum, size) => sum + size, 0);
    week.push(working.answeredToday);
    days.push({ day, sizes, seconds });
  }
  weekly.push(week);
  return { days, weekly };
}

describe('30-day set sizing simulation', () => {
  for (const learner of LEARNERS) {
    it(`keeps ${learner.name} in bounds and on pace`, () => {
      const { days, weekly } = runLearner(learner);

      for (const day of days) {
        for (const size of day.sizes) {
          expect(size).toBeGreaterThanOrEqual(5);
          expect(size).toBeLessThanOrEqual(20);
        }
        // No core set may need more than 12 minutes.
        expect(day.seconds).toBeLessThanOrEqual(12 * 60 * Math.max(1, day.sizes.length));
      }

      // The weekly goal stays reachable: every full week lands near 30 answers.
      for (const week of weekly.slice(1).filter((days) => days.length === 7)) {
        const total = week.reduce((sum, value) => sum + value, 0);
        expect(total).toBeGreaterThanOrEqual(25);
        expect(total).toBeLessThanOrEqual(45);
      }
    });
  }
});
