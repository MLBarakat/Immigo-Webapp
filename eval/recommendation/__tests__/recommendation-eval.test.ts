// @vitest-environment node
// F-17 PLAN-REC-01 PR-08b: protects the simulation eval contract. The runner
// must exercise the real engine entry points and the still-live legacy policy.
import { describe, expect, it } from 'vitest';
import { runRecommendationEval } from '../runner';

describe('recommendation simulation eval (PR-08b)', () => {
  it('calls the engine and legacy policies and reports deterministic metrics', () => {
    const options = { learners: 4, days: 12, seed: 'recommendation-eval-test' };
    const first = runRecommendationEval(options);
    const second = runRecommendationEval(options);

    expect(first.engine.calls.computePlan).toBeGreaterThan(0);
    expect(first.engine.calls.selectNextItem).toBeGreaterThan(0);
    expect(first.baseline.calls.legacyModeRule).toBeGreaterThan(0);
    expect(first.baseline.calls.legacySelection).toBeGreaterThan(0);

    expect(first.engine.medianDaysToPass).toBeGreaterThan(0);
    expect(first.engine.unexplainedFlipsPer7Days).toBeLessThanOrEqual(1);
    expect(first.engine.cooldownReShows).toBe(0);
    expect(Number.isFinite(first.engine.readinessBrier)).toBe(true);
    expect(first).toEqual(second);
  }, 60000);
});
