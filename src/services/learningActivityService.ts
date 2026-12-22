import { getSupabaseClient } from '../supabaseClient';
import { logger } from '../logger';
import type { SimulationMode, TestVersion } from '../context/conversationContextTypes';

/**
 * PR-2 (§2, S-1): Supabase reads and writes for `learning_activities`.
 *
 * The table owns the one-open-activity-per-user rule through a partial unique
 * index; the functions here never assume a client-side guarantee. Every query
 * runs under the owner-only RLS policies.
 */

export type LearningActivityMode = SimulationMode;
export type LearningActivityOutcome = 'completed' | 'exited' | 'interrupted';

export interface LearningActivityRow {
  id: string;
  user_id: string;
  session_id: string | null;
  mode: LearningActivityMode;
  test_version: TestVersion;
  focus_category_ids: string[];
  exam_id: string | null;
  started_at: string;
  last_activity_at: string;
  ended_at: string | null;
  outcome: LearningActivityOutcome | null;
  summary_shown_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StartLearningActivityInput {
  mode: LearningActivityMode;
  testVersion: TestVersion;
  sessionId?: string | null;
  examId?: string | null;
  focusCategoryIds?: readonly string[];
  /**
   * How a still-open activity is closed before this one starts. A mode switch
   * or a replacement is `exited`; a stale activity from an earlier local day is
   * `interrupted` (§2.3, §2.5).
   */
  closeOpenAs?: Extract<LearningActivityOutcome, 'exited' | 'interrupted'>;
}

const ACTIVITY_COLUMNS =
  'id,user_id,session_id,mode,test_version,focus_category_ids,exam_id,started_at,last_activity_at,ended_at,outcome,summary_shown_at,created_at,updated_at';

function accountDateOf(iso: string, timezone: string): string | null {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(iso));
    const get = (type: 'year' | 'month' | 'day') => parts.find(part => part.type === type)?.value;
    const year = get('year');
    const month = get('month');
    const day = get('day');
    return year && month && day ? `${year}-${month}-${day}` : null;
  } catch {
    return null;
  }
}

export { accountDateOf };

/** True when the timestamp falls on the given account-local date. */
export function isOnAccountDate(
  iso: string | null | undefined,
  accountDate: string,
  timezone: string,
): boolean {
  if (!iso) return false;
  return accountDateOf(iso, timezone) === accountDate;
}

/**
 * Days between two account-local dates (YYYY-MM-DD). Validates the shape and
 * real-calendar validity of each date (e.g. rejects 2026-02-31). Returns null
 * when either input is malformed or not a real calendar date.
 */
export function accountDaysBetween(
  fromAccountDate: string,
  toAccountDate: string,
): number | null {
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!datePattern.test(fromAccountDate) || !datePattern.test(toAccountDate)) return null;
  const from = Date.UTC(
    Number(fromAccountDate.slice(0, 4)),
    Number(fromAccountDate.slice(5, 7)) - 1,
    Number(fromAccountDate.slice(8, 10)),
  );
  const to = Date.UTC(
    Number(toAccountDate.slice(0, 4)),
    Number(toAccountDate.slice(5, 7)) - 1,
    Number(toAccountDate.slice(8, 10)),
  );
  // Round-trip check rejects impossible dates such as 2026-02-31.
  const fromCheck = new Date(from).toISOString().slice(0, 10);
  const toCheck = new Date(to).toISOString().slice(0, 10);
  if (fromCheck !== fromAccountDate || toCheck !== toAccountDate) return null;
  return Math.round((to - from) / 86400000);
}

