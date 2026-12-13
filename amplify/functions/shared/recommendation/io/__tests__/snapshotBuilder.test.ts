// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildLearnerSnapshot } from '../snapshotBuilder';
import type {
  RecommendationDb,
  RecommendationQuery,
  RecommendationQueryError,
  RecommendationRow,
} from '../supabase';

interface FakeState {
  rows: Record<string, RecommendationRow[]>;
  errors: Record<string, RecommendationQueryError>;
}

function makeDb(state: FakeState): RecommendationDb {
  const queryFor = (table: string): RecommendationQuery => {
    const response = {
      data: state.rows[table] ?? [],
      error: state.errors[table] ?? null,
    };
    const query: Record<string, unknown> = {
      select: () => query,
      eq: () => query,
      in: () => query,
      gte: () => query,
      order: () => query,
      limit: () => query,
      insert: () => query,
      maybeSingle: async () => ({ data: response.data[0] ?? null, error: response.error }),
      then: (
        onFulfilled?: (value: typeof response) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) => Promise.resolve(response).then(onFulfilled, onRejected),
    };
    return query as unknown as RecommendationQuery;
  };
  return { from: queryFor };
}

/** Applies equality filters so version scoping is observable in tests. */
function makeFilteringDb(rows: Record<string, RecommendationRow[]>): RecommendationDb {
  const queryFor = (table: string): RecommendationQuery => {
    const filters: Array<[string, unknown]> = [];
    const inFilters: Array<[string, unknown[]]> = [];
    let order: { column: string; ascending: boolean } | null = null;
    let limit = Number.POSITIVE_INFINITY;
    const selected = (): RecommendationRow[] => {
      let result = [...(rows[table] ?? [])];
      for (const [column, value] of filters) {
        result = result.filter((row) => row[column] === value);
      }
      for (const [column, values] of inFilters) {
        result = result.filter((row) => values.includes(row[column]));
      }
      if (order) {
        const { column, ascending } = order;
        result.sort((left, right) =>
          String(left[column]).localeCompare(String(right[column])) * (ascending ? 1 : -1));
      }
      return result.slice(0, limit);
    };
    const query: Record<string, unknown> = {
      select: () => query,
      eq: (column: string, value: unknown) => {
        filters.push([column, value]);
        return query;
      },
      in: (column: string, values: unknown[]) => {
        inFilters.push([column, values]);
        return query;
      },
      gte: () => query,
      order: (column: string, options: { ascending: boolean }) => {
        order = { column, ascending: options.ascending };
        return query;
      },
      limit: (count: number) => {
        limit = count;
        return query;
      },
      insert: () => query,
      maybeSingle: async () => ({ data: selected()[0] ?? null, error: null }),
      then: (
        onFulfilled?: (value: { data: RecommendationRow[]; error: null }) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) => Promise.resolve({ data: selected(), error: null }).then(onFulfilled, onRejected),
    };
    return query as unknown as RecommendationQuery;
  };
  return { from: queryFor };
}

const NOW = '2026-11-29T12:00:00.000Z';

