// F-17 PLAN-REC-01 PR-F: owner-scoped snapshot and event persistence with the
// dedupe rules from plan section 4.6. No service-role client is used here.

import { localDate } from '../time';
import type { RecommendationEventName, RecommendationPlan } from '../types';
import {
  RecommendationQueryFailure,
  insertRow,
  loadRow,
  loadRows,
  type RecommendationDb,
  type RecommendationRow,
} from './supabase';

const PERSISTED_TRIGGERS = [
  'onboarding',
  'daily_first_open',
  'session_end',
  'mock_exam_complete',
  'profile_change',
] as const;

export const RECOMMENDATION_EVENTS: readonly RecommendationEventName[] = [
  'shown', 'accepted', 'dismissed', 'overridden', 'completed',
];

export const RECOMMENDATION_SURFACES = [
  'onboarding', 'next_step_card', 'right_panel', 'exam_review', 'mode_gate', 'welcome_banner',
] as const;

export interface HistoryPoint {
  createdAt: string;
  stage: string;
  readiness: number | null;
  readinessLow: number | null;
  readinessHigh: number | null;
  coverage: number;
  masteredItems: number;
  poolSize: number;
  testVersion: string;
  trigger: string;
}

export interface RecommendationEventInput {
  snapshotId: string;
  actionId: string;
  event: RecommendationEventName;
  surface: string;
}

export class RecommendationRequestError extends Error {
  public readonly code = 'INVALID_REQUEST';

  constructor(message: string) {
    super(message);
    this.name = 'RecommendationRequestError';
  }
}

export class RecommendationServiceError extends Error {
  public readonly code = 'DOWNSTREAM_FAILURE';

