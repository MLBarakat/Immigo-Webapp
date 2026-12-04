import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { analytics } from '../analytics';
import { fetchWeeklyProgressStats } from '../services/liveProgressService';
import type { LiveSessionStats } from '../services/liveProgressService';
import type {
  ApiClient,
  RecommendationActionView,
  RecommendationPlanResponse,
} from '../services/apiClient';
import { logger } from '../logger';
import { buildRecommendedActions, toRecommendationMessageAction } from '../utils/recommendationActions';
import {
  dailyBriefStorageKey,
  readDailyBriefRecord,
  writeDailyBriefRecord,
} from '../utils/cards/dailyBriefState';
import type { DailyBriefRecord } from '../utils/cards/dailyBriefState';
import type { DailyBriefPayload } from '../utils/cards/cardTypes';
import type { RecommendationMessageAction } from '../context/conversationContextTypes';

interface UseDailyBriefOptions {
  userId: string | null;
  accountDate: string;
  accountTimezone: string;
  apiClient: ApiClient | null;
  planResponse: RecommendationPlanResponse | null;
  weeklyTarget?: number | null;
  eligibleToPresent: boolean;
  recordRecommendationEvent: (
    action: RecommendationMessageAction,
    event: 'shown' | 'accepted' | 'dismissed' | 'overridden' | 'completed',
    surface: 'next_step_card' | 'right_panel' | 'welcome_banner' | 'exam_review',
  ) => Promise<void>;
}

function serverActions(response: RecommendationPlanResponse | null): RecommendationActionView[] {
  if (!response || response.engineMode !== 'on') return [];
  const actions = buildRecommendedActions(response, key => key);
  if (!actions.length) return [];
  return [response.plan.primary, ...(response.plan.secondary[0] ? [response.plan.secondary[0]] : [])];
}

function actionsForCard(
  actions: RecommendationActionView[],
  snapshotId: string | null,
  translate: (key: string) => string,
): RecommendationMessageAction[] {
  return actions.map((action, index) => toRecommendationMessageAction(
    action,
    snapshotId,
    index === 0 ? 'primary' : 'secondary',
    translate,
  ));
}

