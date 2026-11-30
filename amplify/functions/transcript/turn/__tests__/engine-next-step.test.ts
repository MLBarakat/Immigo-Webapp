// @vitest-environment node
// F-17 PLAN-REC-01 PR-14b: protects the deterministic server facts handed to
// the welcome/progress prompts. The model may phrase them, never replace them.
import { describe, expect, it } from 'vitest';
import { computePlan } from '../../../shared/recommendation';
import { createEmptyLearnerSnapshot } from '../../../shared/recommendation/io/snapshotBuilder';
import { buildEnginePlanFacts } from '../engine-next-step';

function emptyPlan() {
  return computePlan(createEmptyLearnerSnapshot('user-1', '2026-11-30T00:00:00.000Z'));
}

describe('buildEnginePlanFacts — server-owned next step', () => {
  it('renders the primary action and reason from the localized catalog', () => {
    const facts = buildEnginePlanFacts(emptyPlan(), 'en-US');

    expect(facts?.nextStep.title).toBe('Practice');
    expect(facts?.nextStep.reason).toBe('Finish your learning profile to get a sharper plan.');
    expect(facts?.nextStep.sentence).toBe(
      'Next step: Practice — Finish your learning profile to get a sharper plan.',
    );
    expect(facts?.nextStep.fallback).toBe(
      'A good next step for you is Practice — Finish your learning profile to get a sharper plan.',
    );
    expect(facts?.nextStep.validatorToken).toBe(facts?.nextStep.title);
    expect(facts?.focus).toEqual({ categoryIds: [], all: true });
  });

  it('filters numeric and readiness reasons before handing text to the model', () => {
    const plan = emptyPlan();
    const numericPlan = {
      ...plan,
      primary: {
        ...plan.primary,
        reasons: [{ code: 'COVERAGE_LOW' as const, params: { seen: 1, poolSize: 128 } }],
      },
    };

    expect(buildEnginePlanFacts(numericPlan, 'en-US')?.nextStep.reason)
      .toBe('This matches what you have practiced so far.');
  });

  it('keeps only the first three engine focus ids and honors all-focus', () => {
    const plan = emptyPlan();
    const focusedPlan = {
      ...plan,
      sessionPlan: {
        ...plan.sessionPlan,
        focus: {
          all: false,
          categoryIds: ['symbols', 'holidays', 'rights-and-responsibilities', 'geography'],
        },
      },
    };

    expect(buildEnginePlanFacts(focusedPlan, 'en-US')?.focus).toEqual({
      categoryIds: ['symbols', 'holidays', 'rights-and-responsibilities'],
      all: false,
    });
  });
});
