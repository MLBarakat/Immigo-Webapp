// F-17 PLAN-REC-01 PR-F: loads the deterministic engine input from a
// caller-scoped Supabase client. Every query failure degrades the snapshot
// instead of throwing; the engine can still answer with a degraded plan.

import { ENGLISH_WINDOW, MAX_EVIDENCE_ROWS } from '../params';
import { resolveTestVersion } from '../pool';
import { localDate } from '../time';
import type {
  ActivityRecord,
  ActivitySetReason,
  AgeResidencyException,
  EnglishAnswer,
  GradedAnswer,
  InterviewTimeframe,
  LearnerProfile,
  LearnerSettings,
  LearnerSnapshot,
  LearningMotivation,
  MockExam,
  N400FilingWindow,
  OnboardingStatus,
  RecommendationEvent,
  RecommendationEventName,
  SelfRatedCivics,
  SessionRecord,
  SimulationMode,
  SpokenEnglishLevel,
  TestVersion,
  Verdict,
} from '../types';
import {
  loadRow,
  loadRows,
  type RecommendationDb,
  type RecommendationRow,
} from './supabase';

const ACTIVITY_SET_REASONS = [
  'weekly_share',
  'time_cap',
  'pool_limit',
  'warmup',
  'new_learner',
  'struggling',
  'early_exits',
  'short_habit',
  'final_week',
  'bonus',
  'fatigue_end',
] as const satisfies readonly ActivitySetReason[];

const RECENT_EVENT_DAYS = 14;
const SESSION_LIMIT = 60;
const ACTIVITY_LIMIT = 20;
const MOCK_EXAM_LIMIT = 200;
const RECENT_EVENT_LIMIT = 500;

export interface BuildSnapshotOptions {
  trigger?: string;
  testVersionOverride?: TestVersion;
}

interface Section<T> {
  rows: T[];
  degraded: boolean;
}

function isRecord(value: unknown): value is RecommendationRow {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asEnum<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === 'string' && allowed.includes(value as T) ? value as T : null;
}

function asVerdict(value: unknown): Verdict | null {
  if (value === 'uncertain') return 'partial';
  return asEnum(value, ['correct', 'partial', 'incorrect'] as const);
}

function asMode(value: unknown): SimulationMode | null {
  return asEnum(value, ['standard', 'practice', 'study'] as const);
}

function asTestVersion(value: unknown): TestVersion | null {
  return asEnum(value, ['2008', '2020'] as const);
}

