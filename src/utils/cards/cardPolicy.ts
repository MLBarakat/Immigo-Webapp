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
  };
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
    case 'session_started':
      return state.daily === 'idle' || state.daily === 'presented'
        ? { ...state, daily: 'superseded' }
        : state;
  }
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