export function useDailyBrief({
  userId,
  accountDate,
  accountTimezone,
  apiClient,
  planResponse,
  weeklyTarget,
  eligibleToPresent,
  recordRecommendationEvent,
}: UseDailyBriefOptions) {
  const { t } = useTranslation('conversation');
  const key = userId ? dailyBriefStorageKey(userId, accountDate) : '';
  const [recordState, setRecordState] = useState(() => ({
    key,
    record: userId ? readDailyBriefRecord(userId, accountDate) : null,
  }));
  const [weeklyProgressState, setWeeklyProgressState] = useState<{
    key: string;
    progress: LiveSessionStats | null;
  }>({ key, progress: null });
  const coachNoteRequestRef = useRef<string | null>(null);
  const weeklyRequestRef = useRef<string | null>(null);
  const shownSnapshotsRef = useRef<Set<string>>(new Set());
  const activeRecord = recordState.key === key
    ? recordState.record
    : userId ? readDailyBriefRecord(userId, accountDate) : null;
  const weeklyProgress = weeklyProgressState.key === key
    ? weeklyProgressState.progress
    : null;

  useEffect(() => {
    coachNoteRequestRef.current = null;
    weeklyRequestRef.current = null;
  }, [accountDate, key, userId]);

  const storedActions = useMemo(() => {
    if (activeRecord?.status === 'presented' && activeRecord.actions.length > 0) {
      return activeRecord.actions;
    }
    return serverActions(planResponse);
  }, [activeRecord, planResponse]);
  const snapshotId = activeRecord?.snapshotId ?? planResponse?.snapshotId ?? null;
  const actions = useMemo(() => actionsForCard(storedActions, snapshotId, key => t(key)), [
    snapshotId,
    storedActions,
    t,
  ]);
  const engineMode = planResponse?.engineMode
    ?? (activeRecord?.actions.length ? 'on' : activeRecord?.coachNote ? 'off' : null);
  const payload = useMemo<DailyBriefPayload | null>(() => {
    if (!engineMode) return null;
    if (engineMode === 'on' && !actions.length) return null;
    return {
      snapshotId,
      engineMode,
      actions,
      ...(activeRecord?.coverage ?? planResponse?.plan.progress?.coverage
        ? { coverage: activeRecord?.coverage ?? planResponse?.plan.progress?.coverage }
        : {}),
      ...(weeklyProgress && weeklyTarget ? { weeklyProgress, weeklyTarget } : {}),
      ...(activeRecord?.coachNote ? { coachNote: activeRecord.coachNote } : {}),
      degraded: planResponse?.plan.degraded ?? false,
    };
  }, [
    actions,
    activeRecord,
    engineMode,
    planResponse,
    snapshotId,
    weeklyProgress,
    weeklyTarget,
  ]);

  const updateRecord = useCallback((next: DailyBriefRecord) => {
    if (!userId) return;
    writeDailyBriefRecord(userId, accountDate, next);
    setRecordState({ key, record: readDailyBriefRecord(userId, accountDate) });
  }, [accountDate, key, userId]);

  const currentRecord = activeRecord;
  const canPresent = eligibleToPresent
    && (!activeRecord || activeRecord.status === 'presented');
  const recordBase = useCallback((): DailyBriefRecord => ({
    v: 1,
    status: currentRecord?.status ?? 'presented',
    snapshotId,
    actions: storedActions,
    ...(currentRecord?.coverage ?? planResponse?.plan.progress?.coverage
      ? { coverage: currentRecord?.coverage ?? planResponse?.plan.progress?.coverage }
      : {}),
    ...(currentRecord?.coachNote ? { coachNote: currentRecord.coachNote } : {}),
  }), [currentRecord, planResponse, snapshotId, storedActions]);

  const markPresented = useCallback(() => {
    if (!userId || !payload || currentRecord?.status === 'presented') return;
    updateRecord({ ...recordBase(), status: 'presented' });
  }, [currentRecord?.status, payload, recordBase, updateRecord, userId]);

  const markActed = useCallback(() => {
    if (!userId) return;
    updateRecord({ ...recordBase(), status: 'acted' });
  }, [recordBase, updateRecord, userId]);

  const dismiss = useCallback(async () => {
    const primary = actions[0];
    if (userId) {
      updateRecord({ ...recordBase(), status: 'dismissed' });
      analytics.track('card_dismissed', { card_type: 'daily_brief' });
    }
    if (primary) await recordRecommendationEvent(primary, 'dismissed', 'welcome_banner');
  }, [actions, recordBase, recordRecommendationEvent, updateRecord, userId]);

  const recordShown = useCallback(async () => {
    const primary = actions[0];
    if (!primary || !snapshotId) {
      if (userId) logger.info('Daily Brief shown without a persisted recommendation snapshot.');
      return;
    }
    const shownKey = `recommendation-shown:${snapshotId}`;
    if (shownSnapshotsRef.current.has(shownKey)) return;
    shownSnapshotsRef.current.add(shownKey);
    let alreadyShown = false;
    try {
      alreadyShown = localStorage.getItem(shownKey) === 'done';
    } catch {
      // The in-memory set still prevents duplicate events during this load.
    }
    if (alreadyShown) return;
    await recordRecommendationEvent(primary, 'shown', 'welcome_banner');
    try {
      localStorage.setItem(shownKey, 'done');
    } catch {
      // Best effort only; the in-memory set remains authoritative for this load.
    }
    analytics.track('card_shown', { card_type: 'daily_brief', slot: 'banner' });
  }, [actions, recordRecommendationEvent, snapshotId, userId]);

  useEffect(() => {
    if (
      !userId
      || !apiClient
      || !canPresent
      || (!planResponse && !activeRecord)
      || !engineMode
      || (engineMode === 'on' && actions.length === 0)
    ) return;
    if (activeRecord?.coachNote !== undefined) return;
    const requestKey = `${userId}:${accountDate}`;
    if (coachNoteRequestRef.current === requestKey) return;
    coachNoteRequestRef.current = requestKey;
    void apiClient.fetchWelcomeBanner({ localDate: accountDate })
      .then(({ message }) => {
        const base = recordBase();
        updateRecord({ ...base, coachNote: message });
      })
      .catch((error: unknown) => {
        logger.error('Daily Brief coach note fetch failed (non-fatal).', undefined, {
          error: error instanceof Error ? error.message : String(error),
        });
      });
  }, [
    accountDate,
    activeRecord?.coachNote,
    activeRecord,
    apiClient,
    canPresent,
    actions.length,
    engineMode,
    planResponse,
    recordBase,
    updateRecord,
    userId,
  ]);

  useEffect(() => {
    if (
      !userId
      || !canPresent
      || !payload
      || (!planResponse && !activeRecord)
      || !weeklyTarget
      || weeklyTarget <= 0
    ) return;
    const requestKey = `${userId}:${accountDate}`;
    if (weeklyRequestRef.current === requestKey) return;
    weeklyRequestRef.current = requestKey;
    void fetchWeeklyProgressStats(userId, accountTimezone)
      .then(progress => setWeeklyProgressState({ key, progress }))
      .catch((error: unknown) => {
        logger.warn('Daily Brief weekly progress is unavailable.', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
  }, [
    accountDate,
    accountTimezone,
    activeRecord,
    canPresent,
    key,
    payload,
    planResponse,
    userId,
    weeklyTarget,
  ]);

  return { payload, record: activeRecord, markPresented, markActed, dismiss, recordShown };
}
