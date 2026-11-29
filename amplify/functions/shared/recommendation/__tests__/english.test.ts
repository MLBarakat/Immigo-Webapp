// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getExamFormat } from '../examFormats';
import { computeEnglish, shouldRecommendEnglishOff } from '../english';
import { answer, snapshot } from './fixtures';

describe('recommendation English', () => {
  const format = getExamFormat('2020');

  it('exempts the three profile exceptions', () => {
    for (const exception of ['exception_50_20', 'exception_55_15', 'special_65_20'] as const) {
      const result = computeEnglish(snapshot({ ageResidencyException: exception }), format);
      expect(result.required).toBe(false);
      expect(result.exemptReason).toBe(exception);
      expect(result).toMatchObject({ reading: 'exempt', writing: 'exempt', speaking: 'exempt' });
      expect(shouldRecommendEnglishOff(result)).toBe(true);
    }
  });

  it('does not recommend disabling English when it is required', () => {
    const result = computeEnglish(snapshot(), format);
    expect(result.required).toBe(true);
    expect(shouldRecommendEnglishOff(result)).toBe(false);
  });

  it('computes reading and writing statuses from the last six attempts', () => {
    const recent = (section: 'reading' | 'writing', verdicts: Array<'correct' | 'incorrect'>) =>
      verdicts.map((verdict, index) => ({
        section,
        verdict,
        createdAt: `2026-11-${String(20 + index).padStart(2, '0')}T12:00:00.000Z`,
      }));

    const ready = computeEnglish(snapshot(), format);
    expect(ready.reading).toBe('not_assessed');
    expect(ready.writing).toBe('not_assessed');

    const withAnswers = snapshot();
    withAnswers.englishAnswers = [
      ...recent('reading', ['correct', 'incorrect', 'correct', 'correct', 'correct', 'correct']),
      ...recent('writing', ['correct', 'incorrect', 'incorrect', 'incorrect', 'incorrect', 'incorrect']),
    ];
    const result = computeEnglish(withAnswers, format);
    expect(result.reading).toBe('ready');
    expect(result.writing).toBe('needs_work');

    const onTrack = snapshot();
    onTrack.englishAnswers = recent('reading', ['correct', 'correct', 'correct', 'incorrect', 'incorrect', 'incorrect']);
    expect(computeEnglish(onTrack, format).reading).toBe('on_track');
  });

  it('raises speaking only with at least 30 voice answers and low friction', () => {
    const base = snapshot({ spokenEnglishLevel: 'conversational' });
    base.gradedAnswers = Array.from({ length: 30 }, (_, index) =>
      answer(`q-${index + 1}`, '2026-11-27T12:00:00.000Z', {
        inputMethod: 'voice',
        reasked: index < 2,
      }));
    expect(computeEnglish(base, format).speaking).toBe('ready');

    const few = snapshot({ spokenEnglishLevel: 'conversational' });
    few.gradedAnswers = base.gradedAnswers.slice(0, 29);
    expect(computeEnglish(few, format).speaking).toBe('on_track');

    const friction = snapshot({ spokenEnglishLevel: 'conversational' });
    friction.gradedAnswers = Array.from({ length: 30 }, (_, index) =>
      answer(`q-${index + 1}`, '2026-11-27T12:00:00.000Z', {
        inputMethod: 'voice',
        reasked: index < 5,
      }));
    expect(computeEnglish(friction, format).speaking).toBe('on_track');

    expect(computeEnglish(snapshot({ spokenEnglishLevel: 'fluent' }), format).speaking).toBe('ready');
    expect(computeEnglish(snapshot({ spokenEnglishLevel: 'slow_simple' }), format).speaking).toBe('needs_work');
  });
});
