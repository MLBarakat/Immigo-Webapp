// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';

const mocks = vi.hoisted(() => {
  const getUser = vi.fn();
  const createClient = vi.fn(() => ({
    auth: { getUser },
    from: vi.fn(() => ({ select: vi.fn() })),
  }));
  const buildLearnerSnapshot = vi.fn();
  const computePlan = vi.fn();
  const persistPlanSnapshot = vi.fn();
  const recordRecommendationEvent = vi.fn();
  const loadRecommendationHistory = vi.fn();
  return {
    getUser,
    createClient,
    buildLearnerSnapshot,
    computePlan,
    persistPlanSnapshot,
    recordRecommendationEvent,
    loadRecommendationHistory,
  };
});

vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
vi.mock('../../shared/recommendation/io/snapshotBuilder', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/recommendation/io/snapshotBuilder')>();
  return { ...actual, buildLearnerSnapshot: mocks.buildLearnerSnapshot };
});
vi.mock('../../shared/recommendation/io/persistence', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/recommendation/io/persistence')>();
  return {
    ...actual,
    persistPlanSnapshot: mocks.persistPlanSnapshot,
    recordRecommendationEvent: mocks.recordRecommendationEvent,
    loadRecommendationHistory: mocks.loadRecommendationHistory,
  };
});
vi.mock('../../shared/recommendation/index', () => ({ computePlan: mocks.computePlan }));

const plan = {
  engineVersion: 'reco-1.0.0',
  generatedAt: '2026-11-29T00:00:00.000Z',
  degraded: false,
  degradedReasons: [],
  primary: { id: 'start_mode:practice', type: 'start_mode', params: { mode: 'practice' } },
  secondary: [],
};

async function loadHandler() {
  vi.resetModules();
  const module = await import('../handler');
  return module.handler;
}

function makeEvent(body: unknown, headers: Record<string, string> = {}): APIGatewayProxyEvent {
  return {
    body: body === undefined ? null : JSON.stringify(body),
    headers,
    httpMethod: 'POST',
    isBase64Encoded: false,
    path: '/recommendations',
    pathParameters: null,
    queryStringParameters: null,
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {} as APIGatewayProxyEvent['requestContext'],
    resource: '/recommendations',
  };
}

function bodyOf(result: { body: string }): Record<string, unknown> {
  return JSON.parse(result.body) as Record<string, unknown>;
}

beforeEach(() => {
  mocks.getUser.mockReset();
  mocks.createClient.mockClear();
  mocks.buildLearnerSnapshot.mockReset();
  mocks.computePlan.mockReset();
  mocks.persistPlanSnapshot.mockReset();
  mocks.recordRecommendationEvent.mockReset();
  mocks.loadRecommendationHistory.mockReset();

  process.env.SUPABASE_URL = 'https://supabase.test';
  process.env.SUPABASE_ANON_KEY = 'anon-key';
  process.env.RECOMMENDATION_ENGINE_MODE = 'on';
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
  mocks.buildLearnerSnapshot.mockResolvedValue({ userId: 'user-1' });
  mocks.computePlan.mockReturnValue(plan);
  mocks.persistPlanSnapshot.mockResolvedValue('snapshot-1');
  mocks.recordRecommendationEvent.mockResolvedValue({ recorded: true });
  mocks.loadRecommendationHistory.mockResolvedValue([]);
});

afterEach(() => {
  delete process.env.RECOMMENDATION_ENGINE_MODE;
});

