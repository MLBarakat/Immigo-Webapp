// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { snapshot } from '../../__tests__/fixtures';
import { computePlan } from '../../index';
import {
  RecommendationRequestError,
  loadRecommendationHistory,
  persistPlanSnapshot,
  recordRecommendationEvent,
} from '../persistence';
import type {
  RecommendationDb,
  RecommendationQuery,
  RecommendationQueryError,
  RecommendationRow,
} from '../supabase';

interface FakeState {
  rows: Record<string, RecommendationRow[]>;
  errors?: Record<string, RecommendationQueryError>;
  insertError?: RecommendationQueryError;
  inserted: Array<{ table: string; row: RecommendationRow }>;
}

function makeDb(state: FakeState): RecommendationDb {
  const queryFor = (table: string): RecommendationQuery => {
    let insertedRow: RecommendationRow | null = null;
    const response = {
      data: state.rows[table] ?? [],
      error: state.errors?.[table] ?? null,
    };
    const query: Record<string, unknown> = {
      select: () => query,
      eq: () => query,
      gte: () => query,
      order: () => query,
      limit: () => query,
      insert: (row: RecommendationRow) => {
        insertedRow = row;
        state.inserted.push({ table, row });
        return query;
      },
      maybeSingle: async () => ({
        data: insertedRow ? { id: 'new-row-1' } : (response.data[0] ?? null),
        error: insertedRow ? (state.insertError ?? response.error) : response.error,
      }),
      then: (
        onFulfilled?: (value: typeof response) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) => Promise.resolve(response).then(onFulfilled, onRejected),
    };
    return query as unknown as RecommendationQuery;
  };
  return { from: queryFor };
}

const NOW = '2026-11-29T12:00:00.000Z';
const plan = computePlan(snapshot({ onboardingStatus: 'completed', selfRatedCivics: 'some' }));

describe('recommendation persistence', () => {
  it('does not snapshot unpersisted triggers', async () => {
    const state: FakeState = { rows: {}, inserted: [] };

    expect(await persistPlanSnapshot(makeDb(state), 'user-1', plan, undefined, 'UTC')).toBeNull();
    expect(state.inserted).toEqual([]);
  });

  it('persists one daily-first-open snapshot per local day', async () => {
    const empty: FakeState = { rows: {}, inserted: [] };
    expect(await persistPlanSnapshot(makeDb(empty), 'user-1', plan, 'daily_first_open', 'UTC'))
      .toBe('new-row-1');
    expect(empty.inserted[0]).toMatchObject({
      table: 'learner_progress_snapshots',
      row: { user_id: 'user-1', trigger: 'daily_first_open', stage: plan.stage.id },
    });

    const sameDay: FakeState = {
      rows: {
        learner_progress_snapshots: [{ created_at: '2026-11-28T01:00:00.000Z', trigger: 'daily_first_open' }],
      },
      inserted: [],
    };
    expect(await persistPlanSnapshot(makeDb(sameDay), 'user-1', plan, 'daily_first_open', 'UTC'))
      .toBeNull();
    expect(sameDay.inserted).toEqual([]);
  });

  it('rejects an event whose actionId is not in the snapshot plan', async () => {
    const state: FakeState = {
      rows: {
        learner_progress_snapshots: [{
          id: 'snap-1',
          plan: { primary: { id: 'start_mode:study' }, secondary: [] },
        }],
      },
      inserted: [],
    };

    await expect(recordRecommendationEvent(makeDb(state), 'user-1', {
      snapshotId: 'snap-1',
      actionId: 'start_mode:practice',
      event: 'accepted',
      surface: 'next_step_card',
    })).rejects.toThrow(RecommendationRequestError);
    expect(state.inserted).toEqual([]);
  });

  it('treats a duplicate event insert as success', async () => {
    const state: FakeState = {
      rows: {
        learner_progress_snapshots: [{
          id: 'snap-1',
          plan: { primary: { id: 'start_mode:practice' }, secondary: [] },
        }],
      },
      insertError: { code: '23505', message: 'duplicate key' },
      inserted: [],
    };

    await expect(recordRecommendationEvent(makeDb(state), 'user-1', {
      snapshotId: 'snap-1',
      actionId: 'start_mode:practice',
      event: 'shown',
      surface: 'next_step_card',
    })).resolves.toEqual({ recorded: true });
  });

  it('validates history limits and returns only well-formed points', async () => {
    const state: FakeState = {
      rows: {
        learner_progress_snapshots: [
          {
            created_at: NOW,
            stage: 'building',
            readiness: 0.5,
            readiness_low: 0.4,
            readiness_high: 0.6,
            coverage: 0.25,
            mastered_items: 3,
            pool_size: 128,
            test_version: '2020',
            trigger: 'daily_first_open',
          },
          { created_at: NOW, stage: 'building' },
        ],
      },
      inserted: [],
    };
    const db = makeDb(state);

    await expect(loadRecommendationHistory(db, 'user-1', 0)).rejects.toThrow(RecommendationRequestError);
    await expect(loadRecommendationHistory(db, 'user-1', 366)).rejects.toThrow(RecommendationRequestError);
    expect(await loadRecommendationHistory(db, 'user-1', 2)).toEqual({
      points: [{
        createdAt: NOW,
        stage: 'building',
        readiness: 0.5,
        readinessLow: 0.4,
        readinessHigh: 0.6,
        coverage: 0.25,
        masteredItems: 3,
        poolSize: 128,
        testVersion: '2020',
        trigger: 'daily_first_open',
      }],
    });
  });
});
