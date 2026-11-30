// @vitest-environment node
// F-17 PR-H / PR-16a: protects the mode gate that decides whether live question
// selection comes from the engine schedulers or the neutral fallback.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  bedrockSend: vi.fn(),
  pollySend: vi.fn(),
  createClient: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  buildEnginePlan: vi.fn(),
  selectEngineQuestion: vi.fn(),
  selectEngineExamQuestion: vi.fn(),
  engineModeProgressStats: vi.fn(),
  engineExamLimits: vi.fn(),
  fallbackModeSelection: vi.fn(),
  fallbackExamSelection: vi.fn(),
  state: {
    exam: null as Record<string, unknown> | null,
    gradedAnswers: [] as Array<{ item_id: string; verdict: string }>,
    sessionRow: null as Record<string, unknown> | null,
    settings: null as Record<string, unknown> | null,
    updates: [] as Array<{
      table: string;
      payload: Record<string, unknown>;
      filters: Array<[string, unknown]>;
    }>,
  },
}));

vi.mock('@aws-sdk/client-bedrock-runtime', () => ({
  BedrockRuntimeClient: class { send = mocks.bedrockSend; },
  InvokeModelCommand: class { constructor(public input: unknown) {} },
}));

vi.mock('@aws-sdk/client-polly', () => ({
  PollyClient: class { send = mocks.pollySend; },
  SynthesizeSpeechCommand: class { constructor(public input: unknown) {} },
  VoiceId: {},
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: mocks.createClient,
  SupabaseClient: class {},
}));

vi.mock('../turn/engine-selection', () => ({
  buildEnginePlan: mocks.buildEnginePlan,
  selectEngineQuestion: mocks.selectEngineQuestion,
  selectEngineExamQuestion: mocks.selectEngineExamQuestion,
  engineModeProgressStats: mocks.engineModeProgressStats,
  engineExamLimits: mocks.engineExamLimits,
  fallbackModeSelection: mocks.fallbackModeSelection,
  fallbackExamSelection: mocks.fallbackExamSelection,
}));

import { handler } from '../handler';
import { allItems } from '../turn/bank';

const EXAM_ID = '11111111-1111-4111-8111-111111111111';
const LEGACY_LIMITS = {
  questionsAsked: 20,
  passMark: 12,
  failAtIncorrect: 9,
};

function examRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: EXAM_ID,
    test_version: '2020',
    status: 'in_progress',
    question_ids: [],
    current_index: 0,
    correct_count: 0,
    incorrect_count: 0,
    include_english_simulation: false,
    english_stage: 'none',
    reading_prompt_ids: [],
    writing_prompt_ids: [],
    reading_passed: null,
    writing_passed: null,
    report_markdown: null,
    ...overrides,
  };
}

function makeQuery(table: string) {
  const query: Record<string, unknown> = {};
  const filters: Array<[string, unknown]> = [];
  for (const method of ['select', 'neq', 'order', 'limit']) {
    query[method] = vi.fn(() => query);
  }
  for (const method of ['eq', 'in', 'gte', 'lte']) {
    query[method] = vi.fn((column: string, value: unknown) => {
      filters.push([column, value]);
      return query;
    });
  }
  query.not = vi.fn(() => query);
  query.insert = vi.fn((payload: Record<string, unknown>) => {
    mocks.state.updates.push({ table, payload, filters: [...filters] });
    return query;
  });
  query.update = vi.fn((payload: Record<string, unknown>) => {
    mocks.state.updates.push({ table, payload, filters: [...filters] });
    if (table === 'mock_exams' && mocks.state.exam) {
      mocks.state.exam = { ...mocks.state.exam, ...payload };
    }
    return query;
  });
  const resolveRow = () => {
    if (table === 'mock_exams') return { data: mocks.state.exam, error: null };
    if (table === 'mock_exam_answers') return { data: [], error: null };
    if (table === 'graded_answers') return { data: mocks.state.gradedAnswers, error: null };
    if (table === 'sessions') return { data: mocks.state.sessionRow, error: null };
    if (table === 'user_settings') return { data: mocks.state.settings, error: null };
    return { data: null, error: null };
  };
  query.maybeSingle = vi.fn(async () => resolveRow());
  query.single = vi.fn(async () => resolveRow());
  query.then = (onFulfilled: (value: unknown) => unknown) => Promise.resolve(resolveRow()).then(onFulfilled);
  return query;
}

