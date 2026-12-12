// src/services/liveProgressService.ts
//
// "Live" progress stats, computed directly from graded_answers — no Lambda
// round-trip, no Bedrock call, no Titan embedding. Every committed grade is
// already written to graded_answers in real time (persistGradedAnswer), so
// this is a plain arithmetic read, essentially free, safe to refresh after
// every single question. Daily stats use the shared account-local date session,
// so typing, voice, mode changes, and other devices accumulate together. This
// is deliberately SEPARATE from the narrative
// progress report (aggregateSession), which is the expensive, LLM-generated
// prose summary — that stays throttled (session-end + periodic refresh),
// while these numeric facts can be as live as you want them.
import { getSupabaseClient } from '../supabaseClient';
import { logger } from '../logger';
import { ChatPersistenceService } from './chatPersistenceService';
import { computeSessionEvaluation, type EnglishAttemptRow, type SessionEvaluation, type SessionGradedRow, type TestVersion } from './sessionEvaluationService';
import { parseReportFacts, type ReportFactsV1 } from '../types/reportFacts';

export interface LiveSessionStats {
  answered: number;
  correct: number;
  incorrect: number;
  partial: number;
  accuracyPct: number; // 0-100, rounded
  missedItemIds: string[]; // incorrect or partial, most-recent first
}

export interface ProgressReport {
  id: string;
  date: string;
  report_markdown: string;
  /** Reports written before the facts migration carry no block. */
  report_facts?: ReportFactsV1 | null;
  updated_at?: string;
}

export interface ProgressReportsPage {
  reports: ProgressReport[];
  nextCursor: string | null;
}

const PROGRESS_REPORT_PAGE_SIZE = 20;


interface GradedRow {
  item_id: string;
  verdict: 'correct' | 'incorrect' | 'partial';
}

/** Pure computation — mirrors the same math aggregateSession uses server-side,
 * so the live numbers and the eventual narrative report never disagree. */
export function computeLiveStats(rows: GradedRow[]): LiveSessionStats {
  const answered = rows.length;
  const correct = rows.filter((r) => r.verdict === 'correct').length;
  const incorrect = rows.filter((r) => r.verdict === 'incorrect').length;
  const partial = rows.filter((r) => r.verdict === 'partial').length;
  const accuracyPct = answered > 0 ? Math.round((correct / answered) * 100) : 0;
  const missedItemIds = rows.filter((r) => r.verdict !== 'correct').map((r) => r.item_id);

  return { answered, correct, incorrect, partial, accuracyPct, missedItemIds };
}

export function getUtcDayBounds(now = new Date()): { start: string; end: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}

export function getAccountWeekRange(
  accountTimezone = 'UTC',
  now = new Date(),
): { start: string; end: string } {
  const end = ChatPersistenceService.getSessionDate(accountTimezone, now);
  const endDate = new Date(`${end}T00:00:00.000Z`);
  const daysSinceMonday = (endDate.getUTCDay() + 6) % 7;
  const startDate = new Date(endDate.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000);

  return {
    start: startDate.toISOString().slice(0, 10),
    end,
  };
}

/**
 * Reads the committed answers for the user's account-time-zone week, optionally
 * scoped to the active test version (§3.5 / PR-2 VERIFY).
 */
export async function fetchWeeklyProgressStats(
  userId: string,
  accountTimezone = 'UTC',
  now = new Date(),
  testVersion?: '2008' | '2020' | null,
): Promise<LiveSessionStats> {
  if (!userId) throw new Error('Weekly progress requires an authenticated user.');

  const { start, end } = getAccountWeekRange(accountTimezone, now);
  const supabase = getSupabaseClient();
  // The session-date window stays the outer scope; the version filter belongs
  // to each answer so a mid-day bank switch is counted correctly.
  const { data: sessions, error: sessionsError } = await supabase
    .from('sessions')
    .select('id')
    .eq('user_id', userId)
    .gte('local_date', start)
    .lte('local_date', end);

  if (sessionsError) {
    logger.error('[LiveProgress] Failed to load weekly sessions:', undefined, { error: sessionsError.message });
    throw new Error('Weekly progress could not be loaded. Please try again.');
  }

  const sessionIds = (sessions ?? []).map((session) => session.id);
  if (sessionIds.length === 0) return computeLiveStats([]);

  let answersQuery = supabase
    .from('graded_answers')
    .select('item_id, verdict')
    .eq('user_id', userId)
    .in('session_id', sessionIds);
  if (testVersion) answersQuery = answersQuery.eq('test_version', testVersion);
  const { data, error } = await answersQuery.order('created_at', { ascending: false });

  if (error) {
    logger.error('[LiveProgress] Failed to load weekly graded answers:', undefined, { error: error.message });
    throw new Error('Weekly progress could not be loaded. Please try again.');
  }

  return computeLiveStats((data ?? []) as GradedRow[]);
}

/**
 * Reads the committed answers for the user's current account-time-zone day session.
 */
