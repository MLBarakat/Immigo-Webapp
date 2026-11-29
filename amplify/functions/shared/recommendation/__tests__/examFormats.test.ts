// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getExamFormat, resolveExamFormatId } from '../examFormats';

describe('recommendation examFormats', () => {
  it('defines the three official formats from the plan', () => {
    expect(getExamFormat('2008')).toEqual({
      id: '2008',
      poolKind: 'full',
      label: '2008 civics test',
      poolSize: 100,
      questionCount: 10,
      passMark: 6,
      earlyStopIncorrect: 5,
      englishRequired: true,
    });
    expect(getExamFormat('2020')).toEqual({
      id: '2020',
      poolKind: 'full',
      label: '2025 civics test',
      poolSize: 128,
      questionCount: 20,
      passMark: 12,
      earlyStopIncorrect: 9,
      englishRequired: true,
    });
    expect(getExamFormat('special_65_20')).toEqual({
      id: 'special_65_20',
      poolKind: 'special_65_20',
      label: '65/20 special civics list',
      poolSize: 20,
      questionCount: 10,
      passMark: 6,
      earlyStopIncorrect: 5,
      englishRequired: false,
    });
  });

  it('uses the special list only when the bank has exactly 20 asterisk items', () => {
    expect(resolveExamFormatId({ version: '2020', specialListRequested: true, asteriskCount: 20 })).toEqual({
      id: 'special_65_20',
      specialListUnavailable: false,
    });
    for (const asteriskCount of [0, 19, 21]) {
      expect(resolveExamFormatId({ version: '2020', specialListRequested: true, asteriskCount })).toEqual({
        id: '2020',
        specialListUnavailable: true,
      });
    }
    expect(resolveExamFormatId({ version: '2008', specialListRequested: false, asteriskCount: 20 })).toEqual({
      id: '2008',
      specialListUnavailable: false,
    });
  });
});
