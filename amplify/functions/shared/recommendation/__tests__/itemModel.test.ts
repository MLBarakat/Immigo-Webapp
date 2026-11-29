// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { normalizeEvidence } from '../evidence';
import {
  classifyItemStatus,
  computeHalfLife,
  computeItemModel,
  computePosterior,
  computePriorBlend,
  recallProbability,
} from '../itemModel';
import { getBank } from '../bankAdapter';
import { answer, snapshot } from './fixtures';

describe('recommendation item model', () => {
  it('blends self-report with measured priors at lambda 0, 0.5 and 1', () => {
    const unseen = normalizeEvidence(snapshot({ selfRatedCivics: 'some' }));
    expect(computePriorBlend('some', unseen)).toMatchObject({
      blendWeight: 0,
      selfMean: 0.35,
      observedMean: null,
      mean: 0.35,
    });

    const fifteenSeen = normalizeEvidence(snapshot({}, {}, Array.from({ length: 15 }, (_, index) =>
      answer(`q-${index + 1}`, '2026-11-20T10:00:00.000Z'))));
    expect(computePriorBlend('almost_none', fifteenSeen)).toMatchObject({
      blendWeight: 0.5,
      observedMean: 1,
      mean: 0.55,
    });

    const thirtySeen = normalizeEvidence(snapshot({}, {}, Array.from({ length: 30 }, (_, index) =>
      answer(`q-${index + 1}`, '2026-11-20T10:00:00.000Z', {
        verdict: index < 15 ? 'correct' : 'incorrect',
      }))));
    expect(computePriorBlend('nearly_all', thirtySeen)).toMatchObject({
      blendWeight: 1,
      observedMean: 0.5,
      mean: 0.5,
    });
  });

  it('weights newer evidence more heavily in the posterior', () => {
    const evidence = normalizeEvidence(snapshot({}, {}, [
      answer('q-001', '2026-11-20T10:01:00.000Z', { verdict: 'incorrect', sessionId: 's2' }),
      answer('q-001', '2026-11-20T10:00:00.000Z', { sessionId: 's1' }),
    ]));
    const posterior = computePosterior(0.6, 0.4, evidence);
    expect(posterior.alpha).toBeCloseTo(1.45, 10);
    expect(posterior.beta).toBeCloseTo(1.4, 10);
    expect(posterior.mu).toBeCloseTo(1.45 / 2.85, 10);
  });

  it('applies spaced, massed and lapse half-life updates in order', () => {
    const evidence = normalizeEvidence(snapshot({}, {}, [
      answer('q-001', '2026-11-24T00:00:00.000Z', { verdict: 'incorrect', sessionId: 's4' }),
      answer('q-001', '2026-11-21T12:00:00.000Z', { sessionId: 's3' }),
      answer('q-001', '2026-11-21T00:00:00.000Z', { sessionId: 's2' }),
      answer('q-001', '2026-11-20T00:00:00.000Z', { sessionId: 's1' }),
    ]));
    const result = computeHalfLife(evidence);
    expect(result.halfLifeDays).toBeCloseTo(1.848, 10);
    expect(result.lastSuccessAt).toBe('2026-11-21T12:00:00.000Z');
    expect(result.unassistedSuccesses).toBe(3);
    expect(result.distinctSuccessDates).toBe(2);
  });

  it('decays recall to exactly 0.5 after one half-life', () => {
    expect(recallProbability(
      '2026-11-20T00:00:00.000Z',
      2,
      '2026-11-22T00:00:00.000Z',
    )).toBe(0.5);
  });

  it('pins every status boundary and requires mastery before lapsed', () => {
    expect(classifyItemStatus({
      evidenceCount: 0,
      pKnow: 0.9,
      unassistedSuccesses: 0,
      distinctSuccessDates: 0,
      wasMastered: false,
    })).toBe('unseen');
    expect(classifyItemStatus({
      evidenceCount: 2,
      pKnow: 0.599,
      unassistedSuccesses: 2,
      distinctSuccessDates: 2,
      wasMastered: true,
    })).toBe('lapsed');
    expect(classifyItemStatus({
      evidenceCount: 2,
      pKnow: 0.599,
      unassistedSuccesses: 2,
      distinctSuccessDates: 2,
      wasMastered: false,
    })).toBe('shaky');
    expect(classifyItemStatus({
      evidenceCount: 2,
      pKnow: 0.85,
      unassistedSuccesses: 2,
      distinctSuccessDates: 2,
      wasMastered: false,
    })).toBe('mastered');
    expect(classifyItemStatus({
      evidenceCount: 1,
      pKnow: 0.85,
      unassistedSuccesses: 1,
      distinctSuccessDates: 1,
      wasMastered: false,
    })).toBe('solid');
    expect(classifyItemStatus({
      evidenceCount: 1,
      pKnow: 0.7,
      unassistedSuccesses: 0,
      distinctSuccessDates: 1,
      wasMastered: false,
    })).toBe('solid');
    expect(classifyItemStatus({
      evidenceCount: 1,
      pKnow: 0.4,
      unassistedSuccesses: 0,
      distinctSuccessDates: 1,
      wasMastered: false,
    })).toBe('shaky');
    expect(classifyItemStatus({
      evidenceCount: 1,
      pKnow: 0.399,
      unassistedSuccesses: 0,
      distinctSuccessDates: 1,
      wasMastered: false,
    })).toBe('learning');
  });

  it('marks a once-mastered item lapsed only after it decays below the threshold', () => {
    const input = snapshot({ selfRatedCivics: 'nearly_all' }, {}, [
      answer('q-001', '2026-11-22T00:00:00.000Z', { sessionId: 's3' }),
      answer('q-001', '2026-11-21T00:00:00.000Z', { sessionId: 's2' }),
      answer('q-001', '2026-11-20T00:00:00.000Z', { sessionId: 's1' }),
    ]);
    input.now = '2026-12-20T00:00:00.000Z';
    const evidence = normalizeEvidence(input);
    const model = computeItemModel(input, evidence, getBank('2020').items);
    const state = model.items['q-001'];
    expect(state).toBeDefined();
    expect(state?.wasMastered).toBe(true);
    expect(state?.status).toBe('lapsed');
    expect(state?.pKnow).toBeLessThan(0.6);
  });

  it('reports calibration as unknown until 20 distinct items are seen', () => {
    const nineteen = normalizeEvidence(snapshot({ selfRatedCivics: 'nearly_all' }, {}, Array.from(
      { length: 19 },
      (_, index) => answer(`q-${index + 1}`, '2026-11-20T00:00:00.000Z', { verdict: 'incorrect' }),
    )));
    expect(computeItemModel(snapshot({ selfRatedCivics: 'nearly_all' }), nineteen, getBank('2020').items).calibration)
      .toEqual({ gap: null, label: 'unknown' });

    const twenty = normalizeEvidence(snapshot({ selfRatedCivics: 'nearly_all' }, {}, Array.from(
      { length: 20 },
      (_, index) => answer(`q-${index + 1}`, '2026-11-20T00:00:00.000Z', { verdict: 'incorrect' }),
    )));
    expect(computeItemModel(snapshot({ selfRatedCivics: 'nearly_all' }), twenty, getBank('2020').items).calibration)
      .toEqual({ gap: 0.8, label: 'self_higher' });
  });
});
