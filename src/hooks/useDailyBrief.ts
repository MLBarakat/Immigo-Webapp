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
import type { DailyBriefPayload, DailyBriefReportSnapshot, DailyBriefYesterday } from '../utils/cards/cardTypes';
import type { ReportFactsV1 } from '../types/reportFacts';
import type { RecommendationMessageAction } from '../context/conversationContextTypes';

interface UseDailyBriefOptions {
  userId: string | null;
  accountDate: string;
  accountTimezone: string;
  apiClient: ApiClient | null;
  planResponse: RecommendationPlanResponse | null;
  weeklyTarget?: number | null;
  testVersion?: '2008' | '2020' | null;
  eligibleToPresent: boolean;
  records?: ProgressReportRecord[];
  recordRecommendationEvent: (
    action: RecommendationMessageAction,
    event: 'shown' | 'accepted' | 'dismissed' | 'overridden' | 'completed',
    surface: 'next_step_card' | 'right_panel' | 'welcome_banner' | 'exam_review',
  ) => Promise<void>;
}

interface ProgressReportRecord {
  id: string;
  date: string;
  report_markdown: string;
  updated_at?: string;
  report_facts?: ReportFactsV1 | null;
}

/** Previous account-local day as YYYY-MM-DD, in the account timezone. */
function previousAccountDate(accountDate: string, accountTimezone: string): string {
  const [year, month, day] = accountDate.split('-').map(Number);
  const previous = new Date(year, month - 1, day);
  previous.setDate(previous.getDate() - 1);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: accountTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(previous);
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
  testVersion,
  eligibleToPresent,
  records = [],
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

  // Categories come from the server plan (B2). Strong = mastered + solid;
  // seen is the pool of graded items; coverage is labeled "seen", never mastery.
  const planCategories = useMemo(() => {
    if (!planResponse?.plan.progress?.categories) return null;
    return planResponse.plan.progress.categories;
  }, [planResponse]);

  const categoryStats = useMemo(() => {
    if (!planCategories) return null;
    let strong = 0;
    let seen = 0;
    let poolSize = 0;
    let dueCount = 0;
    for (const category of planCategories) {
      strong += category.statusCounts.mastered + category.statusCounts.solid;
      seen += category.seen;
      poolSize += category.poolSize;
      dueCount += category.dueCount;
    }
    return { strong, seen, poolSize, dueCount };
  }, [planCategories]);

  // Focus today: up to two weakest categories that have evidence (seen > 0),
  // ordered by lowest strong share.
  const focusToday = useMemo(() => {
    if (!planCategories) return null;
    const withEvidence = planCategories.filter(category => category.seen > 0);
    if (withEvidence.length === 0) return null;
    return withEvidence
      .sort(
        (a, b) =>
          (a.statusCounts.mastered + a.statusCounts.solid) / a.seen -
          (b.statusCounts.mastered + b.statusCounts.solid) / b.seen,
      )
      .slice(0, 2);
  }, [planCategories]);

  // Yesterday's report: most recent report before today's account-local date.
  const yesterdayReport = useMemo<DailyBriefReportSnapshot | null>(() => {
    const prior = records
      .filter(report => report.date < accountDate)
      .sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : 0));
    if (prior.length === 0) return null;
    return { id: prior[0].id, date: prior[0].date };
  }, [records, accountDate]);

  // Yesterday strip: derived from the previous account-local day's report facts.
  const yesterday = useMemo<DailyBriefYesterday | null>(() => {
    const prior = records
      .filter(report => report.date < accountDate)
      .sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : 0));
    if (prior.length === 0) return null;
    const facts = prior[0].report_facts;
    if (!facts) return null;
    const key = previousAccountDate(accountDate, accountTimezone);
    const day = facts.last14Days.find(entry => entry.date === key);
    if (!day) return null;
    const answered = (day.correct ?? 0) + (day.partial ?? 0) + (day.incorrect ?? 0);
    if (answered === 0) return null;
    return {
      kind: 'practice',
      answered,
      correct: day.correct ?? 0,
      strongArea: null,
      strongDelta: null,
    };
  }, [records, accountDate, accountTimezone]);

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
      ...(planCategories
        ? {
            categories: planCategories.map(category => ({
              categoryId: category.categoryId,
              title: category.title,
              poolSize: category.poolSize,
              seen: category.seen,
              statusCounts: category.statusCounts,
              dueCount: category.dueCount,
            })),
          }
        : {}),
      ...(weeklyProgress && weeklyTarget ? { weeklyProgress, weeklyTarget } : {}),
      ...(activeRecord?.coachNote ? { coachNote: activeRecord.coachNote } : {}),
      ...(categoryStats ? { strong: categoryStats.strong, seen: categoryStats.seen, poolSize: categoryStats.poolSize, dueCount: categoryStats.dueCount } : {}),
      ...(focusToday ? { focusToday: focusToday.map(category => ({ categoryId: category.categoryId, title: category.title, poolSize: category.poolSize, seen: category.seen, statusCounts: category.statusCounts, dueCount: category.dueCount })) } : {}),
      ...(yesterdayReport ? { yesterdayReport } : {}),
      ...(yesterday ? { yesterday } : {}),
      ...(planResponse?.comeBack ? { comeBack: planResponse.comeBack } : {}),
      degraded: planResponse?.plan.degraded ?? false,
    };
  }, [
    actions,
    activeRecord,
    engineMode,
    planCategories,
    planResponse,
    snapshotId,
    weeklyProgress,
    weeklyTarget,
    categoryStats,
    focusToday,
    yesterdayReport,
    yesterday,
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
    void fetchWeeklyProgressStats(userId, accountTimezone, undefined, testVersion)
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
    testVersion,
  ]);

  return { payload, record: activeRecord, markPresented, markActed, dismiss, recordShown };
}
