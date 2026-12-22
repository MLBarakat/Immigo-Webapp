import { describe, expect, it } from 'vitest';
import {
  cardReducer,
  createInitialCardState,
  resolveCards,
} from '../cardPolicy';
import type {
  CardContext,
  DailyBriefPayload,
  ResumePayload,
} from '../cardTypes';

const dailyPlan: DailyBriefPayload = {
  snapshotId: 'snapshot-1',
  engineMode: 'on',
  actions: [],
  degraded: false,
};

const unfinished: ResumePayload = {
  exam: {
    id: 'exam-1',
    test_version: '2020',
    current_index: 4,
    question_ids: ['q1', 'q2', 'q3', 'q4', 'q5'],
    correct_count: 3,
    incorrect_count: 1,
    include_english_simulation: false,
    english_stage: 'none',
  },
  answered: 4,
  remaining: 1,
};

function context(overrides: Partial<CardContext> = {}): CardContext {
  return {
    userId: 'user-1',
    accountDate: '2026-11-29',
    authReady: true,
    onboardingTerminal: true,
    onboardingHandoffPending: false,
    isSessionActive: false,
    isAssistantBusy: false,
    focusGatePending: false,
    lookup: 'ready',
    unfinished: null,
    engineMode: 'on',
    dailyPlan,
    ...overrides,
  };
}