export class LearningActivityService {
  static async getOpen(userId: string): Promise<LearningActivityRow | null> {
    if (!userId) return null;
    try {
      const { data, error } = await getSupabaseClient()
        .from('learning_activities')
        .select(ACTIVITY_COLUMNS)
        .eq('user_id', userId)
        .is('ended_at', null)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as LearningActivityRow | null) ?? null;
    } catch (error) {
      logger.error('Could not read the open learning activity.', undefined, { error: String(error) });
      throw error;
    }
  }

  static async start(
    userId: string,
    input: StartLearningActivityInput,
  ): Promise<LearningActivityRow | null> {
    if (!userId) return null;
    const closeOpenAs = input.closeOpenAs ?? 'exited';
    try {
      await LearningActivityService.closeOpen(userId, closeOpenAs);
      const { data, error } = await getSupabaseClient()
        .from('learning_activities')
        .insert({
          user_id: userId,
          mode: input.mode,
          test_version: input.testVersion,
          session_id: input.sessionId ?? null,
          exam_id: input.examId ?? null,
          focus_category_ids: [...(input.focusCategoryIds ?? [])],
        })
        .select(ACTIVITY_COLUMNS)
        .single();
      if (error) {
        // Another tab may have opened an activity between the close and the
        // insert. The unique index rejects ours; close theirs and retry once.
        if (error.code === '23505') {
          await LearningActivityService.closeOpen(userId, closeOpenAs);
          const retry = await getSupabaseClient()
            .from('learning_activities')
            .insert({
              user_id: userId,
              mode: input.mode,
              test_version: input.testVersion,
              session_id: input.sessionId ?? null,
              exam_id: input.examId ?? null,
              focus_category_ids: [...(input.focusCategoryIds ?? [])],
            })
            .select(ACTIVITY_COLUMNS)
            .single();
          if (retry.error) throw retry.error;
          return (retry.data as LearningActivityRow | null) ?? null;
        }
        throw error;
      }
      return (data as LearningActivityRow | null) ?? null;
    } catch (error) {
      logger.error('Could not start the learning activity.', undefined, { error: String(error) });
      return null;
    }
  }

  /**
   * A-4/F-03: attach the Standard Interview exam to its activity. A resume
   * reuses the same activity row, so the exam link is updated, never replaced.
   */
  static async linkExam(activityId: string, examId: string): Promise<void> {
    if (!activityId || !examId) return;
    try {
      const { error } = await getSupabaseClient()
        .from('learning_activities')
        .update({ exam_id: examId })
        .eq('id', activityId)
        .is('ended_at', null);
      if (error) throw error;
    } catch (error) {
      logger.error('Could not link the learning activity to its exam.', undefined, { error: String(error) });
    }
  }

  /** Idempotent: an activity whose end is already stored is unchanged. */
  static async end(
    userId: string,
    activityId: string,
    outcome: LearningActivityOutcome,
    options: { endedAt?: string } = {},
  ): Promise<LearningActivityRow | null> {
    if (!userId || !activityId) return null;
    try {
      const now = new Date().toISOString();
      // A-5/F-19: an interrupted activity ended when its last activity
      // happened, not when the next launch noticed it was stale.
      const endedAt = options.endedAt ?? now;
      const lastActivityAt = outcome === 'interrupted' ? endedAt : now;
      const { error } = await getSupabaseClient()
        .from('learning_activities')
        .update({ ended_at: endedAt, last_activity_at: lastActivityAt, outcome })
        .eq('id', activityId)
        .eq('user_id', userId)
        .is('ended_at', null);
      if (error) throw error;
      const { data, error: readError } = await getSupabaseClient()
        .from('learning_activities')
        .select(ACTIVITY_COLUMNS)
        .eq('id', activityId)
        .eq('user_id', userId)
        .maybeSingle();
      if (readError) throw readError;
      return (data as LearningActivityRow | null) ?? null;
    } catch (error) {
      logger.error('Could not end the learning activity.', undefined, { error: String(error) });
      throw error;
    }
  }

  static async closeOpen(
    userId: string,
    outcome: Extract<LearningActivityOutcome, 'exited' | 'interrupted'>,
  ): Promise<number> {
    if (!userId) return 0;
    const open = await LearningActivityService.getOpen(userId);
    if (!open) return 0;
    const now = new Date().toISOString();
    const endedAt = outcome === 'interrupted' ? open.last_activity_at : now;
    const { error, count } = await getSupabaseClient()
      .from('learning_activities')
      .update({ ended_at: endedAt, last_activity_at: endedAt, outcome }, { count: 'exact' })
      .eq('user_id', userId)
      .is('ended_at', null);
    if (error) throw error;
    return count ?? 1;
  }

  static async touch(activityId: string): Promise<void> {
    if (!activityId) return;
    try {
      const { error } = await getSupabaseClient()
        .from('learning_activities')
        .update({ last_activity_at: new Date().toISOString() })
        .eq('id', activityId)
        .is('ended_at', null);
      if (error) throw error;
    } catch (error) {
      logger.error('Could not update the learning activity timestamp.', undefined, { error: String(error) });
    }
  }

  static async markSummaryShown(activityId: string): Promise<void> {
    if (!activityId) return;
    try {
      const { error } = await getSupabaseClient()
        .from('learning_activities')
        .update({ summary_shown_at: new Date().toISOString() })
        .eq('id', activityId);
      if (error) throw error;
    } catch (error) {
      logger.error('Could not mark the activity summary as shown.', undefined, { error: String(error) });
    }
  }

  /** Ended activities inside a closed timestamp window, newest first. */
  static async getEndedBetween(
    userId: string,
    input: { from: string; to: string; limit?: number },
  ): Promise<LearningActivityRow[]> {
    if (!userId) return [];
    try {
      const { data, error } = await getSupabaseClient()
        .from('learning_activities')
        .select(ACTIVITY_COLUMNS)
        .eq('user_id', userId)
        .not('ended_at', 'is', null)
        .gte('ended_at', input.from)
        .lt('ended_at', input.to)
        .order('ended_at', { ascending: false })
        .limit(input.limit ?? 20);
      if (error) throw error;
      return (data ?? []) as LearningActivityRow[];
    } catch (error) {
      logger.error('Could not read ended learning activities.', undefined, { error: String(error) });
      return [];
    }
  }

  /**
   * Recent ended non-interrupted activities, newest first. Client-side
   * filtering is required because the legacy mock returns `endedRows` unfiltered
   * and unordered for `ended_at=not.is.null`. Used by Welcome back gap detection.
   */
  static async getRecentEndedNonInterrupted(
    userId: string,
    limit = 10,
  ): Promise<LearningActivityRow[]> {
    if (!userId) return [];
    try {
      const { data, error } = await getSupabaseClient()
        .from('learning_activities')
        .select(ACTIVITY_COLUMNS)
        .eq('user_id', userId)
        .not('ended_at', 'is', null)
        .neq('outcome', 'interrupted')
        .order('ended_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      const rows = (data ?? []) as LearningActivityRow[];
      return rows
        .filter(row => row.outcome !== 'interrupted')
        .sort((a, b) => (b.ended_at ?? '').localeCompare(a.ended_at ?? ''));
    } catch (error) {
      logger.error('Could not read recent ended non-interrupted activities.', undefined, {
        error: String(error),
      });
      return [];
    }
  }
}
