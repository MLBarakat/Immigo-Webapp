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
  let latest: MockExam | null = null;
  let latestTime = Number.NEGATIVE_INFINITY;
  for (const exam of exams) {
    if (exam.status !== 'completed' || exam.completedAt === null) continue;
    const time = toMillis(exam.completedAt);
    if (time > latestTime) {
      latest = exam;
      latestTime = time;
    }
  }
  return latest;
}

export function computeActivitySignals(snapshot: LearnerSnapshot): ActivitySignals {
  const nowDate = localDate(snapshot.now, snapshot.accountTimezone);
  const windowStart = new Date(Date.parse(`${nowDate}T00:00:00.000Z`) - 13 * 24 * 60 * 60 * 1000)
    .toISOString().slice(0, 10);
  const exam = latestCompletedExam(snapshot.mockExams);
  const examCompletedAt = exam?.completedAt ?? null;
  const examCompletedMs = examCompletedAt === null ? null : toMillis(examCompletedAt);

  const datesLast14 = new Set<string>();
  const datesSinceMock = new Set<string>();
  let windowedAnswers = 0;
  let answersSinceMock = 0;
  let lastActivityAt: string | null = null;
  for (const answer of snapshot.gradedAnswers) {
    const date = localDate(answer.createdAt, snapshot.accountTimezone);
    if (date >= windowStart && date <= nowDate) {
      datesLast14.add(date);
      windowedAnswers += 1;
    }
    if (lastActivityAt === null || answer.createdAt > lastActivityAt) {
      lastActivityAt = answer.createdAt;
    }
    if (examCompletedMs === null || toMillis(answer.createdAt) > examCompletedMs) {
      answersSinceMock += 1;
      datesSinceMock.add(date);
    }
  }

  let latestSession: LearnerSnapshot['sessions'][number] | undefined;
  for (const session of snapshot.sessions) {
    if (latestSession === undefined || toMillis(session.startedAt) > toMillis(latestSession.startedAt)) {
      latestSession = session;
    }
  }

  const daysSinceLastActivity = lastActivityAt === null
    ? null
    : wholeDaysBetweenDayKeys(localDate(lastActivityAt, snapshot.accountTimezone), nowDate);
  const daysSinceLastMock = examCompletedAt === null
    ? null
    : wholeDaysBetweenDayKeys(localDate(examCompletedAt, snapshot.accountTimezone), nowDate);

  return {
    lastActivityAt,
    daysSinceLastActivity,
    activeDaysLast14: datesLast14.size,
    trailingPace: Math.max(1, windowedAnswers / 14),
    answersSinceLastMock: answersSinceMock,
    daysSinceLastMock,
    activeDaysSinceLastMock: datesSinceMock.size,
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
