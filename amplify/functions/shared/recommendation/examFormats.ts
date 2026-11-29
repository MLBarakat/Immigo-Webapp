// F-17 PLAN-REC-01 PR-06: official exam formats and the 65/20 data guard.

import { SPECIAL_LIST_SIZE } from './params';
import type { ExamFormat, ExamFormatId, TestVersion } from './types';

export const EXAM_FORMATS: Record<ExamFormatId, ExamFormat> = {
  '2008': {
    id: '2008',
    poolKind: 'full',
    label: '2008 civics test',
    poolSize: 100,
    questionCount: 10,
    passMark: 6,
    earlyStopIncorrect: 5,
    englishRequired: true,
  },
  '2020': {
    id: '2020',
    poolKind: 'full',
    label: '2025 civics test',
    poolSize: 128,
    questionCount: 20,
    passMark: 12,
    earlyStopIncorrect: 9,
    englishRequired: true,
  },
  special_65_20: {
    id: 'special_65_20',
    poolKind: 'special_65_20',
    label: '65/20 special civics list',
    poolSize: SPECIAL_LIST_SIZE,
    questionCount: 10,
    passMark: 6,
    earlyStopIncorrect: 5,
    englishRequired: false,
  },
};

export function getExamFormat(id: ExamFormatId): ExamFormat {
  return EXAM_FORMATS[id];
}

export function resolveExamFormatId(input: {
  version: TestVersion;
  specialListRequested: boolean;
  asteriskCount: number;
}): { id: ExamFormatId; specialListUnavailable: boolean } {
  if (!input.specialListRequested) {
    return { id: input.version, specialListUnavailable: false };
  }
  if (input.asteriskCount === SPECIAL_LIST_SIZE) {
    return { id: 'special_65_20', specialListUnavailable: false };
  }
  return { id: input.version, specialListUnavailable: true };
}
