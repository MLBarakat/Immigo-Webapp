import { describe, expect, it } from 'vitest';
import { parseReportFacts, reportFactsSize, type ReportFactsV1 } from '../reportFacts';

function valid(): ReportFactsV1 {
  return {
    v: 1,
    generatedAt: '2026-12-09T12:00:00.000Z',
    accountDate: '2026-12-09',
    timezone: 'UTC',
    language: 'en-US',
    testVersion: '2020',
    engineMode: 'off',
    today: {
      answered: 0,
      correct: 0,
      partial: 0,
      incorrect: 0,
      byMode: [],
      firstTry: null,
    },
    last14Days: [],
    weeklyGoal: { weeks: [], target: null, targetSource: null, daysLeftInWeek: 3 },
    bankJourney: [],
    focusAreas: [],
    reviews: null,
    simulations: null,
    firstTry30d: null,
    english: null,
  };
}

describe('ReportFactsV1 client validator (T2.11)', () => {
  it('accepts a well-formed block', () => {
    expect(parseReportFacts(valid())).not.toBeNull();
  });

  it('rejects a malformed block instead of repairing it', () => {
    expect(parseReportFacts({ ...valid(), v: 2 })).toBeNull();
    expect(parseReportFacts({ ...valid(), today: { ...valid().today, answered: -1 } })).toBeNull();
    expect(parseReportFacts({ ...valid(), focusAreas: [{ categoryId: 'x' }] })).toBeNull();
    expect(parseReportFacts(null)).toBeNull();
  });

  it('contains no readiness vocabulary', () => {
    const serialized = JSON.stringify(valid());
    expect(serialized).not.toMatch(/readiness|probability|band|projected/i);
  });

  it('stays under the 24 KB storage ceiling for a maximal block', () => {
    const maximal: ReportFactsV1 = {
      ...valid(),
      last14Days: Array.from({ length: 14 }, (_, index) => ({
        date: `2026-12-${String(index + 1).padStart(2, '0')}`,
        correct: 10,
        partial: 2,
        incorrect: 3,
      })),
      bankJourney: Array.from({ length: 8 }, (_, index) => ({
        weekStart: `2026-10-${String(index + 1).padStart(2, '0')}`,
        notStarted: 100,
        learning: 20,
        strong: 8,
        reviewAgain: 4,
        poolSize: 128,
      })),
      focusAreas: Array.from({ length: 9 }, (_, index) => ({
        categoryId: `category-${index}`,
        title: 'American Government and Civics',
        poolSize: 20,
        seen: 12,
        notStarted: 8,
        learning: 3,
        strong: 5,
        reviewAgain: 2,
        due: 1,
        strongDelta7d: 2,
      })),
      simulations: {
        passMark: 12,
        questionsAsked: 20,
        recent: Array.from({ length: 5 }, (_, index) => ({
          completedAt: `2026-12-0${index + 1}T12:00:00.000Z`,
          correct: 14,
          incorrect: 6,
          passed: true,
        })),
        mostMissed: [
          { categoryId: 'history', title: 'American History', misses: 3, asked: 5 },
          { categoryId: 'government', title: 'American Government', misses: 2, asked: 4 },
        ],
      },
    };
    expect(reportFactsSize(maximal)).toBeLessThan(24576);
  });
});