function safeTimeZone(value: unknown): string {
  const candidate = asString(value) ?? 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

async function readRows(
  query: Parameters<typeof loadRows>[0],
  reason: string,
): Promise<Section<RecommendationRow>> {
  try {
    return { rows: await loadRows(query, reason), degraded: false };
  } catch {
    return { rows: [], degraded: true };
  }
}

async function readRow(
  query: Parameters<typeof loadRow>[0],
  reason: string,
): Promise<{ row: RecommendationRow | null; degraded: boolean }> {
  try {
    return { row: await loadRow(query, reason), degraded: false };
  } catch {
    return { row: null, degraded: true };
  }
}

function parseProfile(row: RecommendationRow | null): LearnerProfile {
  return {
    learningMotivation: asEnum(row?.learning_motivation, [
      'pass_interview', 'learn_civics', 'practice_english', 'build_confidence',
    ] as const) as LearningMotivation | null,
    interviewTimeframe: asEnum(row?.interview_timeframe, [
      'within_1_month', 'one_to_three_months', 'over_3_months', 'awaiting_notice',
    ] as const) as InterviewTimeframe | null,
    selfRatedCivics: asEnum(row?.self_rated_civics, [
      'almost_none', 'some', 'most', 'nearly_all',
    ] as const) as SelfRatedCivics | null,
    spokenEnglishLevel: asEnum(row?.spoken_english_level, [
      'just_starting', 'slow_simple', 'conversational', 'fluent',
    ] as const) as SpokenEnglishLevel | null,
    n400FilingWindow: asEnum(row?.n400_filing_window, [
      'before_2025_10_20', 'on_or_after_2025_10_20', 'not_filed', 'unsure',
    ] as const) as N400FilingWindow | null,
    ageResidencyException: asEnum(row?.age_residency_exception, [
      'none', 'exception_50_20', 'exception_55_15', 'special_65_20',
    ] as const) as AgeResidencyException | null,
    learningProfileUpdatedAt: asString(row?.learning_profile_updated_at),
    onboardingStatus: asEnum(row?.onboarding_status, [
      'not_started', 'in_progress', 'completed', 'skipped',
    ] as const) as OnboardingStatus | null,
    preferredMode: asMode(row?.preferred_mode),
  };
}

function parseSettings(row: RecommendationRow | null): LearnerSettings {
  const weeklyTarget = asNumber(row?.weekly_graded_answer_target);
  return {
    questionBankTestVersion: asTestVersion(row?.question_bank_test_version),
    settingsUpdatedAt: asString(row?.updated_at),
    includeEnglishSimulation: asBoolean(row?.include_english_simulation),
    locationState: asString(row?.location_state),
    learningGoal: asString(row?.learning_goal),
    weeklyTarget: weeklyTarget !== null && weeklyTarget > 0 ? weeklyTarget : null,
  };
}

function parseGradedAnswers(rows: RecommendationRow[]): GradedAnswer[] {
  const answers: GradedAnswer[] = [];
  for (const row of rows) {
    const itemId = asString(row.item_id);
    const createdAt = asString(row.created_at);
    const verdict = asVerdict(row.verdict);
    const simulationMode = asMode(row.simulation_mode);
    const testVersion = asTestVersion(row.test_version);
    if (!itemId || !createdAt || !verdict || !simulationMode || !testVersion) continue;
    const attemptNumber = asNumber(row.attempt_number);
    answers.push({
      itemId,
      createdAt,
      verdict,
      simulationMode,
      testVersion,
      usedHint: asBoolean(row.used_hint) === true,
      attemptNumber: attemptNumber !== null && Number.isInteger(attemptNumber) ? attemptNumber : null,
      inputMethod: asString(row.input_method),
      reasked: asBoolean(row.reasked),
      sessionId: asString(row.session_id),
      activityId: asString(row.activity_id),
    });
  }
  return answers;
}

function parseMockExams(rows: RecommendationRow[]): MockExam[] {
  const exams: MockExam[] = [];
  for (const row of rows) {
    const id = asString(row.id);
    const status = asEnum(row.status, ['completed', 'in_progress'] as const);
    const createdAt = asString(row.created_at);
    if (!id || !status || !createdAt) continue;
    const questionIds = Array.isArray(row.question_ids)
      ? row.question_ids.filter((item): item is string => typeof item === 'string')
      : [];
    exams.push({
      id,
      status,
      correctCount: asNumber(row.correct_count),
      incorrectCount: asNumber(row.incorrect_count),
      questionIds,
      currentIndex: asNumber(row.current_index),
      includeEnglishSimulation: asBoolean(row.include_english_simulation),
      readingPassed: asBoolean(row.reading_passed),
      writingPassed: asBoolean(row.writing_passed),
      reviewDecision: asString(row.review_decision),
      completedAt: asString(row.completed_at),
      createdAt,
    });
  }
  return exams;
}

function parseEnglishAnswers(rows: RecommendationRow[]): EnglishAnswer[] {
  const answers: EnglishAnswer[] = [];
  for (const row of rows) {
    const section = asEnum(row.section, ['reading', 'writing'] as const);
    const verdict = asVerdict(row.verdict);
    const createdAt = asString(row.created_at);
    if (!section || !verdict || !createdAt) continue;
    answers.push({ section, verdict, createdAt });
  }
  return answers;
}

function parseSessions(rows: RecommendationRow[], timeZone: string): SessionRecord[] {
  const sessions: SessionRecord[] = [];
  for (const row of rows) {
    const id = asString(row.id);
    const startedAt = asString(row.started_at);
    if (!id || !startedAt) continue;
    sessions.push({
      id,
      localDate: asString(row.local_date) ?? localDate(startedAt, timeZone),
      currentMode: asMode(row.current_mode),
      startedAt,
      endedAt: asString(row.ended_at),
    });
  }
  return sessions.reverse();
}

function parseActivities(
  rows: RecommendationRow[],
  answeredByActivity: Map<string, number>,
): ActivityRecord[] {
  const activities: ActivityRecord[] = [];
  for (const row of rows) {
    const id = asString(row.id);
    const mode = asMode(row.mode);
    const startedAt = asString(row.started_at);
    if (!id || !mode || !startedAt) continue;
    activities.push({
      id,
      mode,
      startedAt,
      lastActivityAt: asString(row.last_activity_at),
      endedAt: asString(row.ended_at),
      outcome: asEnum(row.outcome, ['completed', 'exited', 'interrupted'] as const),
      setSize: asNumber(row.set_size),
      setReason: asEnum(row.set_reason, ACTIVITY_SET_REASONS),
      answeredCount: answeredByActivity.get(id) ?? 0,
    });
  }
  return activities;
}

function planPrimaryMode(value: unknown): SimulationMode | null {
  if (!isRecord(value)) return null;
  const primary = value.primary;
  if (!isRecord(primary)) return null;
  if (!isRecord(primary.params)) return null;
  return asMode(primary.params.mode);
}

function parsePreviousSnapshot(row: RecommendationRow | null) {
  if (!row) return null;
  const stage = asEnum(row.stage, [
    'profile_only', 'foundation', 'building', 'rehearsing', 'ready',
  ] as const);
  const createdAt = asString(row.created_at);
  if (!stage || !createdAt) return null;
  return {
    stage,
    createdAt,
    primaryMode: planPrimaryMode(row.plan),
    readiness: asNumber(row.readiness),
  };
}

function parseRecentEvents(rows: RecommendationRow[]): RecommendationEvent[] {
  const events: RecommendationEvent[] = [];
  for (const row of rows) {
    const actionId = asString(row.action_id);
    const actionType = asString(row.action_type);
    const event = asEnum(row.event, [
      'shown', 'accepted', 'dismissed', 'overridden', 'completed',
    ] as const) as RecommendationEventName | null;
    const surface = asString(row.surface);
    const createdAt = asString(row.created_at);
    if (!actionId || !actionType || !event || !surface || !createdAt) continue;
    events.push({
      actionId,
      actionType,
      event,
      surface,
      createdAt,
      snapshotId: asString(row.snapshot_id),
    });
  }
  return events;
}

export function createEmptyLearnerSnapshot(userId: string, now: string): LearnerSnapshot {
  return {
    userId,
    now,
    accountTimezone: 'UTC',
    localDate: localDate(now, 'UTC'),
    profile: {
      learningMotivation: null,
      interviewTimeframe: null,
      selfRatedCivics: null,
      spokenEnglishLevel: null,
      n400FilingWindow: null,
      ageResidencyException: null,
      learningProfileUpdatedAt: null,
      onboardingStatus: null,
      preferredMode: null,
    },
    settings: {
      questionBankTestVersion: null,
      settingsUpdatedAt: null,
      includeEnglishSimulation: null,
      locationState: null,
      learningGoal: null,
      weeklyTarget: null,
    },
    gradedAnswers: [],
    mockExams: [],
    englishAnswers: [],
    sessions: [],
    activities: [],
    previousSnapshot: null,
    recentEvents: [],
    degradedReasons: [],
  };
}

export async function buildLearnerSnapshot(
  db: RecommendationDb,
  userId: string,
  now: string,
  options: BuildSnapshotOptions = {},
): Promise<LearnerSnapshot> {
  const degradedReasons: string[] = [];
  const settingsResult = await readRow(
    db.from('user_settings').select('*').eq('user_id', userId),
    'user_settings_read_failed',
  );
  if (settingsResult.degraded) degradedReasons.push('user_settings_read_failed');

  const profile = parseProfile(settingsResult.row);
  const settings = parseSettings(settingsResult.row);
  const accountTimezone = safeTimeZone(settingsResult.row?.account_timezone);
  const base: LearnerSnapshot = {
    ...createEmptyLearnerSnapshot(userId, now),
    accountTimezone,
    localDate: localDate(now, accountTimezone),
    profile,
    settings,
  };
  const testVersion = options.testVersionOverride ?? resolveTestVersion(base);

  const [answers, exams, englishReading, englishWriting, sessions, activities, previous, events] = await Promise.all([
    readRows(
      db.from('graded_answers')
        .select('item_id,verdict,simulation_mode,test_version,used_hint,attempt_number,input_method,reasked,session_id,activity_id,created_at')
        .eq('user_id', userId)
        .eq('test_version', testVersion)
        .order('created_at', { ascending: true })
        .limit(MAX_EVIDENCE_ROWS),
      'graded_answers_read_failed',
    ),
    readRows(
      db.from('mock_exams')
        .select('id,status,correct_count,incorrect_count,question_ids,current_index,include_english_simulation,reading_passed,writing_passed,review_decision,completed_at,created_at')
        .eq('user_id', userId)
        .eq('test_version', testVersion)
        .order('created_at', { ascending: false })
        .limit(MOCK_EXAM_LIMIT),
      'mock_exams_read_failed',
    ),
    readRows(
      db.from('mock_exam_english_answers')
        .select('section,verdict,created_at')
        .eq('user_id', userId)
        .eq('section', 'reading')
        .order('created_at', { ascending: false })
        .limit(ENGLISH_WINDOW),
      'english_reading_read_failed',
    ),
    readRows(
      db.from('mock_exam_english_answers')
        .select('section,verdict,created_at')
        .eq('user_id', userId)
        .eq('section', 'writing')
        .order('created_at', { ascending: false })
        .limit(ENGLISH_WINDOW),
      'english_writing_read_failed',
    ),
    readRows(
      db.from('sessions')
        .select('id,local_date,current_mode,started_at,ended_at')
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .limit(SESSION_LIMIT),
      'sessions_read_failed',
    ),
    readRows(
      // M-4 adds set_size/set_reason; both feed the frozen set plan the
      // next-set options and come-back hook calculate from.
      db.from('learning_activities')
        .select('id,mode,started_at,last_activity_at,ended_at,outcome,set_size,set_reason,created_at')
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .limit(ACTIVITY_LIMIT),
      'learning_activities_read_failed',
    ),
    readRow(
      db.from('learner_progress_snapshots')
        .select('stage,created_at,plan,readiness')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1),
      'previous_snapshot_read_failed',
    ),
    readRows(
      db.from('recommendation_events')
        .select('action_id,action_type,event,surface,created_at,snapshot_id')
        .eq('user_id', userId)
        .gte('created_at', new Date(Date.parse(now) - RECENT_EVENT_DAYS * 24 * 60 * 60 * 1000).toISOString())
        .order('created_at', { ascending: false })
        .limit(RECENT_EVENT_LIMIT),
      'recent_events_read_failed',
    ),
  ]);

  const sectionResults = [answers, exams, englishReading, englishWriting, sessions, activities, events];
  for (const [index, section] of sectionResults.entries()) {
    if (section.degraded) {
      degradedReasons.push([
        'graded_answers_read_failed',
        'mock_exams_read_failed',
        'english_reading_read_failed',
        'english_writing_read_failed',
        'sessions_read_failed',
        'learning_activities_read_failed',
        'recent_events_read_failed',
      ][index]);
    }
  }
  if (previous.degraded) degradedReasons.push('previous_snapshot_read_failed');

  const activityIds = activities.rows
    .map((row) => asString(row.id))
    .filter((id): id is string => id !== null);
  const answeredByActivity = new Map<string, number>();
  if (activityIds.length > 0) {
    const counts = await readRows(
      db.from('graded_answers')
        .select('activity_id')
        .eq('user_id', userId)
        .in('activity_id', activityIds),
      'activity_answers_read_failed',
    );
    if (counts.degraded) degradedReasons.push('activity_answers_read_failed');
    for (const row of counts.rows) {
      const activityId = asString(row.activity_id);
      if (!activityId) continue;
      answeredByActivity.set(activityId, (answeredByActivity.get(activityId) ?? 0) + 1);
    }
  }

  return {
    ...base,
    gradedAnswers: parseGradedAnswers(answers.rows),
    mockExams: parseMockExams(exams.rows),
    englishAnswers: [
      ...parseEnglishAnswers(englishReading.rows),
      ...parseEnglishAnswers(englishWriting.rows),
    ],
    sessions: parseSessions(sessions.rows, accountTimezone),
    activities: parseActivities(activities.rows, answeredByActivity),
    previousSnapshot: parsePreviousSnapshot(previous.row),
    recentEvents: parseRecentEvents(events.rows),
    degradedReasons,
  };
}
