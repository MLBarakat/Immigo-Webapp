// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  bedrockSend: vi.fn(),
  pollySend: vi.fn(),
  createClient: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  buildEnginePlan: vi.fn(),
  persistPlanSnapshot: vi.fn(),
  state: {
    exam: null as Record<string, unknown> | null,
    previousExam: null as Record<string, unknown> | null,
    priorEnglishRequest: null as Record<string, unknown> | null,
    answers: [] as Array<{ item_id: string; verdict: string }>,
    gradedAnswers: [] as Array<{ item_id?: string; verdict: string }>,
    activities: [] as Array<{ id: string; user_id: string; ended_at: string | null }>,
    sessions: [] as Array<{ id: string; local_date?: string }>,
    sessionRow: null as Record<string, unknown> | null,
    settings: null as Record<string, unknown> | null,
    updates: [] as Array<{
      table: string;
      payload: Record<string, unknown>;
      filters: Array<[string, unknown]>;
    }>,
    queries: [] as Array<{
      table: string;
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

vi.mock('../turn/engine-selection', async (importOriginal) => ({
  ...await importOriginal<typeof import('../turn/engine-selection')>(),
  buildEnginePlan: mocks.buildEnginePlan,
}));

vi.mock('../../shared/recommendation/io/persistence', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../shared/recommendation/io/persistence')>(),
  persistPlanSnapshot: mocks.persistPlanSnapshot,
}));

import { computePlan } from '../../shared/recommendation';
import { createEmptyLearnerSnapshot } from '../../shared/recommendation/io/snapshotBuilder';
import { handler } from '../handler';
import { allItems, getFirstQuestion, getStudyCategories, getStudyCategoryTitle } from '../turn/bank';
import { focusedItems, normalizeFocusCategoryId } from '../turn/focus';
import { pickEnglishExercisePrompts } from '../english-exercises';
import { ApiClient } from '../../../../src/services/apiClient';
import type { RecommendationPlan } from '../../shared/recommendation/types';

const FIRST_QUESTION = getFirstQuestion('2020');
const EXAM_ID = '11111111-1111-4111-8111-111111111111';
const STUDY_ITEM = allItems('2020').slice().sort((a, b) => (a.number ?? 0) - (b.number ?? 0))[9];

function examRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: EXAM_ID,
    test_version: '2020',
    status: 'in_progress',
    question_ids: [FIRST_QUESTION.id],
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

/**
 * Minimal Supabase fluent-query fake. The regression turn only reads the
 * mock_exams row; any other table resolves empty.
 */