function standardOpeningEvent() {
  return {
    httpMethod: 'POST',
    path: '/transcript',
    headers: {
      Authorization: 'Bearer test-token',
      'x-correlation-trace-id': 'prh-selection-routing',
    },
    body: JSON.stringify({
      transcript: 'I am ready to begin.',
      openingResponse: true,
      sessionId: 'session-1',
      simulationMode: 'standard',
      testVersion: '2020',
      examAction: 'resume',
      preferredLanguage: 'en-US',
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function practiceReadyEvent() {
  return {
    httpMethod: 'POST',
    path: '/transcript',
    headers: {
      Authorization: 'Bearer test-token',
      'x-correlation-trace-id': 'prh-selection-routing',
    },
    body: JSON.stringify({
      modeReady: true,
      sessionId: 'session-1',
      currentItemId: null,
      simulationMode: 'practice',
      testVersion: '2020',
      preferredLanguage: 'en-US',
    }),
  } as unknown as Parameters<typeof handler>[0];
}

async function responseBody(response: Awaited<ReturnType<typeof handler>>) {
  return JSON.parse(response.body) as { nextItemId: string | null };
}

describe('transcript handler — engine selection mode gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.RECOMMENDATION_ENGINE_MODE;
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'anon-key';
    mocks.state.exam = examRow();
    mocks.state.gradedAnswers = [];
    mocks.state.sessionRow = {
      id: 'session-1',
      current_goal: 'All focus areas',
      mode_goal_pending: false,
      mode_ready_pending: true,
      current_item_id: null,
    };
    mocks.state.settings = null;
    mocks.state.updates = [];
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mocks.from.mockImplementation(makeQuery);
    mocks.createClient.mockImplementation(() => ({
      auth: { getUser: mocks.getUser },
      from: mocks.from,
    }));
    mocks.bedrockSend.mockRejectedValue(new Error('bedrock unavailable in test'));
    mocks.pollySend.mockResolvedValue({
      AudioStream: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
    });
    mocks.buildEnginePlan.mockResolvedValue({});
    mocks.selectEngineQuestion.mockReturnValue(null);
    mocks.selectEngineExamQuestion.mockReturnValue(null);
    mocks.engineExamLimits.mockReturnValue(LEGACY_LIMITS);
    mocks.fallbackExamSelection.mockImplementation(({ version, askedItemIds }) =>
      allItems(version).find((item) => !askedItemIds.includes(item.id)) ?? null);
    mocks.fallbackModeSelection.mockImplementation(({ version }) => ({
      item: allItems(version)[0],
      cycleRestarted: false,
    }));
  });

  it('uses the engine Standard item only when the mode is on', async () => {
    const engineItem = allItems('2020')[10];
    mocks.selectEngineExamQuestion.mockReturnValue(engineItem);
    process.env.RECOMMENDATION_ENGINE_MODE = 'on';

    const response = await handler(standardOpeningEvent());

    expect(response.statusCode).toBe(200);
    expect(mocks.buildEnginePlan).toHaveBeenCalled();
    expect(mocks.selectEngineExamQuestion).toHaveBeenCalledWith(expect.objectContaining({
      seed: EXAM_ID,
    }));
    expect((await responseBody(response)).nextItemId).toBe(engineItem.id);
  });

  it.each(['off', 'shadow'] as const)(
    'uses bank-order Standard fallback in %s mode',
    async (mode) => {
      const engineItem = allItems('2020')[10];
      mocks.selectEngineExamQuestion.mockReturnValue(engineItem);
      process.env.RECOMMENDATION_ENGINE_MODE = mode;

      const response = await handler(standardOpeningEvent());

      expect(response.statusCode).toBe(200);
      expect(mocks.buildEnginePlan).not.toHaveBeenCalled();
      expect(mocks.selectEngineExamQuestion).not.toHaveBeenCalled();
      expect(mocks.fallbackExamSelection).toHaveBeenCalledWith(expect.objectContaining({
        version: '2020',
      }));
      const nextItemId = (await responseBody(response)).nextItemId;
      expect(nextItemId).toBe(allItems('2020')[0].id);
      expect(nextItemId).not.toBe(engineItem.id);
    },
  );

  it('uses the engine Practice item only when the mode is on', async () => {
    const engineItem = allItems('2020')[42];
    mocks.selectEngineQuestion.mockReturnValue({ item: engineItem, cycleRestarted: false });
    process.env.RECOMMENDATION_ENGINE_MODE = 'on';

    const response = await handler(practiceReadyEvent());

    expect(response.statusCode).toBe(200);
    expect(mocks.selectEngineQuestion).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'practice',
    }));
    expect((await responseBody(response)).nextItemId).toBe(engineItem.id);
  });

  it.each(['off', 'shadow'] as const)(
    'uses bank-order Practice fallback in %s mode',
    async (mode) => {
      const engineItem = allItems('2020')[42];
      mocks.selectEngineQuestion.mockReturnValue({ item: engineItem, cycleRestarted: false });
      process.env.RECOMMENDATION_ENGINE_MODE = mode;

      const response = await handler(practiceReadyEvent());

      expect(response.statusCode).toBe(200);
      expect(mocks.buildEnginePlan).not.toHaveBeenCalled();
      expect(mocks.selectEngineQuestion).not.toHaveBeenCalled();
      expect(mocks.fallbackModeSelection).toHaveBeenCalledWith(expect.objectContaining({
        version: '2020',
        focus: expect.objectContaining({ all: true }),
      }));
      const nextItemId = (await responseBody(response)).nextItemId;
      expect(nextItemId).toBe(allItems('2020')[0].id);
      expect(nextItemId).not.toBe(engineItem.id);
    },
  );
});
