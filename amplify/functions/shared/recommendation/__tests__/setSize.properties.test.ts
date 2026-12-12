import { describe, expect, it } from 'vitest';
import { SET_PARAMS } from '../params';
import { computeSetPlan, type SetPlanInput } from '../setSize';

/** Deterministic PRNG so a failure is reproducible from the seed. */
function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const STAGES = ['profile_only', 'foundation', 'building', 'rehearsing', 'ready'] as const;
const SPOKEN = ['just_starting', 'slow_simple', 'conversational', 'fluent', null] as const;
const CALIBRATION = ['aligned', 'self_higher', 'self_lower', 'unknown'] as const;

function randomInput(next: () => number): SetPlanInput {
  const pick = <T,>(values: readonly T[]): T => values[Math.floor(next() * values.length)];
  const answeredToday = Math.floor(next() * 30);
  const dailyTarget = 3 + Math.floor(next() * 28);
  const overlays = next() < 0.1 ? ['final_week' as const] : [];
  return {
    mode: next() < 0.5 ? 'practice' : 'study',
    weeklyTarget: 10 + Math.floor(next() * 200),
    weekBeforeToday: Math.floor(next() * 120),
    studyDaysLeft: 1 + Math.floor(next() * 5),
    dailyTarget,
    answeredToday,
    stage: pick(STAGES),
    activities: Math.floor(next() * 60),
    seen: Math.floor(next() * 200),
    spoken: pick(SPOKEN),
    medianSec: next() < 0.5 ? null : 20 + Math.floor(next() * 120),
    samples: Math.floor(next() * 60),
    pHat: 0.2 + next() * 0.75,
    aHat: next() < 0.2 ? null : next(),
    earlyExits: Math.floor(next() * 5),
    completedStreak: Math.floor(next() * 8),
    calibration: pick(CALIBRATION),
    daysSinceLast: next() < 0.2 ? Math.floor(next() * 10) : null,
    activeDays14: Math.floor(next() * 15),
    pool: Math.floor(next() * 200),
    special: next() < 0.1,
    activeMinutesToday: Math.floor(next() * 90),
    bonusDismissals: Math.floor(next() * 3),
    overlays,
  };
}

function simulateDay(input: SetPlanInput): { sizes: number[]; plans: ReturnType<typeof computeSetPlan>[] } {
  const sizes: number[] = [];
  const plans: ReturnType<typeof computeSetPlan>[] = [];
  const working: SetPlanInput = { ...input };
  for (let index = 0; index < 20; index += 1) {
    const plan = computeSetPlan(working);
    if (plan.kind !== 'core') break;
    sizes.push(plan.size);
    plans.push(plan);
    working.answeredToday += plan.size;
    working.activities += 1;
    working.daysSinceLast = 0;
    working.overlays = (working.overlays ?? []).filter((overlay) => overlay !== 'returning');
  }
  return { sizes, plans };
}

describe('set sizing properties (40,000 random learners)', () => {
  const next = rng(20261213);
  const cases = Array.from({ length: 40000 }, () => randomInput(next));

  it('is deterministic', () => {
    for (const input of cases.slice(0, 500)) {
      expect(computeSetPlan(input)).toEqual(computeSetPlan({ ...input }));
    }
  });

  it('keeps every core set inside 1..min(modeCap, pool) and at least the floor', () => {
    for (const input of cases) {
      const plan = computeSetPlan(input);
      if (plan.kind !== 'core') continue;
      expect(plan.size).toBeGreaterThanOrEqual(1);
      expect(plan.size).toBeLessThanOrEqual(Math.min(plan.modeCap ?? plan.size, input.pool));
      if (input.pool >= SET_PARAMS.FLOOR) {
        expect(plan.size).toBeGreaterThanOrEqual(SET_PARAMS.FLOOR);
      }
    }
  });

  it('keeps a simulated day within the budget and about 40 active minutes', () => {
    for (const input of cases.slice(0, 5000)) {
      const { sizes, plans } = simulateDay(input);
      if (plans.length === 0) continue;
      const budget = plans[0].budget ?? 0;
      // A day can only reach the budget while the pool can supply it.
      if (input.pool < budget + 4) continue;
      // The day's total counts answers already done before this sitting.
      const total = input.answeredToday + sizes.reduce((sum, size) => sum + size, 0);
      expect(total).toBeGreaterThanOrEqual(Math.max(1, budget - 2));
      expect(total).toBeLessThanOrEqual(budget + 4);
      const seconds = plans.reduce((sum, plan) => sum + plan.size * (plan.sec ?? 60), 0);
      expect(seconds).toBeLessThanOrEqual(60 * 60);
    }
  });

  it('never offers a bonus once it was dismissed twice', () => {
    for (const input of cases) {
      if ((input.bonusDismissals ?? 0) < SET_PARAMS.BONUS_DISMISS_LIMIT) continue;
      const plan = computeSetPlan({ ...input, answeredToday: input.dailyTarget * 3 });
      expect(plan.kind).not.toBe('bonus');
    }
  });

  it('never emits readiness, probability, projection or urgency text', () => {
    const forbidden = /readiness|probab|urgency|projected/i;
    for (const input of cases.slice(0, 2000)) {
      expect(JSON.stringify(computeSetPlan(input))).not.toMatch(forbidden);
    }
  });
});
