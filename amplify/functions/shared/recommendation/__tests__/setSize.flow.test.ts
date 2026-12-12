import { describe, expect, it } from 'vitest';
import { buildNextOptions, computeComeBack, computeSetPlan, shouldEndSetEarly, type SetAnswerSignal } from '../setSize';

const answer = (correct: boolean, ms: number | null = 40_000): SetAnswerSignal => ({ correct, ms });

describe('fatigue end (§5.7)', () => {
  const base = { answered: 5, setSize: 12, aHat: 0.85, medianSec: 40 };

  it('does nothing before four answers in the set', () => {
    const decision = shouldEndSetEarly({
      ...base,
      answersInSet: [answer(false), answer(false), answer(false)],
    });
    expect(decision.end).toBe(false);
    expect(decision.serveRecovery).toBe(false);
  });

  it('does nothing once the set is complete', () => {
    const decision = shouldEndSetEarly({
      ...base,
      answered: 12,
      answersInSet: [answer(false), answer(false), answer(false), answer(false)],
    });
    expect(decision.end).toBe(false);
  });

  it('ends on the next correct answer when accuracy drops', () => {
    const answers = [answer(false), answer(true), answer(false), answer(false)];
    expect(shouldEndSetEarly({ ...base, answersInSet: answers }).end).toBe(false);
    expect(shouldEndSetEarly({ ...base, answersInSet: [...answers, answer(true)] }).end).toBe(true);
  });

  it('ends on the next correct answer when the learner slows down', () => {
    const slow = [answer(true, 90_000), answer(true, 80_000), answer(true, 70_000), answer(true, 60_000)];
    const decision = shouldEndSetEarly({ ...base, answersInSet: slow });
    expect(decision.trigger).toBe('pace');
    expect(decision.end).toBe(true);
  });

  it('serves one recovery question after three misses, then ends', () => {
    const misses = [answer(true), answer(false), answer(false), answer(false)];
    const decision = shouldEndSetEarly({ ...base, answersInSet: misses });
    expect(decision).toEqual({ end: false, serveRecovery: true, trigger: 'misses' });

    const afterRecovery = shouldEndSetEarly({
      ...base,
      answersInSet: [...misses, answer(false)],
      lastWasRecovery: true,
    });
    expect(afterRecovery.end).toBe(true);
  });

  it('defaults a missing aHat to 0.85', () => {
    const decision = shouldEndSetEarly({
      ...base,
      aHat: null,
      answersInSet: [answer(false), answer(false), answer(false), answer(true)],
    });
    expect(decision.trigger).toBe('accuracy');
  });
});

describe('come-back hook (§5.8)', () => {
  const now = '2026-12-13T10:15:00.000Z';
  const due = (hour: number, minute = 0): string =>
    `2026-12-13T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`;

  it('finds the first hour with five due items', () => {
    const items = [due(11), due(15), due(15, 30), due(16), due(16, 10)].map((at) => ({ dueAt: at }));
    // The fifth item (16:10) is only counted from the 17:00 hour.
    expect(computeComeBack(items, now, 'UTC')).toEqual({
      at: '2026-12-13T17:00:00.000Z',
      count: 5,
    });
  });

  it('never returns a time inside the two-hour gap', () => {
    const items = Array.from({ length: 6 }, () => ({ dueAt: due(11) }));
    expect(computeComeBack(items, now, 'UTC')).toEqual({
      at: '2026-12-13T13:00:00.000Z',
      count: 6,
    });
  });

  it('returns null with fewer than five items', () => {
    const items = Array.from({ length: 4 }, () => ({ dueAt: due(18) }));
    expect(computeComeBack(items, now, 'UTC')).toBeNull();
  });

  it('returns null after 21:00 local', () => {
    const late = '2026-12-13T21:30:00.000Z';
    const items = Array.from({ length: 5 }, () => ({ dueAt: '2026-12-13T22:30:00.000Z' }));
    expect(computeComeBack(items, late, 'UTC')).toBeNull();
  });

  it('respects the local timezone day boundary', () => {
    // 22:15 in Riyadh is 19:15 UTC; the next hour is 23:00 local, past 21:00.
    const riyadhNow = '2026-12-13T19:15:00.000Z';
    const items = Array.from({ length: 5 }, () => ({ dueAt: '2026-12-13T20:30:00.000Z' }));
    expect(computeComeBack(items, riyadhNow, 'Asia/Riyadh')).toBeNull();
  });
});

describe('next-step options (§5.8)', () => {
  const corePlan = computeSetPlan({
    mode: 'practice', weeklyTarget: 50, weekBeforeToday: 10, studyDaysLeft: 4, dailyTarget: 10,
    answeredToday: 0, stage: 'building', activities: 20, seen: 60, spoken: 'conversational',
    medianSec: 45, samples: 60, pHat: 0.7, aHat: 0.8, pool: 40, activeDays14: 9,
  });

  it('offers the next set, one secondary and Finish', () => {
    const options = buildNextOptions(corePlan, { endedKind: 'core' });
    expect(options.map((option) => option.kind)).toEqual(['next_set', 'switch', 'finish']);
    expect(options[0].recommended).toBe(true);
  });

  it('recommends a quick quiz after a Study set with three or more new questions', () => {
    const options = buildNextOptions(corePlan, { endedKind: 'core', studyNewIntroduced: 3 });
    expect(options[0].kind).toBe('quick_quiz');
    expect(options[0].recommended).toBe(true);
  });

  it('offers a bonus first below soft guidance', () => {
    const bonus = computeSetPlan({
      mode: 'practice', weeklyTarget: 25, weekBeforeToday: 10, studyDaysLeft: 3, dailyTarget: 5,
      answeredToday: 6, stage: 'building', activities: 10, seen: 40, spoken: 'fluent',
      medianSec: null, samples: 0, pHat: 0.8, aHat: null, pool: 40,
    });
    const options = buildNextOptions(bonus, { endedKind: 'core', englishEnabled: true });
    expect(options.map((option) => option.kind)).toEqual(['bonus', 'english', 'finish']);
    expect(options[0].recommended).toBe(true);
  });

  it('puts Finish first past soft guidance and keeps the bonus available', () => {
    const bonus = computeSetPlan({
      mode: 'practice', weeklyTarget: 25, weekBeforeToday: 20, studyDaysLeft: 3, dailyTarget: 5,
      answeredToday: 14, stage: 'building', activities: 12, seen: 40, spoken: 'fluent',
      medianSec: null, samples: 0, pHat: 0.8, aHat: null, pool: 40,
    });
    const options = buildNextOptions(bonus, { endedKind: 'core' });
    expect(options.map((option) => option.kind)).toEqual(['finish', 'bonus']);
    expect(options[0].recommended).toBe(true);
    expect(options[1].recommended).toBe(false);
  });

  it('never nags after two bonus dismissals', () => {
    const options = buildNextOptions(corePlan, { endedKind: 'bonus', bonusDismissals: 2 });
    expect(options.map((option) => option.kind)).toEqual(['next_set', 'switch', 'finish']);
    expect(options.some((option) => option.kind === 'bonus')).toBe(false);
  });

  it('always ends with Finish and never exceeds four options', () => {
    for (const ended of ['core', 'bonus', 'none'] as const) {
      const options = buildNextOptions(corePlan, {
        endedKind: ended,
        mockTakenInLast24h: false,
        englishEnabled: true,
        studyNewIntroduced: 4,
      });
      expect(options.length).toBeLessThanOrEqual(4);
      expect(options.some((option) => option.kind === 'finish')).toBe(true);
    }
  });
});
