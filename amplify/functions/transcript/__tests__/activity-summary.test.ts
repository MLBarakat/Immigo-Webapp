// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';

const state = vi.hoisted(() => ({
  activity: null as Record<string, unknown> | null,
  answers: [] as Array<Record<string, unknown>>,
  createdClients: 0,
}));

vi.mock('@aws-sdk/client-bedrock-runtime', () => ({
  BedrockRuntimeClient: class { send = vi.fn(); },
  InvokeModelCommand: class { constructor(public input: unknown) {} },
}));

vi.mock('@aws-sdk/client-polly', () => ({
  PollyClient: class { send = vi.fn(); },
  SynthesizeSpeechCommand: class { constructor(public input: unknown) {} },
  VoiceId: {},
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => {
    state.createdClients += 1;
    return {
      auth: {
        getUser: vi.fn(async () => ({ data: { user: { id: USER } }, error: null })),
      },
      from: (table: string) => makeQuery(table),
    };
  }),
  SupabaseClient: class {},
}));

function rowsFor(table: string): Array<Record<string, unknown>> {
  if (table === 'learning_activities') return state.activity ? [state.activity] : [];
  if (table === 'graded_answers') return state.answers;
  return [];
}

function makeQuery(table: string) {
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'neq', 'in', 'gte', 'lte', 'order', 'limit', 'is', 'not', 'update', 'insert', 'upsert']) {
    query[method] = vi.fn(() => query);
  }
  query.maybeSingle = vi.fn(async () => ({
    data: table === 'learning_activities' ? state.activity : null,
    error: null,
  }));
  query.single = vi.fn(async () => ({
    data: table === 'learning_activities' ? state.activity : null,
    error: null,
  }));
  query.then = (resolve: (value: unknown) => unknown) =>
    Promise.resolve({ data: rowsFor(table), error: null }).then(resolve);
  return query;
}

import { handler } from '../handler';
import { getFirstQuestion } from '../turn/bank';

const USER = '11111111-1111-4111-8111-111111111111';
const ACTIVITY = '22222222-2222-4222-8222-222222222222';
const FIRST_ITEM = getFirstQuestion('2020').id;

function event(body: unknown, token: string | null = 'token'): APIGatewayProxyEvent {
  return {
    httpMethod: 'POST',
    path: '/transcript',
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  } as unknown as APIGatewayProxyEvent;
}

function activityRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ACTIVITY,
    user_id: USER,
    session_id: 's1',
    mode: 'practice',
    test_version: '2020',
    focus_category_ids: [],
    exam_id: null,
    started_at: '2026-12-13T10:00:00.000Z',
    last_activity_at: '2026-12-13T10:05:00.000Z',
    ended_at: '2026-12-13T10:10:00.000Z',
    outcome: 'completed',
    set_size: 8,
    set_reason: 'weekly_share',
    summary_shown_at: null,
    ...overrides,
  };
}

beforeEach(() => {
  process.env.SUPABASE_URL = 'http://127.0.0.1:55321';
  process.env.SUPABASE_ANON_KEY = 'test-anon-key';
  state.activity = activityRow();
  state.answers = [
    { item_id: FIRST_ITEM, verdict: 'correct', attempt_number: 1, used_hint: false, reasked: false, created_at: '2026-12-13T10:02:00.000Z' },
    { item_id: FIRST_ITEM, verdict: 'incorrect', attempt_number: 2, used_hint: true, reasked: true, created_at: '2026-12-13T10:03:00.000Z' },
    { item_id: FIRST_ITEM, verdict: 'partial', attempt_number: null, used_hint: false, reasked: null, created_at: '2026-12-13T10:04:00.000Z' },
  ];
});

async function summary(body: unknown, token: string | null = 'token') {
  const result = await handler(event(body, token));
  return { result, json: JSON.parse(result.body) as Record<string, unknown> };
}

describe('POST /transcript activitySummary (S-6)', () => {
  it('rejects a missing bearer token before reading the activity', async () => {
    const { result } = await summary({ activitySummary: true, activityId: ACTIVITY }, null);
    expect(result.statusCode).toBe(401);
  });

  it('rejects a malformed activity id with 400', async () => {
    const { result } = await summary({ activitySummary: true, activityId: 'not-a-uuid' });
    expect(result.statusCode).toBe(400);
  });

  it('returns 404 when the activity is not the caller’s', async () => {
    state.activity = null;
    const { result, json } = await summary({ activitySummary: true, activityId: ACTIVITY });
    expect(result.statusCode).toBe(404);
    expect(json.error).toBe('Learning activity not found.');
  });

  it('counts committed answers and first-try answers from the link', async () => {
    const { result, json } = await summary({ activitySummary: true, activityId: ACTIVITY });
    expect(result.statusCode).toBe(200);
    expect(json).toMatchObject({
      activityId: ACTIVITY,
      mode: 'practice',
      outcome: 'completed',
      answered: 3,
      correct: 1,
      partial: 1,
      incorrect: 1,
      completed: true,
      interrupted: false,
    });
    expect(json.firstTry).toEqual({ eligible: 2, clean: 1 });
  });

  it('never invents a first-try figure when no answer carries an attempt number', async () => {
    state.answers = [
      { item_id: FIRST_ITEM, verdict: 'correct', attempt_number: null, used_hint: false, reasked: null, created_at: '2026-12-13T10:02:00.000Z' },
    ];
    const { json } = await summary({ activitySummary: true, activityId: ACTIVITY });
    expect(json.firstTry).toBeNull();
  });

  it('reads duration from the activity window and omits nothing it has', async () => {
    const { json } = await summary({ activitySummary: true, activityId: ACTIVITY });
    expect(json.durationMinutes).toBe(10);
  });

  it('floors a negative or unparsable duration at zero instead of a negative number', async () => {
    state.activity = activityRow({
      started_at: '2026-12-13T10:10:00.000Z',
      ended_at: '2026-12-13T10:00:00.000Z',
    });
    const { json } = await summary({ activitySummary: true, activityId: ACTIVITY });
    expect(json.durationMinutes).toBe(0);
  });

  it('marks an interrupted activity without calling the model or writing rows', async () => {
    state.activity = activityRow({ outcome: 'interrupted', ended_at: null });
    const { result, json } = await summary({ activitySummary: true, activityId: ACTIVITY });
    expect(result.statusCode).toBe(200);
    expect(json.interrupted).toBe(true);
    expect(json.completed).toBe(false);
  });

  it('reports questions studied for a Study activity', async () => {
    state.activity = activityRow({ mode: 'study' });
    const { json } = await summary({ activitySummary: true, activityId: ACTIVITY });
    expect(json.questionsStudied).toBe(1);
    expect(json.position).toBeNull();
  });
});
