// @vitest-environment node
import { describe, expect, it } from 'vitest';
import bank2008 from '../../../amplify/functions/transcript/civics-bank.2008-100.json';
import bank2020 from '../../../amplify/functions/transcript/civics-bank.2020-128.json';
import { computeSessionEvaluation } from '../sessionEvaluationService';

describe('computeSessionEvaluation', () => {
  it('shows missing evidence as not measured and retains the selected bank size', () => {
    const evaluation = computeSessionEvaluation([], [], '2020');

    expect(evaluation.accuracyPct).toBeNull();
    expect(evaluation.completenessPct).toBeNull();
    expect(evaluation.uniqueItems).toBe(0);
    expect(evaluation.bankTotal).toBe(bank2020.items.length);
    expect(evaluation.segments).toEqual({ correct: 0, partial: 0, incorrect: 0, ungraded: 128 });
    expect(evaluation.english.reading.accuracyPct).toBeNull();
    expect(evaluation.english.writing.accuracyPct).toBeNull();
  });

  it('computes accuracy and completeness from committed verdicts without treating partial as correct', () => {
    const evaluation = computeSessionEvaluation([
      { item_id: 'q-001', test_version: '2020', verdict: 'correct', created_at: '2026-12-04T10:00:00Z' },
      { item_id: 'q-002', test_version: '2020', verdict: 'partial', created_at: '2026-12-04T10:01:00Z' },
      { item_id: 'q-003', test_version: '2020', verdict: 'incorrect', created_at: '2026-12-04T10:02:00Z' },
    ], [], '2020');

    expect(evaluation.accuracyPct).toBe(33);
    expect(evaluation.completenessPct).toBe(50);
  });

  it('uses latest verdict per item for unique bank coverage while retaining attempts', () => {
    const evaluation = computeSessionEvaluation([
      { item_id: 'q-001', test_version: '2020', verdict: 'correct', created_at: '2026-12-04T10:02:00Z' },
      { item_id: 'q-001', test_version: '2020', verdict: 'incorrect', created_at: '2026-12-04T10:01:00Z' },
      { item_id: 'q-002', test_version: '2020', verdict: 'partial', created_at: '2026-12-04T10:00:00Z' },
    ], [], '2020');

    expect(evaluation.attempts).toBe(3);
    expect(evaluation.uniqueItems).toBe(2);
    expect(evaluation.byItem).toEqual([
      { itemId: 'q-001', verdict: 'correct' },
      { itemId: 'q-002', verdict: 'partial' },
    ]);
    expect(evaluation.segments).toEqual({ correct: 1, partial: 1, incorrect: 0, ungraded: 126 });
  });

  it('caps unique items at the bank size and flags excess evidence', () => {
    const rows = Array.from({ length: 130 }, (_, index) => ({
      item_id: `q-${index}`,
      test_version: '2020',
      verdict: 'correct' as const,
      created_at: new Date(2026, 11, 4, 0, index).toISOString(),
    }));

    const evaluation = computeSessionEvaluation(rows, [], '2020');

    expect(evaluation.uniqueItems).toBe(128);
    expect(evaluation.segments.correct + evaluation.segments.partial + evaluation.segments.incorrect).toBe(128);
    expect(evaluation.segments.ungraded).toBe(0);
    expect(evaluation.capped).toBe(true);
  });

  it('uses the 2008 bank size and separates English uncertainty from wrong answers', () => {
    const evaluation = computeSessionEvaluation([], [
      { section: 'reading', verdict: 'correct' },
      { section: 'reading', verdict: 'uncertain' },
      { section: 'reading', verdict: 'incorrect' },
      { section: 'writing', verdict: 'uncertain' },
    ], '2008');

    expect(evaluation.bankTotal).toBe(bank2008.items.length);
    expect(evaluation.english.reading).toEqual({ correct: 1, incorrect: 1, uncertain: 1, attempts: 3, accuracyPct: 50 });
    expect(evaluation.english.writing).toEqual({ correct: 0, incorrect: 0, uncertain: 1, attempts: 1, accuracyPct: null });
  });

  it('ignores civics evidence from the inactive test version', () => {
    const evaluation = computeSessionEvaluation([
      { item_id: '2008-001', test_version: '2008', verdict: 'correct', created_at: '2026-12-04T10:00:00Z' },
    ], [], '2020');

    expect(evaluation.attempts).toBe(0);
    expect(evaluation.accuracyPct).toBeNull();
    expect(evaluation.bankTotal).toBe(bank2020.items.length);
  });
});
