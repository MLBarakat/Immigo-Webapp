// F-17 PLAN-REC-01 PR-06: account-local activity signals from §5.9.

import { BREAK_DAYS } from './params';
import {
  dayKey,
  localDate,
  toMillis,
  wholeDaysBetweenDayKeys,
} from './time';
import type { ActivitySignals, LearnerSnapshot, MockExam } from './types';

function latestCompletedExam(exams: readonly MockExam[]): MockExam | null {
  const completed = exams
    .filter((exam) => exam.status === 'completed' && exam.completedAt !== null)
    .sort((left, right) =>
      toMillis(right.completedAt ?? right.createdAt) - toMillis(left.completedAt ?? left.createdAt));
  return completed[0] ?? null;
}

export function computeActivitySignals(snapshot: LearnerSnapshot): ActivitySignals {
  const nowDate = localDate(snapshot.now, snapshot.accountTimezone);
  const windowStart = new Date(Date.parse(`${nowDate}T00:00:00.000Z`) - 13 * 24 * 60 * 60 * 1000)
    .toISOString().slice(0, 10);
  const answerDates = snapshot.gradedAnswers.map((answer) =>
    localDate(answer.createdAt, snapshot.accountTimezone));
  const windowedDates = answerDates.filter((date) => date >= windowStart && date <= nowDate);
  const lastActivityAt = snapshot.gradedAnswers.length > 0
    ? snapshot.gradedAnswers.reduce((latest, answer) => latest > answer.createdAt ? latest : answer.createdAt, '')
    : null;
  const exam = latestCompletedExam(snapshot.mockExams);
  const examCompletedAt = exam?.completedAt ?? null;
  const answersAfterMock = examCompletedAt === null
    ? snapshot.gradedAnswers.slice()
    : snapshot.gradedAnswers.filter((answer) => toMillis(answer.createdAt) > toMillis(examCompletedAt));
  const latestSession = [...snapshot.sessions].sort((left, right) =>
    toMillis(right.startedAt) - toMillis(left.startedAt))[0];

  const daysSinceLastActivity = lastActivityAt === null
    ? null
    : wholeDaysBetweenDayKeys(localDate(lastActivityAt, snapshot.accountTimezone), nowDate);
  const daysSinceLastMock = examCompletedAt === null
    ? null
    : wholeDaysBetweenDayKeys(localDate(examCompletedAt, snapshot.accountTimezone), nowDate);

  return {
    lastActivityAt,
    daysSinceLastActivity,
    activeDaysLast14: new Set(windowedDates).size,
    trailingPace: Math.max(1, windowedDates.length / 14),
    answersSinceLastMock: answersAfterMock.length,
    daysSinceLastMock,
    activeDaysSinceLastMock: new Set(answersAfterMock.map((answer) =>
      localDate(answer.createdAt, snapshot.accountTimezone))).size,
    lastModeChosen: latestSession === undefined ? null : {
      mode: latestSession.currentMode,
      startedAt: latestSession.startedAt,
      differedFromPreviousRecommendation: snapshot.previousSnapshot?.primaryMode !== null
        && snapshot.previousSnapshot?.primaryMode !== undefined
        && latestSession.currentMode !== snapshot.previousSnapshot.primaryMode,
    },
  };
}

export function hasBreak(signals: ActivitySignals): boolean {
  return signals.daysSinceLastActivity !== null
    && signals.daysSinceLastActivity >= BREAK_DAYS;
}

export function todayKey(now: string, timeZone: string): string {
  return dayKey(localDate(now, timeZone));
}
