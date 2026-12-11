import type { TestVersion } from '../context/conversationContextTypes';

/**
 * PR-2: the official civics exam limits the Resume and report cards need.
 * These mirror `amplify/functions/shared/recommendation/examFormats.ts`; the
 * cards only display them, and the server still owns every verdict.
 */
export interface ExamLimits {
  questionCount: number;
  passMark: number;
  failAt: number;
}

export const EXAM_LIMITS: Record<TestVersion, ExamLimits> = {
  '2008': { questionCount: 10, passMark: 6, failAt: 5 },
  '2020': { questionCount: 20, passMark: 12, failAt: 9 },
};

export function examLimitsFor(version: TestVersion): ExamLimits {
  return EXAM_LIMITS[version];
}
