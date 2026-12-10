import { describe, expect, it } from 'vitest';
import { buildLocalizedReport, reportCopy, resolveReportLanguage } from '../reportCopy';
import type { ReportFactsV1 } from '../../shared/reporting/types';

function facts(overrides: Partial<ReportFactsV1> = {}): ReportFactsV1 {
  return {
    v: 1,
    generatedAt: '2026-12-09T12:00:00.000Z',
    accountDate: '2026-12-09',
    timezone: 'America/Chicago',
    language: 'en-US',
    testVersion: '2020',
    engineMode: 'on',
    today: {
      answered: 10,
      correct: 7,
      partial: 1,
      incorrect: 2,
      byMode: [{ mode: 'practice', answered: 10, correct: 7 }],
      firstTry: { eligible: 10, clean: 6 },
    },
    last14Days: [],
    weeklyGoal: {
      weeks: [{ weekStart: '2026-12-07', answered: 10 }],
      target: 20,
      targetSource: 'learner',
      daysLeftInWeek: 4,
    },
    bankJourney: [],
    focusAreas: [],
    reviews: { dueNow: 3, reviewAgain: 1, next7: [{ date: '2026-12-09', count: 3 }] },
    simulations: {
      passMark: 12,
      questionsAsked: 20,
      recent: [{ completedAt: '2026-12-08T12:00:00.000Z', correct: 14, incorrect: 6, passed: true }],
      mostMissed: [{ categoryId: 'history', title: 'American History', misses: 2, asked: 3 }],
    },
    firstTry30d: { eligible: 12, clean: 8, weekly: [] },
    english: { required: true, reading: [true], writing: [false] },
    ...overrides,
  };
}

describe('localized daily report (T2.10)', () => {
  it.each([
    ['en-US', "Today's results"],
    ['es-ES', 'Resultados de hoy'],
    ['fr-FR', 'Résultats du jour'],
    ['ar-SA', 'نتائج اليوم'],
  ] as const)('renders deterministic headings in %s', (language, heading) => {
    const markdown = buildLocalizedReport({
      qualitativeMarkdown: '## Summary\nA calm session.',
      facts: facts({ language }),
      language,
      missedQuestions: [],
    });
    expect(markdown).toContain(`## ${heading}`);
    expect(markdown).toContain('10');
  });

  it('omits sections that have no data', () => {
    const markdown = buildLocalizedReport({
      qualitativeMarkdown: '## Summary\nA calm session.',
      facts: facts({ reviews: null, simulations: null, firstTry30d: null, english: null }),
      language: 'en-US',
      missedQuestions: [],
    });
    expect(markdown).not.toContain('Review health');
    expect(markdown).not.toContain('Interview Simulations');
    expect(markdown).not.toContain('First try on your own');
  });

  it('keeps Latin digits in the Arabic report', () => {
    const markdown = buildLocalizedReport({
      qualitativeMarkdown: '## الملخص\nجلسة هادئة.',
      facts: facts({ language: 'ar-SA' }),
      language: 'ar-SA',
      missedQuestions: [],
    });
    expect(markdown).toContain('10');
    expect(markdown).toContain('7');
    expect(markdown).not.toMatch(/[٠-٩]/);
  });

  it('falls back to en-US for an unknown stored language', () => {
    expect(resolveReportLanguage('de-DE')).toBe('en-US');
    expect(resolveReportLanguage('fr-FR')).toBe('fr-FR');
  });

  it('asks the model to write in the report language', () => {
    expect(reportCopy('es-ES').languageInstruction).toContain('español');
    expect(reportCopy('ar-SA').languageInstruction).toContain('العربية');
  });
});