describe('POST /recommendations contract', () => {
  it('returns 401 before any recommendation work when the bearer token is missing', async () => {
    const handler = await loadHandler();
    const result = await handler(makeEvent({ action: 'plan' }));

    expect(result.statusCode).toBe(401);
    expect(bodyOf(result).error).toMatch(/missing bearer token/i);
    expect(mocks.getUser).not.toHaveBeenCalled();
    expect(mocks.buildLearnerSnapshot).not.toHaveBeenCalled();
  });

  it('returns 401 when Supabase rejects the token', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'invalid' } });
    const handler = await loadHandler();
    const result = await handler(makeEvent({ action: 'plan' }, { authorization: 'Bearer bad-token' }));

    expect(result.statusCode).toBe(401);
    expect(bodyOf(result).error).toMatch(/invalid token/i);
    expect(mocks.buildLearnerSnapshot).not.toHaveBeenCalled();
  });

  it('returns 400 for an unsupported action', async () => {
    const handler = await loadHandler();
    const result = await handler(makeEvent({ action: 'unknown' }, { authorization: 'Bearer token' }));

    expect(result.statusCode).toBe(400);
    expect(bodyOf(result).code).toBe('INVALID_REQUEST');
  });

  it('returns a plan, snapshot id and on engine mode for a valid plan request', async () => {
    const handler = await loadHandler();
    const result = await handler(makeEvent(
      { action: 'plan', trigger: 'daily_first_open' },
      { Authorization: 'Bearer token' },
    ));

    expect(result.statusCode).toBe(200);
    expect(bodyOf(result)).toEqual({
      plan,
      snapshotId: 'snapshot-1',
      engineMode: 'on',
    });
    expect(mocks.buildLearnerSnapshot).toHaveBeenCalledWith(
      expect.anything(),
      'user-1',
      expect.any(String),
      expect.objectContaining({ trigger: 'daily_first_open' }),
    );
  });

  it('does not read learner data for a plan request when the engine is off', async () => {
    process.env.RECOMMENDATION_ENGINE_MODE = 'off';
    const handler = await loadHandler();
    const result = await handler(makeEvent({ action: 'plan' }, { authorization: 'Bearer token' }));

    expect(result.statusCode).toBe(200);
    expect(bodyOf(result).engineMode).toBe('off');
    expect(bodyOf(result).snapshotId).toBeNull();
    expect(mocks.buildLearnerSnapshot).not.toHaveBeenCalled();
    expect(mocks.persistPlanSnapshot).not.toHaveBeenCalled();
  });

  it('records an event and treats an unknown action id as invalid input', async () => {
    mocks.recordRecommendationEvent.mockRejectedValue(
      Object.assign(new Error('Unknown actionId.'), { code: 'INVALID_REQUEST' }),
    );
    const handler = await loadHandler();
    const result = await handler(makeEvent({
      action: 'event',
      snapshotId: 'snapshot-1',
      actionId: 'missing-action',
      event: 'accepted',
      surface: 'next_step_card',
    }, { authorization: 'Bearer token' }));

    expect(result.statusCode).toBe(400);
    expect(bodyOf(result).code).toBe('INVALID_REQUEST');
  });

  it('returns recorded true for a duplicate event', async () => {
    const handler = await loadHandler();
    const result = await handler(makeEvent({
      action: 'event',
      snapshotId: 'snapshot-1',
      actionId: 'start_mode:practice',
      event: 'shown',
      surface: 'next_step_card',
    }, { authorization: 'Bearer token' }));

    expect(result.statusCode).toBe(200);
    expect(bodyOf(result)).toEqual({ recorded: true });
  });

  it('rejects history limits outside 1–365', async () => {
    const handler = await loadHandler();

    for (const limit of [0, 366]) {
      const result = await handler(makeEvent({ action: 'history', limit }, { authorization: 'Bearer token' }));
      expect(result.statusCode).toBe(400);
      expect(bodyOf(result).code).toBe('INVALID_REQUEST');
    }
    expect(mocks.loadRecommendationHistory).not.toHaveBeenCalled();
  });

  it('returns bounded history points', async () => {
    const points = [{
      createdAt: '2026-11-29T00:00:00.000Z',
      stage: 'foundation',
      coverage: 0.1,
      masteredItems: 1,
      poolSize: 128,
      testVersion: '2020',
      trigger: 'daily_first_open',
    }];
    mocks.loadRecommendationHistory.mockResolvedValue({ points });
    const handler = await loadHandler();
    const result = await handler(makeEvent({ action: 'history', limit: 30 }, { authorization: 'Bearer token' }));

    expect(result.statusCode).toBe(200);
    expect(bodyOf(result)).toEqual({ points });
    expect(mocks.loadRecommendationHistory).toHaveBeenCalledWith(expect.anything(), 'user-1', 30, undefined);
  });

  it('passes an optional testVersion filter to history', async () => {
    mocks.loadRecommendationHistory.mockResolvedValue({ points: [] });
    const handler = await loadHandler();
    const result = await handler(makeEvent(
      { action: 'history', limit: 30, testVersion: '2008' },
      { authorization: 'Bearer token' },
    ));

    expect(result.statusCode).toBe(200);
    expect(mocks.loadRecommendationHistory).toHaveBeenCalledWith(expect.anything(), 'user-1', 30, '2008');
  });

  it('returns a typed 500 code when the engine fails instead of fabricating a plan', async () => {
    mocks.computePlan.mockImplementation(() => {
      throw new Error('engine internals must not leak');
    });
    const handler = await loadHandler();
    const result = await handler(makeEvent({ action: 'plan' }, { authorization: 'Bearer token' }));

    expect(result.statusCode).toBe(500);
    expect(bodyOf(result).code).toBe('DOWNSTREAM_FAILURE');
    expect(bodyOf(result).error).not.toMatch(/internals/i);
  });
});
