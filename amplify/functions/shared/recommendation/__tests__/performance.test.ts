// @vitest-environment node
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { computePlan } from '../index';
import { answer, snapshot } from './fixtures';

describe('recommendation performance (perf)', () => {
  it('keeps computePlan p95 at or below 50 ms with 5,000 evidence rows', () => {
    const answers = Array.from({ length: 5000 }, (_, index) => {
      const itemNumber = (index % 128) + 1;
      return answer(`q-${String(itemNumber).padStart(3, '0')}`, `2026-11-${String(1 + (index % 27)).padStart(2, '0')}T12:00:00.000Z`, {
        verdict: index % 5 === 0 ? 'incorrect' : 'correct',
        sessionId: `session-${index % 40}`,
      });
    });
    const input = snapshot({
      learningMotivation: 'pass_interview',
      interviewTimeframe: 'one_to_three_months',
      selfRatedCivics: 'some',
      spokenEnglishLevel: 'conversational',
      n400FilingWindow: 'on_or_after_2025_10_20',
      ageResidencyException: 'none',
    }, {}, answers);

    for (let index = 0; index < 5; index += 1) computePlan(input);
    const durations: number[] = [];
    for (let index = 0; index < 50; index += 1) {
      const started = performance.now();
      computePlan(input);
      durations.push(performance.now() - started);
    }
    durations.sort((left, right) => left - right);
    const p95 = durations[Math.floor(durations.length * 0.95) - 1] ?? Number.POSITIVE_INFINITY;
    expect(p95).toBeLessThanOrEqual(50);
  }, 30000);
});
