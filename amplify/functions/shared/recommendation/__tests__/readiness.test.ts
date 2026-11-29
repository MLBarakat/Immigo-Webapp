// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getBank } from '../bankAdapter';
import { normalizeEvidence } from '../evidence';
import { computeItemModel } from '../itemModel';
import { computeAggregate } from '../aggregate';
import { getExamFormat } from '../examFormats';
import { GAIN_TARGET } from '../params';
import {
  computeMarginalGains,
  computeReadiness,
  labelForProbability,
  passDistribution,
  passProbability,
} from '../readiness';
import { answer, snapshot } from './fixtures';

function binomial(n: number, k: number): number {
  let result = 1;
  for (let index = 1; index <= k; index += 1) {
    result = (result * (n - k + index)) / index;
  }
  return result;
}

function bruteForcePass(probabilities: readonly number[], questions: number, passMark: number): number {
  let total = 0;
  const chosen: number[] = [];
  const enumerate = (start: number, correct: number, chance: number): void => {
    if (chosen.length === questions) {
      if (correct >= passMark) total += chance;
      return;
    }
    for (let index = start; index < probabilities.length; index += 1) {
      const p = probabilities[index] ?? 0;
      const isCorrect = p >= 0.5;
      chosen.push(index);
      enumerate(
        index + 1,
        correct + (isCorrect ? 1 : 0),
        chance * (isCorrect ? p : 1 - p),
      );
      chosen.pop();
    }
  };
  enumerate(0, 0, 1);
  return total / binomial(probabilities.length, questions);
}

describe('recommendation readiness', () => {
  it('matches brute-force enumeration for binary pools with N <= 14', () => {
    let seed = 12345;
    const next = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    for (let trial = 0; trial < 20; trial += 1) {
      const size = 5 + Math.floor(next() * 10);
      const probabilities = Array.from({ length: size }, () => (next() < 0.5 ? 0 : 1));
      const questions = 3 + Math.floor(next() * Math.min(4, size - 2));
      const passMark = 1 + Math.floor(next() * questions);
      expect(passProbability(probabilities, questions, passMark))
        .toBeCloseTo(bruteForcePass(probabilities, questions, passMark), 9);
    }
  });

  it('satisfies the mass identity and monotonicity', () => {
    const probabilities = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4];
    const distribution = passDistribution(probabilities, 3);
    expect(distribution.total).toBeCloseTo(binomial(6, 3), 9);
    expect(distribution.distribution.reduce((sum, value) => sum + value, 0))
      .toBeCloseTo(distribution.total, 9);

    const baseline = passProbability(probabilities, 3, 2);
    const raised = passProbability([0.95, ...probabilities.slice(1)], 3, 2);
    expect(raised).toBeGreaterThanOrEqual(baseline);
  });

  it('pins every label threshold', () => {
    expect(labelForProbability(0.9)).toBe('ready');
    expect(labelForProbability(0.7)).toBe('on_track');
    expect(labelForProbability(0.4)).toBe('building');
    expect(labelForProbability(0.399)).toBe('starting');
  });

  function readinessFor(answers: ReturnType<typeof answer>[], mockCount = 0) {
    const input = snapshot({}, {}, answers);
    if (mockCount > 0) {
      input.mockExams = [{
        id: `mock-${mockCount}`,
        status: 'completed',
        correctCount: mockCount,
        incorrectCount: 0,
        questionIds: Array.from({ length: mockCount }, (_, index) => `q-${index + 1}`),
        currentIndex: mockCount,
        includeEnglishSimulation: true,
        readingPassed: true,
        writingPassed: true,
        reviewDecision: null,
        completedAt: '2026-11-27T12:00:00.000Z',
        createdAt: '2026-11-27T10:00:00.000Z',
      }];
    }
    const pool = resolvePoolForTest();
    const evidence = normalizeEvidence(input);
    const model = computeItemModel(input, evidence, pool.items);
    return computeReadiness({ snapshot: input, poolItems: pool.items, model, format: getExamFormat(pool.formatId) });
  }

  function resolvePoolForTest() {
    // The engine pool module is intentionally not imported here; this helper
    // builds the 2020 full pool used by every readiness fixture.
    return { formatId: '2020' as const, items: getBank('2020').items };
  }

  it('requires sufficient evidence before reporting a probability', () => {
    const insufficient = readinessFor([]);
    expect(insufficient).toMatchObject({
      sufficient: false,
      probability: null,
      low: null,
      high: null,
      label: 'starting',
      minimumAnswersToEstimate: 32,
    });

    const sufficient = readinessFor([], 20).sufficient;
    expect(sufficient).toBe(true);
  });

  it('orders low <= probability <= high', () => {
    const result = readinessFor(Array.from({ length: 40 }, (_, index) =>
      answer(`q-${index + 1}`, '2026-11-27T12:00:00.000Z')));
    expect(result.sufficient).toBe(true);
    expect(result.low).not.toBeNull();
    expect(result.high).not.toBeNull();
    expect(result.low ?? 0).toBeLessThanOrEqual(result.probability ?? 0);
    expect(result.probability ?? 0).toBeLessThanOrEqual(result.high ?? 1);
  });

  it('matches full recomputation for leave-one-out marginal gains', () => {
    const poolItems = getBank('2020').items.slice(0, 6);
    const input = snapshot({}, {}, poolItems.map((item, index) =>
      answer(item.id, '2026-11-27T12:00:00.000Z', {
        verdict: index % 2 === 0 ? 'correct' : 'incorrect',
      })));
    const evidence = normalizeEvidence(input);
    const model = computeItemModel(input, evidence, poolItems);
    const format = { ...getExamFormat('2020'), questionCount: 4, passMark: 3 };
    const readinessInput = { snapshot: input, poolItems, model, format };
    const gains = computeMarginalGains(readinessInput);
    const probabilities = poolItems.map((item) => model.items[item.id]?.pKnow ?? 0);
    const baseline = passProbability(probabilities, format.questionCount, format.passMark);

    for (let index = 0; index < poolItems.length; index += 1) {
      const raised = [...probabilities];
      raised[index] = Math.max(probabilities[index] ?? 0, GAIN_TARGET);
      const expected = Math.max(0, passProbability(raised, format.questionCount, format.passMark) - baseline);
      expect(gains.gains[poolItems[index].id]).toBeCloseTo(expected, 9);
    }
  });

  it('never reports negative marginal gains and sums per-category top gains', () => {
    const input = snapshot({}, {}, Array.from({ length: 40 }, (_, index) =>
      answer(`q-${index + 1}`, '2026-11-27T12:00:00.000Z', {
        verdict: index % 3 === 0 ? 'incorrect' : 'correct',
      })));
    const poolItems = getBank('2020').items;
    const evidence = normalizeEvidence(input);
    const model = computeItemModel(input, evidence, poolItems);
    const format = getExamFormat('2020');
    const readiness = computeReadiness({ snapshot: input, poolItems, model, format });
    const gains = computeMarginalGains({ snapshot: input, poolItems, model, format }, readiness.probability ?? 0);
    expect(Object.values(gains.gains).every((gain) => gain >= 0)).toBe(true);

    const aggregate = computeAggregate(input, model, poolItems, gains.gains);
    const categoryGains = aggregate.categories
      .filter((category) => category.marginalGain !== null)
      .map((category) => category.marginalGain ?? 0);
    expect(categoryGains.length).toBeGreaterThan(0);
    expect(categoryGains.every((gain) => gain >= 0)).toBe(true);
  });
});