describe('recommendation snapshot builder', () => {
  it('builds a typed, user-scoped snapshot without throwing on valid rows', async () => {
    const state: FakeState = {
      rows: {
        user_settings: [{
          account_timezone: 'America/New_York',
          question_bank_test_version: '2008',
          self_rated_civics: 'some',
          onboarding_status: 'completed',
          preferred_mode: 'study',
          learning_goal: 'focus:us_history',
          weekly_graded_answer_target: 10,
          updated_at: '2026-11-01T00:00:00.000Z',
        }],
        graded_answers: [{
          item_id: 'L-01',
          verdict: 'partial',
          simulation_mode: 'practice',
          test_version: '2008',
          used_hint: true,
          attempt_number: 2,
          input_method: 'voice',
          reasked: true,
          session_id: 'session-1',
          created_at: '2026-11-20T12:00:00.000Z',
        }],
        mock_exams: [{
          id: 'exam-1',
          status: 'completed',
          correct_count: 8,
          incorrect_count: 2,
          question_ids: ['L-01', 'L-02'],
          include_english_simulation: true,
          created_at: '2026-11-21T12:00:00.000Z',
        }],
        mock_exam_english_answers: [{
          section: 'reading',
          verdict: 'correct',
          created_at: '2026-11-22T12:00:00.000Z',
        }],
        sessions: [
          { id: 'session-2', local_date: '2026-11-28', current_mode: 'study', started_at: '2026-11-28T12:00:00.000Z' },
          { id: 'session-1', local_date: '2026-11-20', current_mode: 'standard', started_at: '2026-11-20T12:00:00.000Z' },
        ],
        learner_progress_snapshots: [{
          stage: 'building',
          created_at: '2026-11-25T12:00:00.000Z',
          plan: { primary: { params: { mode: 'practice' } } },
          readiness: 0.45,
        }],
        recommendation_events: [{
          action_id: 'start_mode:practice',
          action_type: 'start_mode',
          event: 'shown',
          surface: 'next_step_card',
          created_at: '2026-11-27T12:00:00.000Z',
          snapshot_id: 'snap-1',
        }],
      },
      errors: {},
    };

    const snapshot = await buildLearnerSnapshot(makeDb(state), 'user-1', NOW);

    expect(snapshot.userId).toBe('user-1');
    expect(snapshot.accountTimezone).toBe('America/New_York');
    expect(snapshot.profile.selfRatedCivics).toBe('some');
    expect(snapshot.profile.onboardingStatus).toBe('completed');
    expect(snapshot.settings.questionBankTestVersion).toBe('2008');
    expect(snapshot.settings.weeklyTarget).toBe(10);
    expect(snapshot.gradedAnswers[0]).toMatchObject({
      itemId: 'L-01',
      verdict: 'partial',
      usedHint: true,
      attemptNumber: 2,
      reasked: true,
    });
    expect(snapshot.mockExams[0]).toMatchObject({ id: 'exam-1', correctCount: 8 });
    expect(snapshot.englishAnswers[0]).toMatchObject({ section: 'reading', verdict: 'correct' });
    expect(snapshot.sessions.map((session) => session.id)).toEqual(['session-1', 'session-2']);
    expect(snapshot.previousSnapshot).toMatchObject({ stage: 'building', primaryMode: 'practice' });
    expect(snapshot.recentEvents[0]).toMatchObject({ actionId: 'start_mode:practice', event: 'shown' });
    expect(snapshot.degradedReasons).toEqual([]);
  });

  it('records a degraded reason instead of throwing when a source fails', async () => {
    const state: FakeState = {
      rows: {},
      errors: { graded_answers: { message: 'RLS denied' } },
    };

    const snapshot = await buildLearnerSnapshot(makeDb(state), 'user-1', NOW, {
      testVersionOverride: '2020',
    });

    expect(snapshot.gradedAnswers).toEqual([]);
    expect(snapshot.degradedReasons).toEqual(['graded_answers_read_failed']);
    expect(snapshot.profile.learningMotivation).toBeNull();
  });

  it('falls back to UTC for an invalid stored timezone', async () => {
    const state: FakeState = {
      rows: { user_settings: [{ account_timezone: 'Mars/Olympus' }] },
      errors: {},
    };

    const snapshot = await buildLearnerSnapshot(makeDb(state), 'user-1', NOW);

    expect(snapshot.accountTimezone).toBe('UTC');
    expect(snapshot.localDate).toBe('2026-11-29');
  });

  it('A-11 loads the last 20 activities with their answered counts', async () => {
    const activities = Array.from({ length: 25 }, (_, index) => ({
      user_id: 'user-1',
      id: `activity-${index}`,
      mode: index % 2 === 0 ? 'practice' : 'study',
      started_at: `2026-11-${String(28 - Math.floor(index / 12)).padStart(2, '0')}T${String(23 - (index % 12)).padStart(2, '0')}:00:00.000Z`,
      last_activity_at: `2026-11-28T12:00:00.000Z`,
      ended_at: index < 3 ? null : '2026-11-28T12:30:00.000Z',
      outcome: index < 3 ? null : index % 3 === 0 ? 'completed' : 'exited',
      set_size: index < 2 ? 6 : null,
      set_reason: index < 2 ? (index === 0 ? 'weekly_share' : 'bonus') : null,
    }));
    const db = makeFilteringDb({
      user_settings: [{ user_id: 'user-1', account_timezone: 'UTC', question_bank_test_version: '2020' }],
      learning_activities: activities,
      graded_answers: [
        { user_id: 'user-1', activity_id: 'activity-0' },
        { user_id: 'user-1', activity_id: 'activity-0' },
        { user_id: 'user-1', activity_id: 'activity-1' },
        { user_id: 'user-1', activity_id: null },
      ],
    });

    const snapshot = await buildLearnerSnapshot(db, 'user-1', NOW);

    expect(snapshot.activities).toHaveLength(20);
    expect(snapshot.activities[0]).toMatchObject({
      id: 'activity-0',
      mode: 'practice',
      startedAt: '2026-11-28T23:00:00.000Z',
      lastActivityAt: '2026-11-28T12:00:00.000Z',
      endedAt: null,
      outcome: null,
      setSize: 6,
      setReason: 'weekly_share',
      answeredCount: 2,
    });
    expect(snapshot.activities[1]).toMatchObject({
      id: 'activity-1',
      mode: 'study',
      setSize: 6,
      setReason: 'bonus',
      answeredCount: 1,
    });
    expect(snapshot.activities.map((activity) => activity.id)).not.toContain('activity-24');
    expect(snapshot.degradedReasons).toEqual([]);
  });

  it('A-11 degrades without throwing when activities cannot be read', async () => {
    const db = makeFilteringDb({
      user_settings: [{ user_id: 'user-1', account_timezone: 'UTC', question_bank_test_version: '2020' }],
    });
    const failing: RecommendationDb = {
      from: (table) => {
        if (table !== 'learning_activities') return db.from(table);
        const response = { data: null, error: { message: 'RLS denied' } };
        const query: Record<string, unknown> = {
          select: () => query,
          eq: () => query,
          in: () => query,
          gte: () => query,
          order: () => query,
          limit: () => query,
          insert: () => query,
          maybeSingle: async () => response,
          then: (
            onFulfilled?: (value: typeof response) => unknown,
            onRejected?: (reason: unknown) => unknown,
          ) => Promise.resolve(response).then(onFulfilled, onRejected),
        };
        return query as unknown as RecommendationQuery;
      },
    };

    const snapshot = await buildLearnerSnapshot(failing, 'user-1', NOW);

    expect(snapshot.activities).toEqual([]);
    expect(snapshot.degradedReasons).toContain('learning_activities_read_failed');
  });

  it('scopes evidence and simulations to the active test version', async () => {
    const graded = (itemId: string, testVersion: string): RecommendationRow => ({
      user_id: 'user-1',
      item_id: itemId,
      verdict: 'correct',
      simulation_mode: 'practice',
      test_version: testVersion,
      used_hint: false,
      attempt_number: 1,
      input_method: 'typed',
      reasked: false,
      session_id: 'session-1',
      created_at: '2026-11-20T12:00:00.000Z',
    });
    const exam = (id: string, testVersion: string): RecommendationRow => ({
      user_id: 'user-1',
      id,
      test_version: testVersion,
      status: 'completed',
      correct_count: 12,
      incorrect_count: 2,
      question_ids: ['q-001'],
      include_english_simulation: false,
      created_at: '2026-11-21T12:00:00.000Z',
    });
    const db = makeFilteringDb({
      user_settings: [{
        user_id: 'user-1',
        account_timezone: 'UTC',
        question_bank_test_version: '2020',
      }],
      graded_answers: [graded('q-001', '2020'), graded('2008-001', '2008')],
      mock_exams: [exam('exam-2020', '2020'), exam('exam-2008', '2008')],
    });

    const snapshot = await buildLearnerSnapshot(db, 'user-1', NOW);

    expect(snapshot.gradedAnswers.map((row) => row.itemId)).toEqual(['q-001']);
    expect(snapshot.mockExams.map((row) => row.id)).toEqual(['exam-2020']);
  });
});