describe('card policy', () => {
  it('resolves the daily brief only when the complete banner eligibility gate passes', () => {
    const state = createInitialCardState('user-1', '2026-11-29');
    expect(resolveCards(state, context()).banner?.type).toBe('daily_brief');

    const suppressedContexts: Partial<CardContext>[] = [
      { authReady: false },
      { onboardingTerminal: false },
      { onboardingHandoffPending: true },
      { isSessionActive: true },
      { focusGatePending: true },
      { lookup: 'checking' },
    ];

    for (const suppressed of suppressedContexts) {
      expect(resolveCards(state, context(suppressed)).banner).toBeNull();
    }
  });

  it('gives a ready resume card precedence over the brief and withholds the brief on lookup error', () => {
    const state = createInitialCardState('user-1', '2026-11-29');

    expect(resolveCards(state, context({ unfinished })).banner).toMatchObject({
      type: 'resume_interview',
      payload: unfinished,
    });
    expect(resolveCards(state, context({ lookup: 'error' })).banner).toMatchObject({
      type: 'resume_interview',
      payload: { kind: 'error' },
    });
  });

  it('gives a requested report the sheet slot and suppresses banner cards', () => {
    const state = cardReducer(
      createInitialCardState('user-1', '2026-11-29'),
      { kind: 'report_requested', examId: 'exam-1' },
      context(),
    );

    expect(resolveCards(state, context())).toEqual({
      sheet: { type: 'interview_report', id: 'report:exam-1', payload: { examId: 'exam-1' } },
      banner: null,
    });
  });

  it('resets state on owner change and ignores day rollover during an active session', () => {
    const initial = createInitialCardState('user-1', '2026-11-29');
    const acted = cardReducer(initial, { kind: 'daily_acted' }, context());

    expect(cardReducer(acted, { kind: 'day_changed', accountDate: '2026-11-30' }, context({
      accountDate: '2026-11-30',
      isSessionActive: true,
    }))).toEqual(acted);
    expect(cardReducer(acted, { kind: 'user_changed', userId: 'user-2' }, context({
      userId: 'user-2',
      accountDate: '2026-11-30',
    }))).toEqual(createInitialCardState('user-2', '2026-11-30'));
  });

  it('auto-opens one completed report only after the assistant becomes idle', () => {
    const initial = createInitialCardState('user-1', '2026-11-29');
    const pending = cardReducer(initial, { kind: 'exam_completed', examId: 'exam-1' }, context());
    const busy = cardReducer(pending, { kind: 'auto_open_ready', examId: 'exam-1' }, context({
      isAssistantBusy: true,
    }));
    expect(busy.activeReportExamId).toBeNull();

    const opened = cardReducer(busy, { kind: 'auto_open_ready', examId: 'exam-1' }, context());
    const closed = cardReducer(opened, { kind: 'report_closed', examId: 'exam-1' }, context());
    const completedAgain = cardReducer(closed, { kind: 'exam_completed', examId: 'exam-1' }, context());

    expect(opened.activeReportExamId).toBe('exam-1');
    expect(closed.autoOpenedExamIds).toEqual(['exam-1']);
    expect(completedAgain.pendingAutoReportExamId).toBeNull();
  });

  it('T5: report_requested clears pending auto-report and replaces the active exam', () => {
    const initial = createInitialCardState('user-1', '2026-11-29');
    const withPending = cardReducer(
      initial,
      { kind: 'exam_completed', examId: 'exam-old' },
      context(),
    );
    expect(withPending.pendingAutoReportExamId).toBe('exam-old');

    const requested = cardReducer(
      withPending,
      { kind: 'report_requested', examId: 'exam-new' },
      context(),
    );
    expect(requested.pendingAutoReportExamId).toBeNull();
    expect(requested.activeReportExamId).toBe('exam-new');
  });

  it('tracks daily actions, dismissals, supersession, and one-load resume dismissal', () => {
    const initial = createInitialCardState('user-1', '2026-11-29');
    const acted = cardReducer(initial, { kind: 'daily_acted' }, context());
    const dismissed = cardReducer(initial, {
      kind: 'banner_dismissed',
      card: 'daily_brief',
    }, context());
    const presented = { ...initial, daily: 'presented' as const };
    const superseded = cardReducer(presented, { kind: 'session_started' }, context());
    const resumeDismissed = cardReducer(initial, {
      kind: 'banner_dismissed',
      card: 'resume_interview',
    }, context());

    expect(acted.daily).toBe('acted');
    expect(dismissed.daily).toBe('dismissed');
    expect(superseded.daily).toBe('superseded');
    expect(resumeDismissed.resumeDismissedThisLoad).toBe(true);
  });

  it('orders Resume > Interview not started > in-progress > summary > welcome back > brief', () => {
    const state = createInitialCardState('user-1', '2026-11-29');
    const summary = {
      activityId: 'activity-9',
      mode: 'practice' as const,
      outcome: 'exited' as const,
      answered: 3,
      correct: 2,
      partial: 1,
      incorrect: 0,
      firstTry: null,
      focusAreas: [],
      dueCount: 1,
      questionsStudied: null,
      position: null,
      durationMinutes: 4,
      interrupted: false,
      completed: false,
    };
    const inProgress = {
      activityId: 'activity-9',
      mode: 'study' as const,
      focusCategoryIds: ['history'],
      answered: 2,
      lastActivityAt: '2026-11-29T10:00:00.000Z',
    };
    const welcome = {
      weeklyAnswered: 4,
      weeklyTarget: 20,
      today: null,
      savedNextStep: null,
      recommendation: null,
      dueCount: 2,
      strongDelta: null,
      gapDays: null,
    };
    const notStarted = {
      simulationsThisWeek: 0,
      passedThisWeek: 0,
      weeklyAnswered: 0,
      weeklyTarget: 20,
      primary: null,
    };

    expect(resolveCards(state, context({
      unfinished,
      interviewNotStarted: notStarted,
      activityInProgress: inProgress,
      sessionSummary: summary,
      welcomeBack: welcome,
    })).banner?.type).toBe('resume_interview');

    expect(resolveCards(state, context({
      interviewNotStarted: notStarted,
      activityInProgress: inProgress,
      sessionSummary: summary,
      welcomeBack: welcome,
    })).banner?.type).toBe('interview_not_started');

    expect(resolveCards(state, context({
      activityInProgress: inProgress,
      sessionSummary: summary,
      welcomeBack: welcome,
    })).banner?.type).toBe('activity_in_progress');

    expect(resolveCards(state, context({
      sessionSummary: summary,
      welcomeBack: welcome,
    })).banner?.type).toBe('session_summary');

    expect(resolveCards(state, context({ welcomeBack: welcome })).banner?.type).toBe('welcome_back');
  });

  it('F-08 suppresses the daily brief once a summary or welcome back was shown', () => {
    for (const card of ['session_summary', 'welcome_back'] as const) {
      const state = cardReducer(
        createInitialCardState('user-1', '2026-11-29'),
        { kind: 'banner_shown', card },
        context(),
      );
      expect(state.daily).toBe('superseded');
      expect(resolveCards(state, context()).banner).toBeNull();
    }

    const acted = cardReducer(
      createInitialCardState('user-1', '2026-11-29'),
      { kind: 'daily_acted' },
      context(),
    );
    expect(cardReducer(acted, { kind: 'banner_shown', card: 'session_summary' }, context()).daily)
      .toBe('acted');
  });

  it('does not repeat a dismissed activity card for the same activity in this load', () => {
    const summary = {
      activityId: 'activity-9',
      mode: 'practice' as const,
      outcome: 'exited' as const,
      answered: 3,
      correct: 2,
      partial: 1,
      incorrect: 0,
      firstTry: null,
      focusAreas: [],
      dueCount: 1,
      questionsStudied: null,
      position: null,
      durationMinutes: 4,
      interrupted: false,
      completed: false,
    };
    const id = 'session_summary:activity-9';
    const next = cardReducer(
      createInitialCardState('user-1', '2026-11-29'),
      { kind: 'activity_dismissed', card: id },
      context({ sessionSummary: summary }),
    );
    expect(next.dismissedActivityCards).toEqual([id]);
    expect(resolveCards(next, context({ sessionSummary: summary })).banner?.type).toBe('daily_brief');
  });
});
