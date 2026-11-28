// @vitest-environment node
// Conformance gate for the 128-question civics bank against the checked-in
// USCIS M-1778 (09/25) fixture. The fixture is a transcription of the official
// 2025 list; see its `provenance` block. Every change to the bank or fixture
// must keep this test green.
import { describe, expect, it } from 'vitest';
import fixture from '../__fixtures__/uscis-m1778-09-25.json';
import dynamicAnswers from '../civics-dynamic-answers.json';
import matcherProbe from '../../../../docs/plans/matcher-probe-results.json';
import { allItems, getStudyCategories } from '../turn/bank';
import { answerInBank, findBankMatch } from '../turn/matching';

interface FixtureQuestion {
  number: number;
  question: string;
  asterisk: boolean;
  officialCategory: string;
  officialAnswers: string[];
  officialNote?: string;
}

const officialQuestions = fixture.questions as FixtureQuestion[];
const items = allItems('2020');
const dynamicQuestionKeys: Record<string, string> = dynamicAnswers.questions;

const CATEGORY_IDS: Record<string, string> = {
  'Principles of American Government': 'principles-of-american-government',
  'System of Government': 'system-of-government',
  'Rights and Responsibilities': 'rights-and-responsibilities',
  'Colonial Period and Independence': 'colonial-period-and-independence',
  '1800s': '1800s',
  'Recent American History and Other Important Historical Information': 'recent-history',
  Symbols: 'symbols',
  Holidays: 'holidays',
};

/** Treat typographic quotes/dashes as their plain equivalents for wording checks. */
function normalizeWording(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('civics bank conforms to USCIS M-1778 (09/25)', () => {
  it('contains every official question exactly once, in order', () => {
    expect(items).toHaveLength(128);
    expect(items.map(item => item.number)).toEqual(
      Array.from({ length: 128 }, (_, index) => index + 1),
    );
    expect(officialQuestions.map(question => question.number)).toEqual(
      Array.from({ length: 128 }, (_, index) => index + 1),
    );
  });

  it('stars exactly the official 20 special-consideration questions', () => {
    const starred = items.filter(item => item.asterisk).map(item => item.number);
    expect(starred).toEqual(fixture.starList);
  });

  it('uses the official eight study categories and ranges', () => {
    const categories = getStudyCategories('2020');
    expect(categories).toHaveLength(fixture.categoryRanges.length);
    expect(categories.map(category => category.title)).toEqual(
      fixture.categoryRanges.map(range => range.title),
    );
    expect(categories.map(category => [category.id, category.firstQuestion, category.lastQuestion])).toEqual(
      fixture.categoryRanges.map(range => [
        CATEGORY_IDS[range.title],
        range.first,
        range.last,
      ]),
    );
  });

  it('assigns every question to its official category', () => {
    for (const question of officialQuestions) {
      const item = items.find(entry => entry.number === question.number)!;
      expect(item.studyCategoryId, `Q${question.number}`).toBe(
        CATEGORY_IDS[question.officialCategory],
      );
    }
  });

  it('carries the official question wording', () => {
    for (const question of officialQuestions) {
      const item = items.find(entry => entry.number === question.number)!;
      expect(normalizeWording(item.question), `Q${question.number}`).toBe(
        normalizeWording(question.question),
      );
    }
  });

  it('stores the official answers for study and accepts every one of them', () => {
    for (const question of officialQuestions) {
      const item = items.find(entry => entry.number === question.number)!;
      if (item.kind === 'dynamic') continue;
      expect(item.officialAnswers, `Q${question.number}`).toEqual(question.officialAnswers);
      for (const answer of question.officialAnswers) {
        expect(answerInBank(answer, item.acceptableAnswers), `Q${question.number}: ${answer}`).toBe(true);
      }
    }
  });

  it('resolves the changeable officials from the dynamic answer file', () => {
    for (const number of [30, 38, 39, 57]) {
      const item = items.find(entry => entry.number === number)!;
      expect(item.kind, `Q${number}`).toBe('dynamic');
      expect(item.acceptableAnswers, `Q${number}`).toEqual([]);
      expect(item.officialAnswers ?? [], `Q${number}`).toEqual([]);
      expect(dynamicQuestionKeys[item.id], `Q${number}`).toBeTruthy();
    }
  });

  // Characterization only: this pins the 24 optional-word variants that the
  // matcher still rejects after PR-00. No grading behavior changes here.
  it('records the known-gap optional-word variants from matcher-probe-results.json', () => {
    const knownGaps: ReadonlyArray<readonly [number, string, string]> =
      matcherProbe.iteration31Misses.map(([number, officialAnswer, variant]) => [
        Number(number),
        String(officialAnswer),
        String(variant),
      ]);
    expect(knownGaps).toHaveLength(24);

    for (const [number, officialAnswer, variant] of knownGaps) {
      const item = items.find(entry => entry.number === number)!;
      expect(item.kind, `Q${number}`).not.toBe('dynamic');
      expect(officialAnswer, `Q${number}`).toContain('(');
      expect(findBankMatch(variant, item.acceptableAnswers), `Q${number}: ${variant ?? ''}`).toBeNull();
    }
  });
});
