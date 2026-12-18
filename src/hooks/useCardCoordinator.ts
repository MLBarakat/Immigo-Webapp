import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { ChatPersistenceService } from '../services/chatPersistenceService';
import { readDailyBriefRecord, writeDailyBriefRecord } from '../utils/cards/dailyBriefState';
import { cardReducer, createInitialCardState, resolveCards } from '../utils/cards/cardPolicy';
import type { CardContext, CardSignal, CardState } from '../utils/cards/cardTypes';

export interface UseCardCoordinatorOptions extends Omit<CardContext, 'accountDate'> {
  accountTimezone: string;
  postExamId?: string | null;
}

interface CoordinatorAction {
  signal: CardSignal;
  context: CardContext;
}

function initialState(context: CardContext): CardState {
  const state = createInitialCardState(context.userId, context.accountDate);
  if (!context.userId) return state;
  const record = readDailyBriefRecord(context.userId, context.accountDate);
  return record ? { ...state, daily: record.status } : state;
}

export function useCardCoordinator(options: UseCardCoordinatorOptions) {
  const accountDate = ChatPersistenceService.getSessionDate(options.accountTimezone || 'UTC');
  const context = useMemo<CardContext>(() => ({
    userId: options.userId,
    accountDate,
    authReady: options.authReady,
    onboardingTerminal: options.onboardingTerminal,
    onboardingHandoffPending: options.onboardingHandoffPending,
    isSessionActive: options.isSessionActive,
    isAssistantBusy: options.isAssistantBusy,
    focusGatePending: options.focusGatePending,
    lookup: options.lookup,
    unfinished: options.unfinished,
    engineMode: options.engineMode,
    dailyPlan: options.dailyPlan,
    activityInProgress: options.activityInProgress ?? null,
    sessionSummary: options.sessionSummary ?? null,
    welcomeBack: options.welcomeBack ?? null,
    interviewNotStarted: options.interviewNotStarted ?? null,
  }), [
    accountDate,
    options.activityInProgress,
    options.authReady,
    options.dailyPlan,
    options.engineMode,
    options.interviewNotStarted,
    options.sessionSummary,
    options.welcomeBack,
    options.focusGatePending,
    options.isAssistantBusy,
    options.isSessionActive,
    options.lookup,
    options.onboardingHandoffPending,
    options.onboardingTerminal,
    options.unfinished,
    options.userId,
  ]);
  const [state, dispatch] = useReducer(
    (current: CardState, action: CoordinatorAction) =>
      cardReducer(current, action.signal, action.context),
    context,
    initialState,
  );
  const send = useCallback(
    (signal: CardSignal) => dispatch({ signal, context }),
    [context],
  );
  const cards = resolveCards(state, context);

  useEffect(() => {
    if (state.ownerUserId !== options.userId) {
      send({ kind: 'user_changed', userId: options.userId });
      const record = options.userId
        ? readDailyBriefRecord(options.userId, context.accountDate)
        : null;
      send({ kind: 'daily_restored', status: record?.status ?? null });
    }
  }, [context.accountDate, options.userId, send, state.ownerUserId]);

  const checkAccountDate = useCallback(() => {
    if (context.isSessionActive) return;
    const nextDate = ChatPersistenceService.getSessionDate(options.accountTimezone || 'UTC');
    // `accountDate` is derived from the current render, while `state.accountDate`
    // is the day the reducer last reconciled. A render can observe the new day
    // before the rollover timer fires; comparing only against the derived date
    // would then skip `day_changed` and leave the previous day's state (and a
    // hidden Daily Brief) wedged until reload.
    if (nextDate !== accountDate || nextDate !== state.accountDate) {
      send({ kind: 'day_changed', accountDate: nextDate });
      const record = context.userId
        ? readDailyBriefRecord(context.userId, nextDate)
        : null;
      send({ kind: 'daily_restored', status: record?.status ?? null });
    }
  }, [accountDate, context, options.accountTimezone, send, state.accountDate]);

  useEffect(() => {
    window.addEventListener('focus', checkAccountDate);
    document.addEventListener('visibilitychange', checkAccountDate);
    return () => {
      window.removeEventListener('focus', checkAccountDate);
      document.removeEventListener('visibilitychange', checkAccountDate);
    };
  }, [checkAccountDate]);

  useEffect(() => {
    if (options.isSessionActive) return undefined;
    const timer = window.setInterval(checkAccountDate, 60_000);
    return () => window.clearInterval(timer);
  }, [checkAccountDate, options.isSessionActive]);

  useEffect(() => {
    checkAccountDate();
  }, [checkAccountDate, options.isSessionActive]);

  const previousSessionActiveRef = useRef(options.isSessionActive);
  useEffect(() => {
    if (!previousSessionActiveRef.current && options.isSessionActive) {
      if (options.userId) {
        const record = readDailyBriefRecord(options.userId, context.accountDate);
        if (record?.status === 'acted' || record?.status === 'dismissed' || record?.status === 'superseded') {
          send({ kind: 'daily_restored', status: record.status });
        } else if (state.daily === 'idle' || state.daily === 'presented') {
          writeDailyBriefRecord(options.userId, context.accountDate, {
            v: 1,
            status: 'superseded',
            snapshotId: record?.snapshotId ?? context.dailyPlan?.snapshotId ?? null,
            actions: record?.actions ?? [],
            ...(record?.coverage ? { coverage: record.coverage } : {}),
            ...(record?.coachNote ? { coachNote: record.coachNote } : {}),
          });
          send({ kind: 'daily_restored', status: 'superseded' });
        }
      }
      send({ kind: 'session_started' });
    }
    previousSessionActiveRef.current = options.isSessionActive;
  }, [
    context.accountDate,
    context.dailyPlan?.snapshotId,
    options.isSessionActive,
    options.userId,
    send,
    state.daily,
  ]);

  const previousPostExamIdRef = useRef(options.postExamId ?? null);
  useEffect(() => {
    const nextExamId = options.postExamId ?? null;
    if (nextExamId && nextExamId !== previousPostExamIdRef.current) {
      send({ kind: 'exam_completed', examId: nextExamId });
    }
    previousPostExamIdRef.current = nextExamId;
  }, [options.postExamId, send]);

  useEffect(() => {
    if (state.pendingAutoReportExamId && !context.isAssistantBusy) {
      send({ kind: 'auto_open_ready', examId: state.pendingAutoReportExamId });
    }
  }, [context.isAssistantBusy, send, state.pendingAutoReportExamId]);

  useEffect(() => {
    if (cards.banner?.type === 'daily_brief' && state.daily === 'idle') {
      send({ kind: 'daily_presented' });
    }
  }, [cards.banner, send, state.daily]);

  // F-08 (§3.12): once a Session Summary or a Welcome back card has actually
  // been shown, the Daily Brief is not shown again that account-local day.
  // Only a rendered banner counts; being eligible does not.
  const supersededBannerKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const banner = cards.banner;
    if (!banner) return;
    if (banner.type !== 'session_summary' && banner.type !== 'welcome_back') return;
    const key = `${options.userId ?? 'anonymous'}:${context.accountDate}:${banner.id}`;
    if (supersededBannerKeyRef.current === key) return;
    supersededBannerKeyRef.current = key;
    if (!options.userId) return;
    const record = readDailyBriefRecord(options.userId, context.accountDate);
    if (record && (record.status === 'acted' || record.status === 'dismissed' || record.status === 'superseded')) {
      // A terminal record already keeps the Brief away; do not downgrade it.
      send({ kind: 'daily_restored', status: record.status });
      return;
    }
    writeDailyBriefRecord(options.userId, context.accountDate, {
      v: 1,
      status: 'superseded',
      snapshotId: record?.snapshotId ?? context.dailyPlan?.snapshotId ?? null,
      actions: record?.actions ?? [],
      ...(record?.coverage ? { coverage: record.coverage } : {}),
      ...(record?.coachNote ? { coachNote: record.coachNote } : {}),
    });
    send({ kind: 'banner_shown', card: banner.type });
  }, [cards.banner, context.accountDate, context.dailyPlan?.snapshotId, options.userId, send]);

  return { cards, state, send, context };
}
