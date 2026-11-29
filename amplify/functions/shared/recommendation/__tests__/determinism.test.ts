// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { computePlan } from '../index';
import { answer, snapshot } from './fixtures';

describe('recommendation determinism', () => {
  it('returns identical JSON for 100 seeded snapshots', () => {
    let seed = 987654321;
    const next = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    for (let index = 0; index < 100; index += 1) {
      const count = Math.floor(next() * 80);
      const answers = Array.from({ length: count }, (_, answerIndex) =>
        answer(`q-${String(1 + (answerIndex % 128)).padStart(3, '0')}`, `2026-11-${String(1 + (answerIndex % 27)).padStart(2, '0')}T12:00:00.000Z`, {
          verdict: next() < 0.65 ? 'correct' : next() < 0.5 ? 'partial' : 'incorrect',
          sessionId: `session-${answerIndex % 7}`,
        }));
      const input = snapshot({
        learningMotivation: next() < 0.5 ? 'pass_interview' : 'learn_civics',
        interviewTimeframe: next() < 0.5 ? 'one_to_three_months' : 'within_1_month',
        selfRatedCivics: next() < 0.5 ? 'some' : 'most',
        spokenEnglishLevel: next() < 0.5 ? 'conversational' : 'slow_simple',
        n400FilingWindow: 'on_or_after_2025_10_20',
        ageResidencyException: 'none',
      }, {}, answers);
      expect(JSON.stringify(computePlan(input)), `snapshot ${index}`)
        .toBe(JSON.stringify(computePlan(input)));
    }
  });
});