function makeQuery(table: string) {
  const query: Record<string, unknown> = {};
  const filters: Array<[string, unknown]> = [];
  mocks.state.queries.push({ table, filters });
  let wantsReportedExam = false;
  for (const method of ['select', 'neq', 'order', 'limit']) {
    query[method] = vi.fn(() => query);
  }
  for (const method of ['eq', 'in', 'gte', 'lte', 'is']) {
    query[method] = vi.fn((column: string, value: unknown) => {
      filters.push([column, value]);
      return query;
    });
  }
  // The selector history query is the only mock_exams read that filters out
  // rows without a report; use it to distinguish the previous completed exam
  // from the current in-progress/new one.
  query.not = vi.fn(() => {
    if (table === 'mock_exams') wantsReportedExam = true;
    return query;
  });
  query.insert = vi.fn((payload: Record<string, unknown>) => {
    mocks.state.updates.push({ table, payload, filters: [...filters] });
    if (table === 'mock_exam_answers') {
      mocks.state.answers = [
        ...mocks.state.answers,
        { item_id: String(payload.item_id ?? ''), verdict: String(payload.verdict ?? '') },
      ];
    }
    if (table === 'mock_exams') {
      // A real PostgREST insert().select().single() returns the inserted row.
      mocks.state.exam = { ...payload };
    }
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
    if (table === 'mock_exams') {
      const row = wantsReportedExam ? mocks.state.previousExam : mocks.state.exam;
      // Emulate PostgREST equality filters for the status column so a row whose
      // status no longer matches the query (e.g. abandoned) resolves as absent.
      const statusFilter = filters.find(([column]) => column === 'status');
      const matchesStatus = !statusFilter || row?.status === statusFilter[1];
      return { data: matchesStatus ? row : null, error: null };
    }
    if (table === 'mock_exam_answers') return { data: mocks.state.answers, error: null };
    if (table === 'mock_exam_english_answers' && mocks.state.priorEnglishRequest) {
      return { data: mocks.state.priorEnglishRequest, error: null };
    }
    if (table === 'graded_answers') return { data: mocks.state.gradedAnswers, error: null };
    if (table === 'learning_activities') {
      const idFilter = filters.find(([column]) => column === 'id');
      const userFilter = filters.find(([column]) => column === 'user_id');
      const openFilter = filters.find(([column, filterValue]) => column === 'ended_at' && filterValue === null);
      const match = mocks.state.activities.find((activity) =>
        (!idFilter || activity.id === idFilter[1])
        && (!userFilter || activity.user_id === userFilter[1])
        && (!openFilter || activity.ended_at === null));
      return { data: match ?? null, error: null };
    }
    if (table === 'sessions') {
      return { data: mocks.state.sessionRow ?? mocks.state.sessions, error: null };
    }
    if (table === 'user_settings') return { data: mocks.state.settings, error: null };
    return { data: null, error: null };
  };
  query.maybeSingle = vi.fn(async () => {
    if (table === 'graded_answers') {
      return { data: mocks.state.gradedAnswers[0] ?? null, error: null };
    }
    if (table === 'sessions' && mocks.state.sessionRow) {
      return { data: mocks.state.sessionRow, error: null };
    }
    return resolveRow();
  });
  query.single = vi.fn(async () => resolveRow());
  // Supabase builders are thenable for queries used without .maybeSingle().
  query.then = (onFulfilled: (value: unknown) => unknown) => Promise.resolve(resolveRow()).then(onFulfilled);
  return query;
}

function transcribeEvent(): Parameters<typeof handler>[0] {
  return {
    httpMethod: 'POST',
    path: '/transcript',
    headers: {
      Authorization: 'Bearer test-token',
      'x-correlation-trace-id': 'trace-regression',
    },
    body: JSON.stringify({
      transcript: 'One hundred',
      sessionId: 'session-1',
      currentItemId: FIRST_QUESTION.id,
      examRunId: EXAM_ID,
      simulationMode: 'standard',
      testVersion: '2020',
      inputMethod: 'voice',
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function practiceEvidenceEvent(overrides: Record<string, unknown> = {}): Parameters<typeof handler>[0] {
  const event = transcribeEvent();
  return {
    ...event,
    body: JSON.stringify({
      transcript: 'Republic',
      sessionId: 'session-1',
      currentItemId: FIRST_QUESTION.id,
      simulationMode: 'practice',
      testVersion: '2020',
      inputMethod: 'voice',
      preferredLanguage: 'en-US',
      ...overrides,
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function gradedInsertPayload(): Record<string, unknown> | undefined {
  return mocks.state.updates.find((update) => update.table === 'graded_answers')?.payload;
}

function latestExamUpdate(): Record<string, unknown> | undefined {
  return [...mocks.state.updates].reverse().find((update) => update.table === 'mock_exams')?.payload;
}

const ACTIVITY_ID = '22222222-2222-4222-8222-222222222222';

function applyLatestSessionUpdate(): void {
  const latest = [...mocks.state.updates].reverse().find((update) => update.table === 'sessions');
  if (latest) {
    mocks.state.sessionRow = { ...(mocks.state.sessionRow ?? {}), ...latest.payload };
  }
}

function standardInterviewStartEvent(
  examAction: 'new' | 'resume',
  overrides: Record<string, unknown> = {},
): Parameters<typeof handler>[0] {
  const event = transcribeEvent();
  return {
    ...event,
    body: JSON.stringify({
      sessionStart: true,
      sessionId: 'session-1',
      simulationMode: 'standard',
      testVersion: '2020',
      examAction,
      preferredLanguage: 'en-US',
      localHour: 9,
      ...overrides,
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function standardOpeningEvent(examAction: 'new' | 'resume' = 'resume'): Parameters<typeof handler>[0] {
  const event = transcribeEvent();
  return {
    ...event,
    body: JSON.stringify({
      transcript: 'I am ready to begin.',
      openingResponse: true,
      sessionId: 'session-1',
      simulationMode: 'standard',
      testVersion: '2020',
      examAction,
      preferredLanguage: 'en-US',
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function speechSynthesisEvent(overrides: Record<string, unknown> = {}): Parameters<typeof handler>[0] {
  const event = transcribeEvent();
  return {
    ...event,
    body: JSON.stringify({
      speechSynthesis: true,
      speechText: "Today's progress: 8 of 10 correct (80%).",
      simulationMode: 'practice',
      preferredLanguage: 'en-US',
      ...overrides,
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function examReviewEvent(): Parameters<typeof handler>[0] {
  const event = transcribeEvent();
  return {
    ...event,
    body: JSON.stringify({
      examReview: true,
      examId: EXAM_ID,
      preferredLanguage: 'en-US',
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function progressEvent(overrides: Record<string, unknown> = {}): Parameters<typeof handler>[0] {
  const event = transcribeEvent();
  return {
    ...event,
    body: JSON.stringify({
      transcript: 'Can you give me a progress report?',
      sessionId: 'session-1',
      simulationMode: 'practice',
      testVersion: '2020',
      preferredLanguage: 'en-US',
      ...overrides,
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function modeTransitionEvent(
  simulationMode: 'practice' | 'study' | 'standard',
  overrides: Record<string, unknown> = {},
): Parameters<typeof handler>[0] {
  const event = transcribeEvent();
  return {
    ...event,
    body: JSON.stringify({
      modeTransition: true,
      sessionId: 'session-1',
      currentItemId: null,
      simulationMode,
      testVersion: '2020',
      preferredLanguage: 'en-US',
      ...overrides,
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function modeGoalResponseEvent(overrides: Record<string, unknown> = {}): Parameters<typeof handler>[0] {
  const event = transcribeEvent();
  return {
    ...event,
    body: JSON.stringify({
      transcript: 'Geography',
      sessionId: 'session-1',
      currentItemId: null,
      simulationMode: 'practice',
      testVersion: '2020',
      preferredLanguage: 'en-US',
      modeGoalResponse: true,
      ...overrides,
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function modeReadyEvent(overrides: Record<string, unknown> = {}): Parameters<typeof handler>[0] {
  const event = transcribeEvent();
  return {
    ...event,
    body: JSON.stringify({
      transcript: 'Ready',
      sessionId: 'session-1',
      currentItemId: null,
      simulationMode: 'practice',
      testVersion: '2020',
      preferredLanguage: 'en-US',
      modeReady: true,
      ...overrides,
    }),
  } as unknown as Parameters<typeof handler>[0];
}

function bedrockText(text: string) {
  return {
    body: new TextEncoder().encode(JSON.stringify({
      content: [{ type: 'text', text }],
    })),
  };
}

describe('transcript handler — mock exam civics phase routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RECOMMENDATION_ENGINE_MODE = 'off';
    mocks.persistPlanSnapshot.mockResolvedValue('snapshot-1');
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'anon-key';
    mocks.state.exam = examRow();
    mocks.state.previousExam = null;
    mocks.state.priorEnglishRequest = null;
    mocks.state.answers = [];
    mocks.state.gradedAnswers = [];
    mocks.state.activities = [];
    mocks.state.sessions = [];
    mocks.state.sessionRow = null;
    mocks.state.settings = null;
    mocks.state.updates = [];
    mocks.state.queries = [];
    mocks.rpc.mockReset();
    mocks.rpc.mockImplementation((fn: string, params: Record<string, unknown>) => {
      if (fn !== 'start_mock_exam') return { data: null, error: null };
      if (mocks.state.exam && mocks.state.exam.status === 'in_progress') {
        mocks.state.exam = { ...mocks.state.exam, status: 'abandoned' };
      }
      const created = {
        id: params.p_exam_id,
        test_version: params.p_test_version,
        status: 'in_progress',
        question_ids: [params.p_first_question_id],
        current_index: 0,
        correct_count: 0,
        incorrect_count: 0,
        include_english_simulation: params.p_include_english_simulation,
        english_stage: 'none',
        reading_prompt_ids: params.p_reading_prompt_ids ?? [],
        writing_prompt_ids: params.p_writing_prompt_ids ?? [],
        reading_passed: null,
        writing_passed: null,
        duration_seconds: null,
        updated_at: new Date().toISOString(),
      };
      mocks.state.exam = created;
      return { data: created, error: null };
    });
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mocks.from.mockImplementation(makeQuery);
    mocks.createClient.mockImplementation(() => ({
      auth: { getUser: mocks.getUser },
      from: mocks.from,
      rpc: mocks.rpc,
    }));
    // Model failure is fine here: interpret() safe-fails, but only if the turn
    // actually reaches the civics grading path instead of the English handler.
    mocks.bedrockSend.mockRejectedValue(new Error('bedrock unavailable in test'));
    mocks.pollySend.mockResolvedValue({
      AudioStream: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
    });
  });

  it('grades a civics answer when an in-progress exam is still in english_stage=none', async () => {
    const response = await handler(transcribeEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string; nextItemId: string | null };
    expect(body.responseText.length).toBeGreaterThan(0);
    expect(body.nextItemId).toBe(FIRST_QUESTION.id);
    // The turn must have consulted the exam stage, then fallen through to the
    // normal turn path. Before the fix this returned 500 with
    // "Mock exam is not waiting for an English exercise (stage=none)".
    expect(mocks.from).toHaveBeenCalledWith('mock_exams');
    expect(mocks.from).not.toHaveBeenCalledWith('mock_exam_english_answers');
  });

  it('grades a dynamic civics answer using the authenticated user state', async () => {
    mocks.state.exam = examRow({
      question_ids: ['q-023', 'q-024'],
      current_index: 0,
    });
    mocks.state.settings = { location_state: 'AL' };
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: 'q-023',
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: 'Thanks for your answer.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.currentItemId = 'q-023';
    request.transcript = 'Katie Britt';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    expect(mocks.from).toHaveBeenCalledWith('user_settings');
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'graded_answers',
      payload: expect.objectContaining({ item_id: 'q-023', verdict: 'correct' }),
    }));
  });

  it('replaces a Standard officer reply that states an acceptable answer', async () => {
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: 'The answer is a republic, of course.',
    })));

    const response = await handler(transcribeEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain('Thank you.');
    expect(body.responseText).not.toMatch(/republic/i);
  });

  it('replaces a Standard officer reply longer than 25 words', async () => {
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: Array.from({ length: 26 }, () => 'kindly').join(' '),
    })));

    const response = await handler(transcribeEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain('Thank you.');
    expect(body.responseText).not.toContain('kindly');
  });

  it('keeps the Correct prefix for a short, answer-free Standard reply', async () => {
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'Republic';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string; verdict: string | null };
    expect(body.verdict).toBe('correct');
    expect(body.responseText).toContain('Correct.');
    expect(body.responseText).not.toContain('Thank you.');
  });

  it('leaves Practice officer replies unguarded', async () => {
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct. Republic is right.',
    })));

    const response = await handler(practiceEvidenceEvent({ transcript: 'Republic' }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain('Republic');
    expect(body.responseText).not.toContain('Thank you.');
  });

  it('PLAN-REC-01 PR-02 hard stop: writes Standard answers to graded_answers with mode and version', async () => {
    mocks.state.exam = examRow({
      question_ids: ['q-023', 'q-024'],
      current_index: 0,
    });
    mocks.state.settings = { location_state: 'AL' };
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: 'q-023',
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: 'Thanks for your answer.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.currentItemId = 'q-023';
    request.transcript = 'Katie Britt';
    await handler({ ...event, body: JSON.stringify(request) });

    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'graded_answers',
      payload: expect.objectContaining({
        user_id: 'user-1',
        session_id: 'session-1',
        item_id: 'q-023',
        verdict: 'correct',
        simulation_mode: 'standard',
        test_version: '2020',
      }),
    }));
  });

  it('PLAN-REC-01 PR-04 M2 writes first-attempt text evidence and resets counters on advance', async () => {
    mocks.state.sessionRow = {
      id: 'session-1',
      current_item_id: FIRST_QUESTION.id,
      current_item_attempts: 0,
      current_item_hint_used: false,
    };
    mocks.state.gradedAnswers = [{ item_id: FIRST_QUESTION.id, verdict: 'correct' }];
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: 'Thanks for your answer.',
    })));

    const response = await handler(practiceEvidenceEvent({ inputMethod: 'text' }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { nextItemId: string | null };
    expect(gradedInsertPayload()).toEqual(expect.objectContaining({
      item_id: FIRST_QUESTION.id,
      attempt_number: 1,
      input_method: 'text',
      used_hint: false,
      reasked: false,
    }));
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'sessions',
      payload: expect.objectContaining({
        current_item_id: body.nextItemId,
        current_item_attempts: 0,
        current_item_hint_used: false,
      }),
    }));
  });

  it('PLAN-REC-01 PR-04 M2 carries a persisted hint into the later graded answer', async () => {
    mocks.state.sessionRow = {
      id: 'session-1',
      current_item_id: FIRST_QUESTION.id,
      current_item_attempts: 1,
      current_item_hint_used: false,
    };
    mocks.bedrockSend
      .mockResolvedValueOnce(bedrockText(JSON.stringify({
        intent: 'hint',
        targetItemId: null,
        grade: null,
        reply: 'Think about the branch of government that makes laws.',
      })))
      .mockResolvedValueOnce(bedrockText(JSON.stringify({
        intent: 'answer',
        targetItemId: FIRST_QUESTION.id,
        grade: { verdict: 'incorrect', matchedAnswer: null },
        reply: 'That is right.',
      })));

    const hintResponse = await handler(practiceEvidenceEvent({ transcript: 'Can you give me a hint?' }));
    expect(hintResponse.statusCode).toBe(200);
    expect(gradedInsertPayload()).toBeUndefined();
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'sessions',
      payload: expect.objectContaining({
        current_item_attempts: 1,
        current_item_hint_used: true,
      }),
    }));

    applyLatestSessionUpdate();
    await handler(practiceEvidenceEvent({ transcript: 'Republic' }));

    expect(gradedInsertPayload()).toEqual(expect.objectContaining({
      attempt_number: 2,
      input_method: 'voice',
      used_hint: true,
      reasked: false,
    }));
  });

  it('PLAN-REC-01 PR-04 M2 increments a practice retry and marks the committed re-ask', async () => {
    mocks.state.sessionRow = {
      id: 'session-1',
      current_item_id: FIRST_QUESTION.id,
      current_item_attempts: 0,
      current_item_hint_used: false,
    };
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: 'Not quite.',
    })));

    const retryResponse = await handler(practiceEvidenceEvent({ transcript: 'Repubxxx' }));
    expect(retryResponse.statusCode).toBe(200);
    const retryBody = JSON.parse(retryResponse.body) as { needsConfirmation: boolean };
    expect(retryBody.needsConfirmation).toBe(true);
    expect(gradedInsertPayload()).toBeUndefined();
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'sessions',
      payload: expect.objectContaining({ current_item_attempts: 1 }),
    }));

    applyLatestSessionUpdate();
    await handler(practiceEvidenceEvent({
      transcript: 'Repubxxx',
      confirmationRetry: true,
    }));

    expect(gradedInsertPayload()).toEqual(expect.objectContaining({
      attempt_number: 2,
      input_method: 'voice',
      used_hint: false,
      reasked: true,
    }));
  });

  it('uses the localized Standard transition and keeps the official question in English', async () => {
    mocks.state.exam = examRow({
      question_ids: [FIRST_QUESTION.id],
      current_index: 0,
    });
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'Republic';
    request.preferredLanguage = 'es-ES';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string; nextQuestion: string | null };
    expect(body.responseText).toContain('Pregunta 2: ');
    expect(body.nextQuestion).toBeTruthy();
    expect(body.responseText).toContain(body.nextQuestion as string);
    expect(body.responseText).not.toContain('Siguiente pregunta: ');
  });

  it('uses a verdict-aware localized fallback when the model feedback is only a question', async () => {
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: '¿Puedes explicar por qué?',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'Republic';
    request.simulationMode = 'practice';
    request.currentItemId = FIRST_QUESTION.id;
    request.preferredLanguage = 'es-ES';
    delete request.examRunId;
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string; verdict: string | null };
    expect(body.verdict).toBe('correct');
    expect(body.responseText).toContain('Es correcto. Continuemos.');
    expect(body.responseText).not.toContain('¿Puedes explicar por qué?');
  });

  it('uses the warm near-miss retry in Practice without committing a grade', async () => {
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: 'Not quite.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'representative demo crazy';
    request.simulationMode = 'practice';
    request.currentItemId = FIRST_QUESTION.id;
    delete request.examRunId;
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      verdict: string | null;
      needsConfirmation: boolean;
      nextItemId: string | null;
    };
    expect(body.responseText).toContain("You're close — try once more, or ask me for a hint.");
    expect(body.verdict).toBeNull();
    expect(body.needsConfirmation).toBe(true);
    expect(body.nextItemId).toBe(FIRST_QUESTION.id);
    expect(mocks.state.updates).not.toContainEqual(expect.objectContaining({ table: 'graded_answers' }));
  });

  it('keeps the generic Practice retry line for a far-miss', async () => {
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: 'Not quite.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'jefferson';
    request.simulationMode = 'practice';
    request.currentItemId = FIRST_QUESTION.id;
    delete request.examRunId;
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain("That's not quite right. Try once more, or ask me for a hint.");
    expect(body.responseText).not.toContain("You're close");
  });

  it('localizes the deterministic legal-advice refusal in Practice', async () => {
    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'Will my arrest record affect my citizenship?';
    request.simulationMode = 'practice';
    request.currentItemId = FIRST_QUESTION.id;
    request.preferredLanguage = 'fr-FR';
    delete request.examRunId;
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain('conseil juridique');
  });

  it('localizes the silence nudge', async () => {
    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    delete request.transcript;
    delete request.examRunId;
    request.silenceNudge = true;
    request.simulationMode = 'practice';
    request.currentItemId = FIRST_QUESTION.id;
    request.preferredLanguage = 'fr-FR';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string; nextQuestion: string | null };
    expect(body.responseText).toContain('Prenez votre temps. Revenons à la question : ');
    expect(body.responseText).toContain(body.nextQuestion as string);
  });

  it('localizes the first Practice question framing', async () => {
    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'I am ready to begin.';
    delete request.examRunId;
    request.openingResponse = true;
    request.simulationMode = 'practice';
    request.currentItemId = null;
    request.preferredLanguage = 'es-ES';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string; nextQuestion: string | null };
    expect(body.responseText).toContain('La primera pregunta es: ');
    expect(body.responseText).toContain(body.nextQuestion as string);
  });

  it('appends exactly one dynamically chosen question to the asked list per turn', async () => {
    mocks.state.exam = examRow({
      question_ids: [FIRST_QUESTION.id],
      current_index: 0,
    });
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'Republic';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const update = mocks.state.updates.find(
      entry => entry.table === 'mock_exams'
        && Array.isArray(entry.payload.question_ids)
        && entry.payload.current_index === 1,
    );
    expect(update).toBeDefined();
    const questionIds = update?.payload.question_ids as string[];
    expect(questionIds).toHaveLength(2);
    expect(questionIds[0]).toBe(FIRST_QUESTION.id);
    expect(questionIds[1]).not.toBe(FIRST_QUESTION.id);
  });

  it('starts English reading only after the civics pass threshold is reached', async () => {
    const readingPromptIds = pickEnglishExercisePrompts('reading');
    mocks.state.exam = examRow({
      question_ids: [FIRST_QUESTION.id],
      current_index: 0,
      correct_count: 11,
      incorrect_count: 0,
      include_english_simulation: true,
      reading_prompt_ids: readingPromptIds,
    });
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'Republic';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      examCompleted: boolean;
      examStage: string | null;
      nextQuestion: string | null;
    };
    expect(body.examCompleted).toBe(false);
    expect(body.examStage).toBe('reading');
    expect(body.nextQuestion).toBeTruthy();
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'mock_exams',
      payload: expect.objectContaining({ english_stage: 'reading' }),
    }));
  });

  it('localizes the English reading transition while keeping the exercise prompt in English', async () => {
    const readingPromptIds = pickEnglishExercisePrompts('reading');
    mocks.state.exam = examRow({
      question_ids: [FIRST_QUESTION.id],
      current_index: 0,
      correct_count: 11,
      incorrect_count: 0,
      include_english_simulation: true,
      reading_prompt_ids: readingPromptIds,
    });
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'Republic';
    request.preferredLanguage = 'es-ES';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      examStage: string | null;
      assistantSegments: string[];
      nextQuestion: string | null;
    };
    expect(body.examStage).toBe('reading');
    const transition = body.assistantSegments.find(segment =>
      segment.includes('Has terminado las preguntas de educación cívica.'));
    expect(transition).toBeDefined();
    expect(transition).toContain('práctica de lectura en inglés');
    expect(body.assistantSegments.join(' ')).not.toContain('You have finished the civics questions');
    // The exercise sentence is exam content and must remain English.
    expect(body.nextQuestion).toBeTruthy();
  });

  it('skips the English reading section without recording a verdict', async () => {
    const readingPromptIds = pickEnglishExercisePrompts('reading');
    const writingPromptIds = pickEnglishExercisePrompts('writing');
    mocks.state.exam = examRow({
      question_ids: [FIRST_QUESTION.id],
      current_index: 0,
      correct_count: 11,
      incorrect_count: 0,
      include_english_simulation: true,
      reading_prompt_ids: readingPromptIds,
      writing_prompt_ids: writingPromptIds,
      english_stage: 'reading',
    });

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'whatever';
    request.skipEnglishExercise = true;
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      examStage: string | null;
      nextQuestion: string | null;
      examReport: string | null;
    };
    expect(body.examStage).toBe('writing');
    expect(body.nextQuestion).toBeTruthy();
    expect(body.examReport).toBeNull();
    // Skipping must not record an English answer row.
    expect(mocks.state.updates).not.toContainEqual(expect.objectContaining({
      table: 'mock_exam_english_answers',
    }));
    // Reading is marked skipped (not passed), and the stage advances to writing.
    // PR-3 (4.2): outcome column written instead of reading_passed.
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'mock_exams',
      payload: expect.objectContaining({ reading_outcome: 'skipped', english_stage: 'writing' }),
    }));
  });

  it('does not administer English when civics ends at the fail threshold', async () => {
    const readingPromptIds = pickEnglishExercisePrompts('reading');
    mocks.state.exam = examRow({
      question_ids: [FIRST_QUESTION.id],
      current_index: 0,
      correct_count: 0,
      incorrect_count: 8,
      include_english_simulation: true,
      reading_prompt_ids: readingPromptIds,
    });
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: 'Thanks for trying.',
    })));

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'I am not sure';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      examCompleted: boolean;
      examReviewId: string | null;
      nextItemId: string | null;
      assistantSegments: string[];
    };
    expect(body.examCompleted).toBe(true);
    expect(body.examReviewId).toBe(EXAM_ID);
    expect(body.nextItemId).toBeNull();
    expect(body.assistantSegments.join(' ')).not.toMatch(/English reading/i);
    expect(mocks.state.updates).not.toContainEqual(expect.objectContaining({
      table: 'mock_exams',
      payload: expect.objectContaining({ english_stage: 'reading' }),
    }));
  });

  it('still routes to the English exercise path while the exam is in stage=reading', async () => {
    const readingPromptId = pickEnglishExercisePrompts('reading')[0];
    mocks.state.exam = examRow({
      english_stage: 'reading',
      reading_prompt_ids: [readingPromptId],
      include_english_simulation: true,
    });
    // A prior submission for this request id short-circuits the handler with
    // the cached feedback + the current prompt (idempotent retry path).
    mocks.state.priorEnglishRequest = { section: 'reading', feedback: 'Nice reading.' };

    const response = await handler(transcribeEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      examStage: string | null;
      nextQuestion: string | null;
    };
    expect(body.examStage).toBe('reading');
    expect(body.responseText).toContain('Nice reading.');
    expect(body.nextQuestion).toBeTruthy();
    expect(mocks.from).toHaveBeenCalledWith('mock_exam_english_answers');
  });

  it.each(['new', 'resume'] as const)(
    'shows the first-time rules card and waits for Ready for the %s action',
    async (examAction) => {
      const response = await handler(standardInterviewStartEvent(examAction));

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body) as {
        responseText: string;
        audioData: string;
        assistantSegments: string[];
        nextItemId: string | null;
        examIntro: { kind: string; icebreaker: string; facts: string; readyPrompt: string } | null;
      };
      expect(body.examIntro?.kind).toBe('first-time');
      expect(body.responseText).toContain('Good morning.');
      expect(body.responseText).toContain('My name is Officer Ruth, and I will be conducting your interview.');
      expect(body.responseText).toContain('up to 20 civics questions');
      expect(body.responseText).toContain('You pass with 12 correct answers');
      expect(body.responseText).toContain('ends early at 12 correct or 9 incorrect');
      expect(body.responseText).toContain('Civics test: 2020 version.');
      expect(body.responseText).not.toContain('You can answer by speaking or typing.');
      expect(body.responseText).toContain("The officer won't give hints. You'll see feedback in your report afterwards.");
      expect(body.responseText).toContain('8 USCIS civics topics');
      expect(body.responseText).not.toContain('nine USCIS civics topics');
      expect(body.responseText).toContain('When you are ready, choose Speak to answer in your own voice or Type to key in your answer.');
      expect(body.responseText).not.toContain('Choose Ready to begin.');
      expect(body.responseText).not.toContain('When you are ready, choose Ready.');
      expect(body.responseText).not.toContain(FIRST_QUESTION.question);
      expect(body.nextItemId).toBeNull();
      expect(body.assistantSegments).toHaveLength(1);
      expect(body.assistantSegments[0]).toBe(body.responseText);
      expect(body.assistantSegments[0]).toContain(body.examIntro?.icebreaker ?? '');
      expect(body.assistantSegments[0]).toContain('up to 20 civics questions');
      expect(body.assistantSegments[0]).toContain('8 USCIS civics topics');
      expect(body.assistantSegments[0]).toContain('When you are ready, choose Speak to answer in your own voice or Type to key in your answer.');
      expect(body.audioData).toBe('');
      expect(mocks.pollySend).not.toHaveBeenCalled();
    }
  );

  it('states the 2008 bank topic count in the first-time rules', async () => {
    const response = await handler(standardInterviewStartEvent('new', { testVersion: '2008' }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain('Civics test: 2008 version.');
    expect(body.responseText).toContain('9 USCIS civics topics');
    expect(body.responseText).not.toContain('8 USCIS civics topics');
  });

  it('uses a deterministic, digit-free greeting and officer line when the model is unavailable', async () => {
    const response = await handler(standardInterviewStartEvent('new'));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      examIntro: { kind: string; icebreaker: string } | null;
    };
    expect(body.examIntro?.icebreaker).toBe(
      'Good morning. My name is Officer Ruth, and I will be conducting your interview.'
    );
    expect(body.examIntro?.icebreaker).not.toMatch(/\d/);
  });

  it.each([
    [0, 'Good morning.'],
    [11, 'Good morning.'],
    [12, 'Good afternoon.'],
    [17, 'Good afternoon.'],
    [18, 'Good evening.'],
    [23, 'Good evening.'],
  ])('greets the device-local hour %i with %s', async (localHour, greeting) => {
    const response = await handler(standardInterviewStartEvent('new', { localHour }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText.startsWith(greeting)).toBe(true);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['out of range', 24],
    ['negative', -1],
    ['fractional', 9.5],
    ['not a number', 'nine'],
  ])('falls back to the neutral greeting for a %s local hour', async (_label, localHour) => {
    const response = await handler(standardInterviewStartEvent('new', { localHour }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText.startsWith('Hello.')).toBe(true);
  });

  it('names the officer from the resolved Polly voice, including legacy aliases', async () => {
    const matthew = await handler(standardInterviewStartEvent('new', { voiceId: 'Matthew' }));
    expect(JSON.parse(matthew.body).responseText).toContain(
      'My name is Officer Matthew, and I will be conducting your interview.'
    );

    const legacy = await handler(standardInterviewStartEvent('new', { voiceId: 'Joanna' }));
    expect(JSON.parse(legacy.body).responseText).toContain(
      'My name is Officer Ruth, and I will be conducting your interview.'
    );
  });

  it('keeps the Standard first message English even when the UI language is not English', async () => {
    const response = await handler(standardInterviewStartEvent('new', { preferredLanguage: 'es-ES' }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain('My name is Officer Mía, and I will be conducting your interview.');
    expect(body.responseText).toContain('When you are ready, choose Speak to answer in your own voice or Type to key in your answer.');
    expect(body.responseText).not.toContain('Me llamo');
    expect(body.responseText).not.toContain('Elige Hablar');
  });

  it('summarises the last completed interview before asking for Ready', async () => {
    mocks.state.previousExam = examRow({
      id: '22222222-2222-4222-8222-222222222222',
      status: 'completed',
      correct_count: 14,
      incorrect_count: 3,
      question_ids: allItems('2020').slice(0, 17).map(item => item.id),
      report_markdown: '17 civics answers were graded.',
    });

    const response = await handler(standardInterviewStartEvent('new'));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      assistantSegments: string[];
      nextItemId: string | null;
      examIntro: { kind: string; facts: string } | null;
    };
    expect(body.examIntro?.kind).toBe('returning');
    expect(body.responseText).toContain('Good morning.');
    expect(body.responseText).toContain('My name is Officer Ruth, and I will be conducting your interview.');
    expect(body.responseText).toContain('Last time you answered 14 correctly and 3 incorrectly (17 answers).');
    expect(body.responseText).toContain('You reached the passing threshold that time.');
    expect(body.responseText).toContain('The interview ended early when a threshold was reached.');
    expect(body.responseText).toContain('up to 20 civics questions');
    expect(body.responseText).toContain('When you are ready, choose Speak to answer in your own voice or Type to key in your answer.');
    expect(body.responseText).not.toMatch(/failed/i);
    expect(body.nextItemId).toBeNull();
    expect(body.assistantSegments).toHaveLength(1);
    expect(body.assistantSegments[0]).toBe(body.responseText);
  });

  it('reads only completed interviews when building the returning intro and mastery history', async () => {
    const response = await handler(standardInterviewStartEvent('new'));

    expect(response.statusCode).toBe(200);
    const completedReads = mocks.state.queries.filter(query =>
      query.table === 'mock_exams'
      && query.filters.some(([column, value]) => column === 'status' && value === 'completed'));
    expect(completedReads.length).toBeGreaterThan(0);
    expect(mocks.state.queries.some(query =>
      query.table === 'mock_exams'
      && query.filters.some(([column, value]) => column === 'status' && value === 'abandoned'))).toBe(false);
  });

  it('PLAN-REC-01 PR-02 L-06 pins the exam-history mastery boundary at attempts>=3 and accuracy>0.85', async () => {
    const boundaryItem = allItems('2020')[0];
    mocks.state.exam = examRow({ question_ids: [], current_index: 0 });
    mocks.state.gradedAnswers = allItems('2020').flatMap(item => [
      { item_id: item.id, verdict: 'correct' },
      { item_id: item.id, verdict: 'correct' },
      { item_id: item.id, verdict: 'correct' },
    ]);
    // 17/20 is exactly 0.85. It stays weak only because the loader uses > 0.85;
    // changing that to >= would move it into the review pool.
    mocks.state.gradedAnswers.push(
      ...Array.from({ length: 3 }, () => ({ item_id: boundaryItem.id, verdict: 'incorrect' })),
    );

    const response = await handler(standardOpeningEvent('resume'));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { nextItemId: string | null };
    expect(body.nextItemId).toBe(boundaryItem.id);
  });

  it('says the previous interview did not reach the passing threshold without calling it a failure', async () => {
    mocks.state.previousExam = examRow({
      id: '33333333-3333-4333-8333-333333333333',
      status: 'completed',
      correct_count: 3,
      incorrect_count: 9,
      question_ids: allItems('2020').slice(0, 12).map(item => item.id),
      report_markdown: '12 civics answers were graded.',
    });

    const response = await handler(standardInterviewStartEvent('new'));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      examIntro: { kind: string; facts: string } | null;
    };
    expect(body.examIntro?.kind).toBe('returning');
    expect(body.responseText).toContain('You did not reach the passing threshold that time.');
    expect(body.responseText).toContain('The interview ended early when a threshold was reached.');
    expect(body.responseText).not.toMatch(/failed/i);
  });

  it('resumes a mid-interview attempt with one resume intro bubble and the current question', async () => {
    const items = allItems('2020');
    mocks.state.exam = examRow({
      question_ids: [items[0].id, items[1].id],
      current_index: 1,
      correct_count: 2,
      incorrect_count: 1,
    });

    const response = await handler(standardInterviewStartEvent('resume'));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      assistantSegments: string[];
      nextItemId: string | null;
      examIntro: { kind: string } | null;
    };
    expect(body.examIntro?.kind).toBe('resume');
    expect(body.assistantSegments).toHaveLength(2);
    expect(body.assistantSegments[0]).toContain('Welcome back.');
    expect(body.assistantSegments[0]).toContain('My name is Officer Ruth');
    expect(body.assistantSegments[0]).toContain('You have answered 3 questions: 2 correct and 1 incorrect.');
    expect(body.assistantSegments[0]).not.toContain(items[1].question);
    expect(body.assistantSegments[1]).toBe(items[1].question);
    expect(body.nextItemId).toBe(items[1].id);
  });

  it('asks the first question only after the Ready action', async () => {
    const response = await handler({
      ...transcribeEvent(),
      body: JSON.stringify({
        transcript: 'Ready',
        openingResponse: true,
        sessionId: 'session-1',
        simulationMode: 'standard',
        testVersion: '2020',
        examRunId: EXAM_ID,
        preferredLanguage: 'en-US',
      }),
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      assistantSegments: string[];
      nextItemId: string | null;
    };
    expect(body.responseText).toBe(FIRST_QUESTION.question);
    expect(body.assistantSegments).toEqual([FIRST_QUESTION.question]);
    expect(body.nextItemId).toBe(FIRST_QUESTION.id);
    expect(mocks.bedrockSend).not.toHaveBeenCalled();
  });

  it('abandons every previously unfinished Standard Interview when a new one starts', async () => {
    mocks.state.exam = examRow({ id: '33333333-3333-4333-8333-333333333333' });

    const response = await handler(standardInterviewStartEvent('new'));

    expect(response.statusCode).toBe(200);
    // A-8: the abandon happens inside the atomic start_mock_exam function,
    // not as a separate table update. The old exam must no longer be in progress.
    expect(mocks.state.exam?.id).not.toBe('33333333-3333-4333-8333-333333333333');
    expect(mocks.state.exam?.status).toBe('in_progress');
    expect(mocks.rpc).toHaveBeenCalledWith('start_mock_exam', expect.anything());
    expect(mocks.state.updates.some(update => update.payload.status === 'completed')).toBe(false);
  });

  it('announces completion with a neutral threshold result and sends one warm summary bubble without a question review', async () => {
    mocks.state.exam = examRow({
      question_ids: [FIRST_QUESTION.id],
      current_index: 0,
      correct_count: 3,
      incorrect_count: 8,
      include_english_simulation: true,
    });
    mocks.state.answers = [{ item_id: FIRST_QUESTION.id, verdict: 'incorrect' }];
    let bedrockCalls = 0;
    mocks.bedrockSend.mockImplementation(async () => {
      bedrockCalls += 1;
      if (bedrockCalls === 1) {
        return bedrockText(JSON.stringify({
          intent: 'answer',
          targetItemId: null,
          grade: { verdict: 'incorrect', matchedAnswer: null },
          reply: 'Thanks for giving that a try.',
        }));
      }
      throw new Error('summary model unavailable in test');
    });

    const response = await handler(transcribeEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      assistantSegments: string[];
      examCompleted: boolean;
      examReviewId: string | null;
      examReport: string | null;
    };
    expect(body.examCompleted).toBe(true);
    expect(body.examReviewId).toBe(EXAM_ID);
    expect(body.assistantSegments).toHaveLength(2);
    expect(body.assistantSegments[0]).toMatch(/completes your Interview Simulation/i);
    expect(body.assistantSegments[0]).toContain(
      'You answered 12 questions: 3 correct and 9 incorrect. You did not reach the passing threshold of 12 correct answers this time.',
    );
    expect(body.assistantSegments[0]).not.toMatch(/failed/i);
    // The model is unavailable, so the qualitative fallback must stand alone:
    // one formal-but-warm sentence with no numbers or recommendations.
    expect(body.assistantSegments[1]).toContain('steady effort');
    expect(body.assistantSegments[1]).not.toMatch(/\d/);
    expect(body.assistantSegments[1]).not.toMatch(/Practice Mode|Interview Report|decision|goals/i);
    expect(body.responseText).not.toMatch(/questions to review/i);
    expect(body.examReport).toContain('Practice result: passing threshold not reached this time.');
    expect(body.examReport).toContain('Passing threshold: 12 correct answers.');
    expect(body.examReport).toContain(
      'English practice: not administered — the passing threshold was not reached.',
    );
    expect(body.examReport).not.toMatch(/failed/i);
    const summaryPrompt = String(
      (mocks.bedrockSend.mock.calls[1]?.[0] as { input?: { body?: string } } | undefined)?.input?.body ?? '',
    );
    expect(summaryPrompt).toContain('Passing threshold: 12');
    expect(summaryPrompt).toContain('Threshold reached: no');
  });

  it('localizes the neutral completion result and recommendation label', async () => {
    mocks.state.exam = examRow({
      question_ids: [FIRST_QUESTION.id],
      current_index: 0,
      correct_count: 3,
      incorrect_count: 8,
      include_english_simulation: true,
    });
    mocks.state.answers = [{ item_id: FIRST_QUESTION.id, verdict: 'incorrect' }];
    let bedrockCalls = 0;
    mocks.bedrockSend.mockImplementation(async () => {
      bedrockCalls += 1;
      if (bedrockCalls === 1) {
        return bedrockText(JSON.stringify({
          intent: 'answer',
          targetItemId: null,
          grade: { verdict: 'incorrect', matchedAnswer: null },
          reply: 'Gracias por intentarlo.',
        }));
      }
      throw new Error('summary model unavailable in test');
    });

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'No estoy seguro';
    request.preferredLanguage = 'es-ES';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { assistantSegments: string[] };
    expect(body.assistantSegments[0]).toContain('Eso completa tu simulación de entrevista.');
    expect(body.assistantSegments[0]).toContain(
      'Has respondido 12 preguntas: 3 correctas y 9 incorrectas. Esta vez no has alcanzado el umbral de aprobación de 12 respuestas correctas.',
    );
    expect(body.assistantSegments[0]).not.toContain('That completes your Interview Simulation');
    expect(body.assistantSegments[1]).toContain('Su esfuerzo constante');
    expect(body.assistantSegments[1]).not.toMatch(/Modo práctica|Practice Mode/);
  });

  it('localizes the English-section completion path too', async () => {
    const writingPromptIds = pickEnglishExercisePrompts('writing');
    mocks.state.exam = examRow({
      question_ids: [FIRST_QUESTION.id],
      current_index: 0,
      correct_count: 12,
      incorrect_count: 0,
      include_english_simulation: true,
      english_stage: 'writing',
      reading_passed: true,
      writing_prompt_ids: writingPromptIds,
    });
    mocks.state.answers = [];
    let bedrockCalls = 0;
    mocks.bedrockSend.mockImplementation(async () => {
      bedrockCalls += 1;
      if (bedrockCalls === 1) {
        return bedrockText(JSON.stringify({ verdict: 'correct', feedback: 'Nice writing.' }));
      }
      throw new Error('summary model unavailable in test');
    });

    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    request.transcript = 'The people elect the president.';
    request.inputMethod = 'text';
    request.preferredLanguage = 'es-ES';
    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      examCompleted: boolean;
      assistantSegments: string[];
    };
    expect(body.examCompleted).toBe(true);
    expect(body.assistantSegments[0]).toContain('Eso completa tu simulación de entrevista.');
    expect(body.assistantSegments[0]).toContain(
      'Has respondido 12 preguntas: 12 correctas y 0 incorrectas. Aprobaste en la pregunta 12.',
    );
    expect(body.assistantSegments[0]).not.toContain('That completes your Interview Simulation');
    expect(body.assistantSegments[1]).toContain('Su esfuerzo constante');
  });

  it('reports Standard Interview progress as answered and remaining questions', async () => {
    mocks.state.exam = examRow({
      question_ids: allItems('2020').slice(0, 10).map(item => item.id),
      current_index: 4,
      correct_count: 3,
      incorrect_count: 1,
    });

    const response = await handler(progressEvent({
      simulationMode: 'standard',
      currentItemId: FIRST_QUESTION.id,
      examRunId: EXAM_ID,
    }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain('4 questions into your 20-question Interview Simulation');
    expect(body.responseText).toContain('16 still ahead');
    expect(body.responseText).toMatch(/continue/i);
    expect(body.responseText).not.toMatch(/pass|fail/i);
  });

  it('reports Practice progress with today, accuracy, milestone, and weekly goal facts', async () => {
    mocks.state.gradedAnswers = [
      { verdict: 'correct' },
      { verdict: 'correct' },
      { verdict: 'correct' },
      { verdict: 'incorrect' },
      { verdict: 'incorrect' },
    ];
    mocks.state.sessions = [{ id: 'session-1', local_date: '2026-11-04' }];
    mocks.state.settings = { weekly_graded_answer_target: 20, account_timezone: 'UTC' };

    const response = await handler(progressEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain('5 practice questions');
    expect(body.responseText).toContain('3 right');
    expect(body.responseText).toContain('60%');
    expect(body.responseText).toContain('next ten-answer milestone');
    expect(body.responseText).toContain('20');
    expect(body.responseText).toMatch(/continue/i);
    const groundedPrompts = mocks.bedrockSend.mock.calls
      .map(([command]) => String((command as { input?: { body?: string } }).input?.body ?? ''))
      .join('\n');
    expect(groundedPrompts).toContain("Today's activity: 5 practice questions answered, 3 right, 60% accuracy.");
    expect(groundedPrompts).not.toContain("Today's progress:");
  });

  it('reports Study progress as the current position in the sequential bank', async () => {
    const response = await handler(progressEvent({
      simulationMode: 'study',
      currentItemId: STUDY_ITEM.id,
    }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain('question 10 of 128');
    expect(body.responseText).toContain('118 questions ahead');
    expect(body.responseText).toContain(getStudyCategoryTitle(STUDY_ITEM));
    expect(body.responseText).toMatch(/continue/i);
  });

  it('returns a factual scorecard and question outcomes with the generated interview review', async () => {
    const items = allItems('2020').slice(0, 12);
    mocks.state.exam = examRow({
      status: 'completed',
      correct_count: 12,
      incorrect_count: 0,
      include_english_simulation: true,
      reading_passed: true,
      writing_passed: false,
      report_markdown: '12 civics answers were correct.',
    });
    mocks.state.answers = items.map(item => ({ item_id: item.id, verdict: 'correct' }));

    const response = await handler(examReviewEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      scorecard: {
        testVersion: string;
        civics: {
          correct: number;
          incorrect: number;
          total: number;
          accuracyPercent: number;
          passAt: number;
          thresholdReached: boolean;
        };
        english: { included: boolean; readingOutcome: 'passed' | 'not_passed' | 'skipped' | 'not_required' | null; writingOutcome: 'passed' | 'not_passed' | 'skipped' | 'not_required' | null };
      };
      questionOutcomes: Array<{
        question: string;
        verdict: string;
        acceptableAnswers: string[] | null;
      }>;
      suggestedFocus: Array<{ id: string; label: string }>;
    };
    expect(body.scorecard).toEqual({
      testVersion: '2020',
      civics: {
        correct: 12,
        incorrect: 0,
        total: 12,
        accuracyPercent: 100,
        passAt: 12,
        thresholdReached: true,
        partial: 0,
      },
      english: { included: true, readingOutcome: 'passed', writingOutcome: 'not_passed' },
      history: [],
      durationMinutes: null,
    });
    expect(body.questionOutcomes).toHaveLength(12);
    expect(body.questionOutcomes[0]).toEqual({
      question: items[0].question,
      verdict: 'correct',
      acceptableAnswers: items[0].kind === 'static' ? items[0].acceptableAnswers : null,
      focusCategoryId: expect.any(String),
      youSaid: null,
    });
    expect(body.suggestedFocus).toEqual([]);
  });

  it('PLAN-REC-01 PR-16a pins neutral mock feedback: model-authored recommendation fields are ignored', async () => {
    const items = allItems('2020').slice(0, 12);
    mocks.state.exam = examRow({
      status: 'completed',
      correct_count: 4,
      incorrect_count: 8,
      report_markdown: 'Twelve civics answers were graded.',
    });
    mocks.state.answers = items.map((item, index) => ({
      item_id: item.id,
      verdict: index < 4 ? 'correct' : 'incorrect',
    }));
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      summary: 'Model-authored summary.',
      strengths: ['Model-authored strength.'],
      suggestions: ['Model-authored suggestion one.', 'Model-authored suggestion two.'],
      recommendedMode: 'practice',
      recommendationReason: 'Model-authored reason.',
    })));

    const response = await handler(examReviewEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      feedback: {
        summary: string;
        strengths: string[];
        suggestions: string[];
        recommendedMode: string;
        recommendationReason: string;
        recommendedChoice?: string;
      };
    };
    expect(body.feedback.summary).toBe('Model-authored summary.');
    expect(body.feedback.strengths).toEqual(['Model-authored strength.']);
    expect(body.feedback.suggestions).toEqual([]);
    expect(body.feedback.recommendedMode).toBe('practice');
    expect(body.feedback.recommendationReason).toBe('This matches what you have practiced so far.');
    expect(body.feedback.recommendedChoice).toBe('practice');

    const prompts = mocks.bedrockSend.mock.calls
      .map(([command]) => String((command as { input?: { body?: string } }).input?.body ?? ''))
      .join('\n');
    expect(prompts).toContain('keys summary (string), strengths');
    expect(prompts).not.toContain('"suggestions"');
    expect(prompts).not.toContain('recommendedMode');
    expect(prompts).not.toContain('recommendationReason');
  });

  it('F-17 PR-14a on mode fills review facts from the plan and removes them from the model prompt', async () => {
    process.env.RECOMMENDATION_ENGINE_MODE = 'on';
    const category = getStudyCategories('2020')[0];
    const base = computePlan(createEmptyLearnerSnapshot('user-1', '2026-11-29T10:00:00.000Z'));
    const plan: RecommendationPlan = {
      ...base,
      primary: {
        ...base.primary,
        type: 'start_mode',
        params: {
          mode: 'study',
          allFocusAreas: false,
          focusCategoryIds: [category.id],
          questionCount: 10,
        },
        reasons: [{ code: 'PROFILE_NEW_TO_CIVICS', params: {} }],
      },
      secondary: [],
      sessionPlan: {
        ...base.sessionPlan,
        mode: 'study',
        focus: { categoryIds: [category.id], all: false },
      },
    };
    mocks.buildEnginePlan.mockResolvedValue(plan);
    const items = allItems('2020').slice(0, 12);
    mocks.state.exam = examRow({
      status: 'completed',
      correct_count: 4,
      incorrect_count: 8,
      report_markdown: 'Twelve civics answers were graded.',
    });
    mocks.state.answers = items.map((item, index) => ({
      item_id: item.id,
      verdict: index < 4 ? 'correct' : 'incorrect',
    }));
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      summary: 'Model-authored summary.',
      strengths: ['Model-authored strength.'],
      suggestions: ['Model-authored suggestion.'],
      recommendedMode: 'practice',
      recommendationReason: 'Model-authored reason.',
    })));

    const response = await handler(examReviewEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      feedback: {
        summary: string;
        strengths: string[];
        suggestions: string[];
        recommendedMode: string;
        recommendationReason: string;
        recommendedChoice?: string;
      };
      suggestedFocus: Array<{ id: string; label: string }>;
    };
    expect(body.feedback).toEqual(expect.objectContaining({
      summary: 'Model-authored summary.',
      strengths: ['Model-authored strength.'],
      recommendedMode: 'study',
      recommendationReason: 'You told us civics is new for you.',
      suggestions: ['You told us civics is new for you.'],
      recommendedChoice: 'study',
    }));
    expect(body.suggestedFocus).toEqual([{ id: category.id, label: category.title }]);
    expect(mocks.persistPlanSnapshot).toHaveBeenCalledWith(
      expect.anything(),
      'user-1',
      plan,
      'mock_exam_complete',
      expect.any(String),
    );

    const prompts = mocks.bedrockSend.mock.calls
      .map(([command]) => String((command as { input?: { body?: string } }).input?.body ?? ''))
      .join('\n');
    expect(prompts).not.toContain('recommendationReason');
    expect(prompts).not.toContain('"suggestions"');
    expect(prompts).not.toContain('recommendedMode');
  });

  it('does not infer a focus from interview misses when the engine is off', async () => {
    mocks.state.exam = examRow({
      status: 'completed',
      correct_count: 4,
      incorrect_count: 5,
      report_markdown: 'Nine civics answers were graded.',
    });
    mocks.state.answers = [
      { item_id: 'q-001', verdict: 'incorrect' },
      { item_id: 'q-002', verdict: 'incorrect' },
      { item_id: 'q-063', verdict: 'incorrect' },
      { item_id: 'q-064', verdict: 'correct' },
    ];

    const response = await handler(examReviewEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      suggestedFocus: Array<{ id: string; label: string }>;
    };
    expect(body.suggestedFocus).toEqual([]);
    expect(mocks.buildEnginePlan).not.toHaveBeenCalled();
  });

  it('PLAN-REC-01 PR-16b does not emit legacy 2008 focus aliases when the engine is off', async () => {
    const aliasedItems = allItems('2008').filter(item => item.studyCategoryId === 'the-1800s').slice(0, 2);
    expect(aliasedItems).toHaveLength(2);
    mocks.state.exam = examRow({
      test_version: '2008',
      status: 'completed',
      correct_count: 0,
      incorrect_count: aliasedItems.length,
      report_markdown: 'Two 2008 civics answers were graded.',
    });
    mocks.state.answers = aliasedItems.map(item => ({ item_id: item.id, verdict: 'incorrect' }));

    const response = await handler(examReviewEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      suggestedFocus: Array<{ id: string; label: string }>;
    };
    expect(body.suggestedFocus).toEqual([]);
    expect(mocks.buildEnginePlan).not.toHaveBeenCalled();
  });

  it('reports English as not administered when civics ends at the fail threshold', async () => {
    const items = allItems('2020').slice(0, 9);
    mocks.state.exam = examRow({
      status: 'completed',
      correct_count: 0,
      incorrect_count: 9,
      include_english_simulation: true,
      reading_passed: null,
      writing_passed: null,
      report_markdown: 'Civics ended at the fail threshold.',
    });
    mocks.state.answers = items.map(item => ({ item_id: item.id, verdict: 'incorrect' }));

    const response = await handler(examReviewEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      scorecard: {
        civics: {
          correct: number;
          incorrect: number;
          total: number;
          accuracyPercent: number;
          passAt: number;
          thresholdReached: boolean;
        };
        english: { included: boolean; readingOutcome: 'passed' | 'not_passed' | 'skipped' | 'not_required' | null; writingOutcome: 'passed' | 'not_passed' | 'skipped' | 'not_required' | null };
      };
    };
    expect(body.scorecard.civics.passAt).toBe(12);
    expect(body.scorecard.civics.thresholdReached).toBe(false);
    expect(body.scorecard.english).toEqual({
      included: true,
      readingOutcome: null,
      writingOutcome: null,
    });
  });

  it('keeps the review report result neutral when the stored report is missing', async () => {
    const items = allItems('2020').slice(0, 12);
    mocks.state.exam = examRow({
      status: 'completed',
      correct_count: 8,
      incorrect_count: 4,
      include_english_simulation: true,
      report_markdown: null,
    });
    mocks.state.answers = items.map((item, index) => ({
      item_id: item.id,
      verdict: index < 8 ? 'correct' : 'incorrect',
    }));

    const response = await handler(examReviewEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      report: string;
      scorecard: {
        civics: { passAt: number; thresholdReached: boolean };
      };
    };
    expect(body.scorecard.civics.passAt).toBe(12);
    expect(body.scorecard.civics.thresholdReached).toBe(false);
    expect(body.report).toContain('Practice result: passing threshold not reached this time.');
    expect(body.report).toContain('Passing threshold: 12 correct answers.');
    expect(body.report).not.toMatch(/failed/i);
  });

  it('treats an abandoned interview as unavailable for the review and never consults the engine', async () => {
    process.env.RECOMMENDATION_ENGINE_MODE = 'on';
    mocks.state.exam = examRow({
      status: 'abandoned',
      report_markdown: 'This interview was abandoned.',
    });

    const response = await handler(examReviewEvent());

    expect(response.statusCode).toBe(500);
    expect(mocks.buildEnginePlan).not.toHaveBeenCalled();
    expect(mocks.persistPlanSnapshot).not.toHaveBeenCalled();
  });

  it('treats an abandoned interview as unavailable for the post-exam chat marker', async () => {
    mocks.state.exam = examRow({ status: 'abandoned', report_markdown: 'Abandoned.' });
    const event = transcribeEvent();
    event.body = JSON.stringify({
      transcript: 'What should I do next?',
      postExamConversation: true,
      postExamId: EXAM_ID,
      preferredLanguage: 'en-US',
    });

    const response = await handler(event);

    expect(response.statusCode).toBe(500);
    expect(mocks.bedrockSend).not.toHaveBeenCalled();
  });

  it('synthesizes a validated speech-only progress summary without invoking grading or Bedrock', async () => {
    const response = await handler(speechSynthesisEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string; audioData: string };
    expect(body.responseText).toBe("Today's progress: 8 of 10 correct (80%).");
    expect(body.audioData).toBeTruthy();
    expect(mocks.pollySend).toHaveBeenCalled();
    expect(mocks.bedrockSend).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('rejects speech-only summaries that exceed the input limit', async () => {
    const response = await handler(speechSynthesisEvent({ speechText: 'x'.repeat(501) }));

    expect(response.statusCode).toBe(400);
    expect(mocks.pollySend).not.toHaveBeenCalled();
  });

  it('requires valid bearer authentication before speech synthesis', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'invalid token' } });

    const response = await handler(speechSynthesisEvent());

    expect(response.statusCode).toBe(401);
    expect(mocks.pollySend).not.toHaveBeenCalled();
  });

  it('returns a server failure when Polly cannot synthesize a speech-only summary', async () => {
    mocks.pollySend.mockRejectedValue(new Error('Polly unavailable'));

    const response = await handler(speechSynthesisEvent());

    expect(response.statusCode).toBe(500);
  });

  it('integrates ApiClient speech requests with the authenticated transcript handler', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const authorization = new Headers(init?.headers).get('Authorization') ?? '';
      const response = await handler({
        ...transcribeEvent(),
        headers: {
          Authorization: authorization,
          'x-correlation-trace-id': 'trace-integration',
        },
        body: String(init?.body ?? ''),
      });
      const responseHeaders = new Headers();
      for (const [name, value] of Object.entries(response.headers ?? {})) {
        responseHeaders.set(name, String(value));
      }
      return new Response(response.body, {
        status: response.statusCode,
        headers: responseHeaders,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const audio = await new ApiClient('token', 'https://api.example.test').synthesizeSpeechText(
      "Today's progress: 8 of 10 correct (80%).",
      { simulationMode: 'practice', preferredLanguage: 'en-US' }
    );

    expect(new Uint8Array(audio)).toEqual(new Uint8Array([1, 2, 3]));
    expect(mocks.pollySend).toHaveBeenCalledOnce();
    expect(mocks.bedrockSend).not.toHaveBeenCalled();
  });

  it('starts first-time Practice onboarding with the account goal and the Ready gate', async () => {
    mocks.state.sessionRow = {
      id: 'session-1',
      current_goal: null,
      mode_goal_pending: false,
      mode_ready_pending: false,
      current_item_id: null,
    };
    mocks.state.settings = { learning_goal: 'Symbols' };

    const response = await handler(modeTransitionEvent('practice'));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      audioData: string;
      nextItemId: string | null;
      modeGoalPending: boolean;
      modeReadyPending: boolean;
    };
    expect(body.responseText).toContain('Practice Mode is ready');
    // First-time entry explains the mode, why it matters, and what to expect.
    expect(body.responseText).toContain('mirrors the civics interview');
    expect(body.responseText).toContain('builds the confidence');
    expect(body.responseText).toContain('choose Speak');
    expect(body.audioData).toBe('');
    expect(body.nextItemId).toBeNull();
    expect(body.modeGoalPending).toBe(false);
    expect(body.modeReadyPending).toBe(true);
    expect(mocks.pollySend).not.toHaveBeenCalled();
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'sessions',
      payload: expect.objectContaining({
        mode_goal_pending: false,
        mode_ready_pending: true,
        current_goal: 'Symbols',
      }),
    }));
  });

  it('shows returning Practice counts and the stored focus before Ready', async () => {
    const item = allItems('2020')[0];
    mocks.state.sessionRow = {
      id: 'session-1',
      current_goal: 'All focus areas',
      mode_goal_pending: false,
      mode_ready_pending: false,
      current_item_id: null,
    };
    mocks.state.gradedAnswers = [
      { item_id: item.id, verdict: 'correct' },
      { item_id: item.id, verdict: 'correct' },
      { item_id: item.id, verdict: 'correct' },
      { item_id: item.id, verdict: 'correct' },
    ];

    const response = await handler(modeTransitionEvent('practice'));

    const body = JSON.parse(response.body) as {
      responseText: string;
      nextItemId: string | null;
      modeGoalPending: boolean;
      modeReadyPending: boolean;
    };
    expect(body.responseText).toContain('Practice Mode is ready');
    expect(body.responseText).toContain('Across the 2020 question bank');
    expect(body.responseText).toContain('questions are Strong');
    expect(body.responseText).toContain('You are currently covering All focus areas');
    expect(body.responseText).toContain('Your saved focus stays All focus areas');
    expect(body.nextItemId).toBeNull();
    expect(body.modeGoalPending).toBe(false);
    expect(body.modeReadyPending).toBe(true);
  });

  it('PLAN-REC-01 PR-16a pins neutral mode-onboarding counts: attempts are practiced, never mastered', async () => {
    const [firstItem, secondItem] = allItems('2020');
    mocks.state.sessionRow = {
      id: 'session-1',
      current_goal: 'All focus areas',
      mode_goal_pending: false,
      mode_ready_pending: false,
      current_item_id: null,
    };
    mocks.state.gradedAnswers = [
      { item_id: firstItem.id, verdict: 'correct' },
      { item_id: firstItem.id, verdict: 'correct' },
      { item_id: firstItem.id, verdict: 'correct' },
      { item_id: secondItem.id, verdict: 'correct' },
      { item_id: secondItem.id, verdict: 'correct' },
      { item_id: secondItem.id, verdict: 'correct' },
      { item_id: secondItem.id, verdict: 'incorrect' },
    ];

    const response = await handler(modeTransitionEvent('practice'));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { responseText: string };
    expect(body.responseText).toContain(
      '0 questions are Strong, 2 are practiced but not yet Strong, and 126 have not been practiced.',
    );
    expect(mocks.buildEnginePlan).not.toHaveBeenCalled();
  });

  it('confirms the stored focus and then waits for Ready instead of asking a question', async () => {
    mocks.state.sessionRow = {
      id: 'session-1',
      current_goal: 'Geography',
      mode_goal_pending: true,
      mode_ready_pending: false,
      current_item_id: null,
    };

    const response = await handler(modeGoalResponseEvent({
      transcript: '',
      confirmFocus: true,
    }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      nextItemId: string | null;
      modeGoalPending: boolean;
      modeReadyPending: boolean;
    };
    expect(body.responseText).toContain('Great. We will use Symbols, Recent American History and Other Important Historical Information in Practice Mode.');
    expect(body.responseText).toContain('choose Speak');
    expect(body.nextItemId).toBeNull();
    expect(body.modeGoalPending).toBe(false);
    expect(body.modeReadyPending).toBe(true);
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'sessions',
      payload: expect.objectContaining({
        current_goal: 'Symbols; Recent American History and Other Important Historical Information',
        mode_goal_pending: false,
        mode_ready_pending: true,
      }),
    }));
  });

  it('stores a new focus and waits for Ready before the first Practice question', async () => {
    mocks.state.sessionRow = {
      id: 'session-1',
      current_goal: 'All focus areas',
      mode_goal_pending: true,
      mode_ready_pending: false,
      current_item_id: null,
    };

    const response = await handler(modeGoalResponseEvent({
      focusAreaIds: ['geography'],
      allFocusAreas: false,
    }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      nextItemId: string | null;
      modeGoalPending: boolean;
      modeReadyPending: boolean;
    };
    expect(body.responseText).toContain('Great. We will use Symbols, Recent American History and Other Important Historical Information in Practice Mode.');
    expect(body.responseText).toContain('choose Speak');
    expect(body.nextItemId).toBeNull();
    expect(body.modeGoalPending).toBe(false);
    expect(body.modeReadyPending).toBe(true);
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'sessions',
      payload: expect.objectContaining({
        current_goal: 'Symbols; Recent American History and Other Important Historical Information',
        mode_goal_pending: false,
        mode_ready_pending: true,
      }),
    }));
  });

  it('selects the first question from the persisted focus when the learner chooses Ready', async () => {
    mocks.state.sessionRow = {
      id: 'session-1',
      current_goal: 'Geography',
      mode_goal_pending: false,
      mode_ready_pending: true,
      current_item_id: null,
    };

    // A stale client focus must not override the server-side focus.
    const response = await handler(modeReadyEvent({
      focusAreaIds: ['symbols'],
      allFocusAreas: false,
    }));

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      responseText: string;
      nextItemId: string | null;
      modeReadyPending: boolean;
    };
    const geography = focusedItems('2020', ['geography']).map(entry => entry.id);
    expect(body.responseText).toContain("Let's begin with this question:");
    expect(geography).toContain(body.nextItemId);
    expect(body.modeReadyPending).toBe(false);
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'sessions',
      payload: expect.objectContaining({
        mode_goal_pending: false,
        mode_ready_pending: false,
        current_item_id: body.nextItemId,
      }),
    }));
  });

  it('PLAN-REC-01 PR-16b announces one new bank-order pass when the learner chooses Ready after a full pass', async () => {
    const pool = focusedItems('2020', ['geography']);
    mocks.state.sessionRow = {
      id: 'session-1',
      current_goal: 'Geography',
      mode_goal_pending: false,
      mode_ready_pending: true,
      current_item_id: null,
    };
    mocks.state.gradedAnswers = pool.map(item => ({ item_id: item.id, verdict: 'correct' }));

    const response = await handler(modeReadyEvent());

    const body = JSON.parse(response.body) as { responseText: string; nextItemId: string | null };
    expect(body.responseText).toContain('You have completed a full pass through this focus');
    expect(pool.map(item => item.id)).toContain(body.nextItemId);
  });

  it('normalises 2008 category aliases before persisting the focus', async () => {
    mocks.state.sessionRow = {
      id: 'session-1',
      current_goal: 'All focus areas',
      mode_goal_pending: true,
      mode_ready_pending: false,
      current_item_id: null,
    };

    const response = await handler(modeGoalResponseEvent({
      simulationMode: 'study',
      testVersion: '2008',
      focusAreaIds: ['the-1800s'],
      allFocusAreas: false,
    }));

    const body = JSON.parse(response.body) as { nextItemId: string | null; modeReadyPending: boolean };
    expect(body.nextItemId).toBeNull();
    expect(body.modeReadyPending).toBe(true);
    expect(mocks.state.updates).toContainEqual(expect.objectContaining({
      table: 'sessions',
      payload: expect.objectContaining({
        current_goal: 'The 1800s',
        mode_goal_pending: false,
        mode_ready_pending: true,
      }),
    }));
    // The stored human-readable label still resolves to the canonical category.
    expect(normalizeFocusCategoryId('The 1800s')).toBe('1800s');
  });

  it('rejects more than three focus categories', async () => {
    const response = await handler(modeGoalResponseEvent({
      focusAreaIds: ['geography', 'symbols', 'holidays', '1800s'],
      allFocusAreas: false,
    }));

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.body) as { error: string };
    expect(body.error).toContain('Invalid focus area selection');
  });

  it('never repeats a civics question across a full Standard Interview', async () => {
    const asked: string[] = [FIRST_QUESTION.id];

    for (let turn = 0; turn < 19; turn += 1) {
      const currentId = asked[asked.length - 1];
      mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
        intent: 'answer',
        targetItemId: currentId,
        grade: { verdict: 'incorrect', matchedAnswer: null },
        reply: 'Thanks for your answer.',
      })));

      const event = transcribeEvent();
      const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
      request.transcript = 'I am still learning this one';
      request.currentItemId = currentId;
      const response = await handler({ ...event, body: JSON.stringify(request) });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body) as {
        nextItemId: string | null;
        examCompleted: boolean;
      };
      if (body.examCompleted || !body.nextItemId) break;
      expect(asked).not.toContain(body.nextItemId);
      asked.push(body.nextItemId);
    }

    expect(asked.length).toBeGreaterThan(3);
    expect(new Set(asked).size).toBe(asked.length);
  });

  it('A-8 starts a new interview through the atomic start_mock_exam function', async () => {
    mocks.state.exam = examRow({ id: '33333333-3333-4333-8333-333333333333' });

    const response = await handler(standardInterviewStartEvent('new'));

    expect(response.statusCode).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith('start_mock_exam', expect.objectContaining({
      p_exam_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      p_session_id: 'session-1',
      p_test_version: '2020',
      p_include_english_simulation: false,
      p_first_question_id: expect.any(String),
    }));
    expect(mocks.state.exam?.id).not.toBe('33333333-3333-4333-8333-333333333333');
    expect(mocks.state.exam?.status).toBe('in_progress');
  });

  it('A-8 leaves the old interview in progress when the atomic start fails', async () => {
    mocks.state.exam = examRow({ id: '33333333-3333-4333-8333-333333333333' });
    mocks.rpc.mockReturnValue({ data: null, error: { message: 'insert failed' } });

    const response = await handler(standardInterviewStartEvent('new'));

    expect(response.statusCode).toBe(500);
    expect(mocks.state.exam?.id).toBe('33333333-3333-4333-8333-333333333333');
    expect(mocks.state.exam?.status).toBe('in_progress');
    expect(mocks.state.updates.filter((update) => update.table === 'mock_exams')).toEqual([]);
  });

  it('F-01 links a graded Practice answer to a valid open activity for the caller', async () => {
    mocks.state.activities = [{ id: ACTIVITY_ID, user_id: 'user-1', ended_at: null }];
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    const response = await handler(practiceEvidenceEvent({ activityId: ACTIVITY_ID }));

    expect(response.statusCode).toBe(200);
    expect(gradedInsertPayload()).toEqual(expect.objectContaining({
      activity_id: ACTIVITY_ID,
    }));
  });

  it('F-01 writes a null activity id when the activity belongs to another user', async () => {
    mocks.state.activities = [{ id: ACTIVITY_ID, user_id: 'user-2', ended_at: null }];
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    await handler(practiceEvidenceEvent({ activityId: ACTIVITY_ID }));

    expect(gradedInsertPayload()).toEqual(expect.objectContaining({
      activity_id: null,
    }));
  });

  it('F-01 writes a null activity id when the activity is already ended', async () => {
    mocks.state.activities = [{ id: ACTIVITY_ID, user_id: 'user-1', ended_at: '2026-12-11T10:00:00.000Z' }];
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    await handler(practiceEvidenceEvent({ activityId: ACTIVITY_ID }));

    expect(gradedInsertPayload()).toEqual(expect.objectContaining({
      activity_id: null,
    }));
  });

  it('A-10 accumulates active interview time on an accepted turn', async () => {
    mocks.state.exam = examRow({
      duration_seconds: 120,
      updated_at: new Date(Date.now() - 90_000).toISOString(),
    });
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    const response = await handler(transcribeEvent());

    expect(response.statusCode).toBe(200);
    const payload = latestExamUpdate();
    expect(payload?.duration_seconds).toBeGreaterThanOrEqual(209);
    expect(payload?.duration_seconds).toBeLessThanOrEqual(212);
    expect(payload?.updated_at).toEqual(expect.any(String));
  });

  it('A-10 caps a single idle gap at 300 seconds', async () => {
    mocks.state.exam = examRow({
      duration_seconds: 120,
      updated_at: new Date(Date.now() - 10 * 60_000).toISOString(),
    });
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    await handler(transcribeEvent());

    const payload = latestExamUpdate();
    expect(payload?.duration_seconds).toBeGreaterThanOrEqual(419);
    expect(payload?.duration_seconds).toBeLessThanOrEqual(422);
  });

  it('A-10 never subtracts time when the stored turn timestamp is in the future', async () => {
    mocks.state.exam = examRow({
      duration_seconds: 120,
      updated_at: new Date(Date.now() + 60_000).toISOString(),
    });
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: FIRST_QUESTION.id,
      grade: { verdict: 'correct', matchedAnswer: 'Republic' },
      reply: 'That is correct.',
    })));

    await handler(transcribeEvent());

    expect(latestExamUpdate()?.duration_seconds).toBe(120);
  });

  it('A-10 reports stored duration in whole minutes', async () => {
    mocks.state.exam = examRow({
      status: 'completed',
      duration_seconds: 125,
      completed_at: '2026-12-11T10:02:05.000Z',
    });

    const response = await handler(examReviewEvent());

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as { scorecard: { durationMinutes: number | null } };
    expect(body.scorecard.durationMinutes).toBe(2);
  });

  it('resumes the in-progress exam when a refresh drops the exam id instead of serving Practice questions', async () => {
    const staticItems = allItems('2020').filter(item => item.kind === 'static');
    const [first, second, current] = staticItems;
    mocks.state.exam = examRow({
      question_ids: [first.id, second.id, current.id],
      current_index: 2,
    });
    mocks.bedrockSend.mockResolvedValue(bedrockText(JSON.stringify({
      intent: 'answer',
      targetItemId: current.id,
      grade: { verdict: 'incorrect', matchedAnswer: null },
      reply: 'Thanks for your answer.',
    })));

    // A refreshed client hydrates current_item_id from the daily session but
    // has no exam id in memory, so the request omits examRunId entirely.
    const event = transcribeEvent();
    const request = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
    delete request.examRunId;
    request.transcript = 'I am still learning this one';
    request.currentItemId = current.id;

    const response = await handler({ ...event, body: JSON.stringify(request) });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body) as {
      examRunId: string | null;
      nextItemId: string | null;
      examCompleted: boolean;
      nextQuestion: string | null;
    };
    // The server re-attaches the exam, advances it, and never asks a Practice
    // question that ignores the exam's asked list.
    expect(body.examRunId).toBe(EXAM_ID);
    expect(mocks.state.exam?.current_index).toBe(3);
    const askedIds = [first.id, second.id, current.id];
    if (!body.examCompleted && body.nextItemId) {
      expect(askedIds).not.toContain(body.nextItemId);
      expect(body.nextQuestion).not.toBe(current.question);
    }
  });
});