export async function fetchDailyProgressStats(userId: string, accountTimezone = 'UTC', now = new Date()): Promise<LiveSessionStats | null> {
  if (!userId) return null;
  try {
    const supabase = getSupabaseClient();
    const localDate = ChatPersistenceService.getSessionDate(accountTimezone, now);
    const { data: session, error: sessionError } = await supabase.from('sessions')
      .select('id').eq('user_id', userId).eq('local_date', localDate).maybeSingle();
    if (sessionError) throw sessionError;
    let sessionId = session?.id as string | undefined;
    if (!sessionId) {
      // A learner may change their account time zone mid-day. Continue using
      // that day's original session until its original calendar boundary.
      const { data: latest, error: latestError } = await supabase.from('sessions')
        .select('id,local_date,local_timezone,status')
        .eq('user_id', userId)
        .not('local_date', 'is', null)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestError) throw latestError;
      if (latest?.local_date && latest.local_timezone
        && ChatPersistenceService.getSessionDate(latest.local_timezone, now) === latest.local_date) {
        sessionId = latest.id as string;
      } else if (latest?.status === 'active') {
        sessionId = latest.id as string;
      }
    }
    if (!sessionId) return computeLiveStats([]);
    const { data: initialData, error } = await supabase
      .from('graded_answers')
      .select('item_id, verdict')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false });
    let data = initialData;

    // Edge case: if a new day's session was created but an ongoing test is still active on the previous session,
    // continue reading the active session's graded answers so test stats don't drop to 0 mid-exam.
    if (!error && (!data || data.length === 0)) {
      const { data: ongoingSession } = await supabase.from('sessions')
        .select('id')
        .eq('user_id', userId)
        .eq('status', 'active')
        .neq('id', sessionId)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (ongoingSession?.id) {
        const fallback = await supabase
          .from('graded_answers')
          .select('item_id, verdict')
          .eq('user_id', userId)
          .eq('session_id', ongoingSession.id)
          .order('created_at', { ascending: false });
        if (!fallback.error && fallback.data && fallback.data.length > 0) {
          data = fallback.data;
        }
      }
    }

    if (error) {
      logger.warn('[LiveProgress] Daily graded_answers query error (non-fatal):', { error: error.message });
      return null;
    }

    return computeLiveStats((data ?? []) as GradedRow[]);
  } catch (err) {
    logger.warn('[LiveProgress] Exception fetching daily progress stats (non-fatal):', { error: String(err) });
    return null;
  }
}

/** Reads committed civics and English evidence for the active account-day session. */
export async function fetchSessionEvaluation(
  userId: string,
  sessionId: string | null,
  testVersion: TestVersion,
): Promise<SessionEvaluation> {
  if (!userId) throw new Error('Session evaluation requires an authenticated user.');
  if (!sessionId) return computeSessionEvaluation([], [], testVersion);

  const supabase = getSupabaseClient();
  const civicsQuery = await supabase
    .from('graded_answers')
    .select('id, item_id, test_version, verdict, created_at')
    .eq('user_id', userId)
    .eq('session_id', sessionId)
    .eq('test_version', testVersion)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });
  if (civicsQuery.error) throw civicsQuery.error;

  const examsQuery = await supabase
    .from('mock_exams')
    .select('id')
    .eq('user_id', userId)
    .eq('session_id', sessionId)
    .eq('test_version', testVersion)
    // A-9/F-22: abandoned attempts are not simulations the learner completed;
    // their English rows must never count toward this session's evaluation.
    .neq('status', 'abandoned');
  if (examsQuery.error) throw examsQuery.error;

  const examIds = (examsQuery.data ?? []).map((exam) => exam.id);
  let englishRows: EnglishAttemptRow[] = [];
  if (examIds.length > 0) {
    const englishQuery = await supabase
      .from('mock_exam_english_answers')
      .select('section, verdict')
      .eq('user_id', userId)
      .in('exam_id', examIds);
    if (englishQuery.error) throw englishQuery.error;
    englishRows = (englishQuery.data ?? []) as EnglishAttemptRow[];
  }

  return computeSessionEvaluation(
    (civicsQuery.data ?? []) as SessionGradedRow[],
    englishRows,
    testVersion,
  );
}

export async function fetchProgressReports(
  userId: string,
  { before }: { before?: string } = {},
): Promise<ProgressReportsPage> {
  if (!userId) return { reports: [], nextCursor: null };

  const supabase = getSupabaseClient();
  let query = supabase
    .from('daily_progress_reports')
    .select('id, date, report_markdown, report_facts, updated_at')
    .eq('user_id', userId)
    .order('date', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(PROGRESS_REPORT_PAGE_SIZE + 1);

  if (before) {
    query = query.lt('date', before);
  }

  const { data, error } = await query;

  if (error) {
    logger.error('[LiveProgress] Failed to load historical reports:', undefined, { error: error.message });
    throw new Error('Progress reports could not be loaded. Please try again.');
  }

  const rows = (data ?? []) as Array<ProgressReport & { updated_at: string }>;
  const reports = rows.slice(0, PROGRESS_REPORT_PAGE_SIZE).map((row) => ({
    id: row.id,
    date: row.date,
    report_markdown: row.report_markdown,
    report_facts: parseReportFacts(row.report_facts ?? null),
    updated_at: row.updated_at,
  }));
  const nextCursor =
    rows.length > PROGRESS_REPORT_PAGE_SIZE ? rows[PROGRESS_REPORT_PAGE_SIZE - 1].date : null;

  return { reports, nextCursor };
}