  constructor(message: string) {
    super(message);
    this.name = 'RecommendationServiceError';
  }
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isRecord(value: unknown): value is RecommendationRow {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asTimestamp(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  return Number.isFinite(Date.parse(value)) ? value : null;
}

async function latestRow(
  db: RecommendationDb,
  table: 'learner_progress_snapshots' | 'mock_exams' | 'sessions',
  columns: string,
  eqFilters: Array<[string, string]>,
  orderColumn: string,
): Promise<RecommendationRow | null> {
  let query = db.from(table).select(columns);
  for (const [column, value] of eqFilters) query = query.eq(column, value);
  return loadRow(query.order(orderColumn, { ascending: false }).limit(1), `${table}_dedupe_read_failed`);
}

async function shouldPersist(
  db: RecommendationDb,
  userId: string,
  trigger: string,
  plan: RecommendationPlan,
  accountTimezone: string,
): Promise<boolean> {
  if (trigger === 'onboarding' || trigger === 'profile_change') return true;

  if (trigger === 'mock_exam_complete') {
    const exam = await latestRow(db, 'mock_exams', 'completed_at', [
      ['user_id', userId], ['status', 'completed'],
    ], 'completed_at');
    const snapshot = await latestRow(db, 'learner_progress_snapshots', 'created_at', [
      ['user_id', userId], ['trigger', trigger],
    ], 'created_at');
    const examAt = asTimestamp(exam?.completed_at);
    const snapshotAt = asTimestamp(snapshot?.created_at);
    return !examAt || !snapshotAt || Date.parse(snapshotAt) < Date.parse(examAt);
  }

  if (trigger === 'session_end') {
    const snapshot = await latestRow(db, 'learner_progress_snapshots', 'created_at', [
      ['user_id', userId], ['trigger', trigger],
    ], 'created_at');
    const session = await latestRow(db, 'sessions', 'ended_at', [
      ['user_id', userId],
    ], 'ended_at');
    const snapshotAt = asTimestamp(snapshot?.created_at);
    const sessionAt = asTimestamp(session?.ended_at);
    return !snapshotAt || !sessionAt || Date.parse(snapshotAt) < Date.parse(sessionAt);
  }

  if (trigger === 'daily_first_open') {
    const snapshot = await latestRow(db, 'learner_progress_snapshots', 'created_at', [
      ['user_id', userId], ['trigger', trigger],
    ], 'created_at');
    const snapshotAt = asTimestamp(snapshot?.created_at);
    return !snapshotAt
      || localDate(snapshotAt, accountTimezone) !== localDate(plan.generatedAt, accountTimezone);
  }

  return false;
}

function planContainsAction(planValue: unknown, actionId: string): boolean {
  if (!isRecord(planValue)) return false;
  const primary = isRecord(planValue.primary) ? planValue.primary : null;
  const secondary = Array.isArray(planValue.secondary) ? planValue.secondary : [];
  return [primary, ...secondary].some((action) => isRecord(action) && action.id === actionId);
}

export async function persistPlanSnapshot(
  db: RecommendationDb,
  userId: string,
  plan: RecommendationPlan,
  trigger: string | undefined,
  accountTimezone: string,
): Promise<string | null> {
  if (!trigger || !(PERSISTED_TRIGGERS as readonly string[]).includes(trigger)) return null;
  if (!await shouldPersist(db, userId, trigger, plan, accountTimezone)) return null;

  const row: RecommendationRow = {
    user_id: userId,
    engine_version: plan.engineVersion,
    trigger,
    test_version: plan.examFormat.testVersion,
    pool_kind: plan.examFormat.poolKind,
    stage: plan.stage.id,
    readiness: plan.readiness.probability,
    readiness_low: plan.readiness.low,
    readiness_high: plan.readiness.high,
    coverage: plan.coverage.seen / Math.max(plan.coverage.poolSize, 1),
    mastered_items: plan.coverage.mastered,
    pool_size: plan.coverage.poolSize,
    primary_action_type: plan.primary.type,
    plan: plan as unknown as RecommendationRow,
  };

  const inserted = await insertRow(
    db.from('learner_progress_snapshots').insert(row).select('id'),
    'snapshot_insert_failed',
  );
  const id = asString(inserted?.id);
  if (!id) throw new RecommendationServiceError('Snapshot was not persisted.');
  return id;
}

export async function recordRecommendationEvent(
  db: RecommendationDb,
  userId: string,
  input: RecommendationEventInput,
): Promise<{ recorded: true }> {
  if (!asString(input.snapshotId) || !asString(input.actionId)) {
    throw new RecommendationRequestError('A snapshotId and actionId are required.');
  }
  if (!RECOMMENDATION_EVENTS.includes(input.event)) {
    throw new RecommendationRequestError('Unsupported recommendation event.');
  }
  if (!(RECOMMENDATION_SURFACES as readonly string[]).includes(input.surface)) {
    throw new RecommendationRequestError('Unsupported recommendation surface.');
  }

  const snapshot = await loadRow(
    db.from('learner_progress_snapshots')
      .select('id,plan')
      .eq('id', input.snapshotId)
      .eq('user_id', userId),
    'snapshot_read_failed',
  );
  if (!snapshot) throw new RecommendationRequestError('Unknown snapshotId.');
  if (!planContainsAction(snapshot.plan, input.actionId)) {
    throw new RecommendationRequestError('Unknown actionId.');
  }

  try {
    await insertRow(
      db.from('recommendation_events').insert({
        user_id: userId,
        snapshot_id: input.snapshotId,
        action_id: input.actionId,
        action_type: input.actionId.split(':')[0],
        event: input.event,
        surface: input.surface,
      }).select('id'),
      'event_insert_failed',
    );
  } catch (error) {
    if (error instanceof RecommendationQueryFailure && error.code === '23505') {
      return { recorded: true };
    }
    throw error;
  }
  return { recorded: true };
}

export async function loadRecommendationHistory(
  db: RecommendationDb,
  userId: string,
  limit: number,
): Promise<{ points: HistoryPoint[] }> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 365) {
    throw new RecommendationRequestError('History limit must be between 1 and 365.');
  }

  const rows = await loadRows(
    db.from('learner_progress_snapshots')
      .select('created_at,stage,readiness,readiness_low,readiness_high,coverage,mastered_items,pool_size,test_version,trigger')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit),
    'history_read_failed',
  );

  const points: HistoryPoint[] = [];
  for (const row of rows) {
    const createdAt = asTimestamp(row.created_at);
    const stage = asString(row.stage);
    const coverage = asNumber(row.coverage);
    const masteredItems = asNumber(row.mastered_items);
    const poolSize = asNumber(row.pool_size);
    const testVersion = asString(row.test_version);
    const trigger = asString(row.trigger);
    if (!createdAt || !stage || coverage === null || masteredItems === null
      || poolSize === null || !testVersion || !trigger) continue;
    points.push({
      createdAt,
      stage,
      readiness: asNumber(row.readiness),
      readinessLow: asNumber(row.readiness_low),
      readinessHigh: asNumber(row.readiness_high),
      coverage,
      masteredItems,
      poolSize,
      testVersion,
      trigger,
    });
  }
  return { points };
}
