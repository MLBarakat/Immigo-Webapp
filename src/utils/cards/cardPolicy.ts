import type {
  CardContext,
  CardSignal,
  CardState,
  ResolvedCards,
} from './cardTypes';

export function createInitialCardState(
  ownerUserId: string | null,
  accountDate: string,
): CardState {
  return {
    ownerUserId,
    accountDate,
    daily: 'idle',
    resumeDismissedThisLoad: false,
    pendingAutoReportExamId: null,
    activeReportExamId: null,
    autoOpenedExamIds: [],
    dismissedActivityCards: [],
  };
}

function cardKey(card: string, id: string): string {
  return `${card}:${id}`;
}

export function cardReducer(
  state: CardState,
  signal: CardSignal,
  context: CardContext,
): CardState {
  if (signal.kind === 'user_changed') {
    return createInitialCardState(signal.userId, context.accountDate);
  }
  if (state.ownerUserId !== context.userId) {
    return createInitialCardState(context.userId, context.accountDate);
  }

  switch (signal.kind) {
    case 'day_changed':
      if (context.isSessionActive || signal.accountDate === state.accountDate) return state;
      return {
        ...state,
        accountDate: signal.accountDate,
        daily: 'idle',
        resumeDismissedThisLoad: false,
      };
    case 'exam_completed':
      if (state.autoOpenedExamIds.includes(signal.examId)) return state;
      return { ...state, pendingAutoReportExamId: signal.examId };
    case 'auto_open_ready':
      if (
        context.isAssistantBusy
        || state.pendingAutoReportExamId !== signal.examId
        || state.autoOpenedExamIds.includes(signal.examId)
      ) {
        return state;
      }
      return {
        ...state,
        activeReportExamId: signal.examId,
        pendingAutoReportExamId: null,
        autoOpenedExamIds: [...state.autoOpenedExamIds, signal.examId],
      };
    case 'report_requested':
      return {
        ...state,
        pendingAutoReportExamId: null,
        activeReportExamId: signal.examId,
      };
    case 'report_closed':
      return state.activeReportExamId === signal.examId
        ? { ...state, activeReportExamId: null }
        : state;
    case 'banner_dismissed':
      return signal.card === 'daily_brief'
        ? { ...state, daily: 'dismissed' }
        : { ...state, resumeDismissedThisLoad: true };
    case 'daily_presented':
      return state.daily === 'idle' ? { ...state, daily: 'presented' } : state;
    case 'daily_restored':
      return { ...state, daily: signal.status ?? 'idle' };
    case 'daily_acted':
      return { ...state, daily: 'acted' };
    case 'banner_shown':
      // F-08 (§3.12): a Session Summary or Welcome back actually shown on this
      // account-local day keeps the Daily Brief away for the rest of the day.
      return state.daily === 'idle' || state.daily === 'presented'
        ? { ...state, daily: 'superseded' }
        : state;
    case 'session_started':
      return state.daily === 'idle' || state.daily === 'presented'
        ? { ...state, daily: 'superseded' }
        : state;
    case 'activity_dismissed':
      // The caller's dismiss key is derived from the resolved card id, so the
      // same card never reappears for that activity or day this load.
      return state.dismissedActivityCards.includes(signal.card)
        ? state
        : { ...state, dismissedActivityCards: [...state.dismissedActivityCards, signal.card] };
  }
}

function isDismissed(state: CardState, key: string): boolean {
  return state.dismissedActivityCards.includes(key);
}

export function resolveCards(state: CardState, context: CardContext): ResolvedCards {
  const sheet = state.ownerUserId === context.userId && state.activeReportExamId
    ? {
        type: 'interview_report' as const,
        id: `report:${state.activeReportExamId}`,
        payload: { examId: state.activeReportExamId },
      }
    : null;

  if (
    sheet
    || !context.userId
    || !context.authReady
    || !context.onboardingTerminal
    || context.onboardingHandoffPending
    || context.isSessionActive
    || context.focusGatePending
    || context.lookup === 'checking'
    || state.ownerUserId !== context.userId
  ) {
    return { sheet, banner: null };
  }

  if (context.lookup === 'ready' && context.unfinished && !state.resumeDismissedThisLoad) {
    return {
      sheet,
      banner: {
        type: 'resume_interview',
        id: `resume:${context.unfinished.exam.id}`,
        payload: context.unfinished,
      },
    };
  }
  if (context.lookup === 'error' && !state.resumeDismissedThisLoad) {
    return {
      sheet,
      banner: {
        type: 'resume_interview',
        id: `resume:${context.userId}:${context.accountDate}:error`,
        payload: { kind: 'error' },
      },
    };
  }

  // §3.6: Interview not started appears only right after the Exit that caused
  // it; the app clears the payload once the learner moves on.
  if (context.interviewNotStarted) {
    const id = `interview_not_started:${context.userId}:${context.accountDate}:${context.interviewNotStarted.weeklyAnswered ?? 0}:${context.interviewNotStarted.simulationsThisWeek ?? 0}`;
    if (!isDismissed(state, cardKey('interview_not_started', id))) {
      return {
        sheet,
        banner: { type: 'interview_not_started', id, payload: context.interviewNotStarted },
      };
    }
  }

  // §3.8: a same-day open Practice/Study activity. The Resume card already
  // won above when an unfinished interview exists.
  if (context.activityInProgress) {
    const id = `activity_in_progress:${context.activityInProgress.activityId}`;
    if (!isDismissed(state, cardKey('activity_in_progress', id))) {
      return {
        sheet,
        banner: { type: 'activity_in_progress', id, payload: context.activityInProgress },
      };
    }
  }

  // §3.7: Session Summary for a just-ended or interrupted Practice/Study.
  if (context.sessionSummary) {
    const id = `session_summary:${context.sessionSummary.activityId}`;
    if (!isDismissed(state, cardKey('session_summary', id))) {
      return {
        sheet,
        banner: { type: 'session_summary', id, payload: context.sessionSummary },
      };
    }
  }

  // §3.9: Welcome back outranks the Daily Brief once per load.
  if (context.welcomeBack) {
    const id = `welcome_back:${context.userId}:${context.accountDate}`;
    if (!isDismissed(state, cardKey('welcome_back', id))) {
      return {
        sheet,
        banner: { type: 'welcome_back', id, payload: context.welcomeBack },
      };
    }
  }

  if (
    !['idle', 'presented'].includes(state.daily)
    || state.accountDate !== context.accountDate
    || !context.dailyPlan
    || context.engineMode === 'unknown'
  ) {
    return { sheet, banner: null };
  }
  if (context.engineMode === 'off' && !context.dailyPlan.coachNote) {
    return { sheet, banner: null };
  }

  return {
    sheet,
    banner: {
      type: 'daily_brief',
      id: `daily_brief:${context.userId}:${context.accountDate}`,
      payload: context.dailyPlan,
    },
  };
}
