import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatPersistenceService } from '../chatPersistenceService';
import { getSupabaseClient } from '../../supabaseClient';

vi.mock('../../supabaseClient', () => ({ getSupabaseClient: vi.fn() }));

describe('ChatPersistenceService account-day sessions', () => {
  afterEach(() => vi.clearAllMocks());

  it('maps database messages to the UI model without inventing an audio URL', async () => {
    const row = {
      id: 'message-1',
      session_id: 'session-1',
      user_id: 'user-1',
      role: 'assistant',
      content: 'Welcome back.',
      created_at: '2026-10-27T05:30:00.000Z',
      updated_at: '2026-10-27T05:30:00.000Z',
    };
    const single = vi.fn().mockResolvedValue({ data: row, error: null });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ insert });
    vi.mocked(getSupabaseClient).mockReturnValue({ from } as never);

    await expect(ChatPersistenceService.persistMessage('session-1', 'user-1', 'assistant', 'Welcome back.'))
      .resolves.toEqual({
        id: 'message-1',
        session_id: 'session-1',
        user_id: 'user-1',
        role: 'assistant',
        content: 'Welcome back.',
        audio_url: null,
        created_at: '2026-10-27T05:30:00.000Z',
      });
  });

  it('persists assistant speaker attribution and maps it back to the UI model', async () => {
    const row = {
      id: 'message-2',
      session_id: 'session-1',
      user_id: 'user-1',
      role: 'assistant',
      content: 'Nice work on that one.',
      speaker: 'practice_coach',
      created_at: '2026-11-14T05:30:00.000Z',
      updated_at: '2026-11-14T05:30:00.000Z',
    };
    const single = vi.fn().mockResolvedValue({ data: row, error: null });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ insert });
    vi.mocked(getSupabaseClient).mockReturnValue({ from } as never);

    await expect(
      ChatPersistenceService.persistMessage('session-1', 'user-1', 'assistant', 'Nice work on that one.', undefined, 'practice_coach')
    ).resolves.toEqual(expect.objectContaining({ speaker: 'practice_coach' }));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ speaker: 'practice_coach' }));
  });

  it('persists a client message ID and maps it back for refresh dedupe', async () => {
    const row = {
      id: 'message-3',
      session_id: 'session-1',
      user_id: 'user-1',
      role: 'user',
      content: 'The Constitution was signed in 1787.',
      client_message_id: 'client-msg-123',
      created_at: '2026-11-16T05:30:00.000Z',
      updated_at: '2026-11-16T05:30:00.000Z',
    };
    const single = vi.fn().mockResolvedValue({ data: row, error: null });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ insert });
    vi.mocked(getSupabaseClient).mockReturnValue({ from } as never);

    await expect(
      ChatPersistenceService.persistMessage(
        'session-1',
        'user-1',
        'user',
        'The Constitution was signed in 1787.',
        undefined,
        undefined,
        'client-msg-123'
      )
    ).resolves.toEqual(expect.objectContaining({ client_message_id: 'client-msg-123' }));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ client_message_id: 'client-msg-123' }));
  });

  it('persistMessage returns the existing row on unique violation (23505)', async () => {
    const existing = {
      id: 'message-existing',
      session_id: 'session-1',
      user_id: 'user-1',
      role: 'user',
      content: 'The Constitution was signed in 1787.',
      client_message_id: 'client-msg-dup',
      created_at: '2026-11-16T05:30:00.000Z',
      updated_at: '2026-11-16T05:30:00.000Z',
    };
    const insertResult: any = {
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({ data: null, error: { code: '23505', message: 'unique violation' } }),
      }),
    };
    const insert = vi.fn().mockReturnValue(insertResult);
    const selectResult: any = {
      single: vi.fn().mockResolvedValue({ data: existing, error: null }),
    };
    selectResult.eq = vi.fn().mockReturnValue(selectResult);
    const select = vi.fn().mockReturnValue(selectResult);
    const from = vi.fn().mockReturnValue({ insert, select });
    vi.mocked(getSupabaseClient).mockReturnValue({ from } as never);

    await expect(
      ChatPersistenceService.persistMessage(
        'session-1',
        'user-1',
        'user',
        'The Constitution was signed in 1787.',
        undefined,
        undefined,
        'client-msg-dup'
      )
    ).resolves.toEqual(expect.objectContaining({ id: 'message-existing' }));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ client_message_id: 'client-msg-dup' }));
    expect(select).toHaveBeenCalledWith('*');
    expect(from).toHaveBeenCalledWith('messages');
  });

  it('persistMessage still returns null for non-23505 errors', async () => {
    const insert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({ data: null, error: { code: '42P01', message: 'table not found' } }),
      }),
    });
    const from = vi.fn().mockReturnValue({ insert });
    vi.mocked(getSupabaseClient).mockReturnValue({ from } as never);

    await expect(
      ChatPersistenceService.persistMessage('session-1', 'user-1', 'user', 'test message')
    ).resolves.toBeNull();
  });
});

describe('loadRecentMessages', () => {
  afterEach(() => vi.clearAllMocks());

  it('orders by created_at then id as secondary sort key', async () => {
    const orderCalls: Array<string[]> = [];
    const queryObj: any = {
      order: (..._args: any[]) => {
        orderCalls.push(_args);
        return queryObj;
      },
      eq: (..._args: any[]) => queryObj,
    };
    queryObj.select = vi.fn().mockReturnValue(queryObj);
    queryObj.limit = vi.fn().mockReturnValue(queryObj);
    queryObj.or = vi.fn().mockReturnValue(queryObj);
    const from = vi.fn().mockReturnValue(queryObj);
    vi.mocked(getSupabaseClient).mockReturnValue({ from } as never);

    await ChatPersistenceService.loadRecentMessages('u-1', 10, 's-1');

    expect(orderCalls[0]).toEqual(['created_at', { ascending: false }]);
    expect(orderCalls[1]).toEqual(['id', { ascending: false }]);
  });
});

describe('loadOlderMessages', () => {
  afterEach(() => vi.clearAllMocks());

  it('uses tuple cursor pagination with created_at and id', async () => {
    const orderCalls: Array<string[]> = [];
    const queryObj: any = {
      order: (..._args: any[]) => {
        orderCalls.push(_args);
        return queryObj;
      },
      eq: (..._args: any[]) => queryObj,
    };
    queryObj.select = vi.fn().mockReturnValue(queryObj);
    queryObj.limit = vi.fn().mockReturnValue(queryObj);
    queryObj.or = vi.fn().mockReturnValue(queryObj);
    const from = vi.fn().mockReturnValue(queryObj);
    vi.mocked(getSupabaseClient).mockReturnValue({ from } as never);

    await ChatPersistenceService.loadOlderMessages('u-1', { created_at: '2026-11-14T10:00:00.000Z', id: 'm-0' }, 10, 's-1');

    expect(orderCalls[0]).toEqual(['created_at', { ascending: false }]);
    expect(orderCalls[1]).toEqual(['id', { ascending: false }]);
  });
});

describe('getReportCatchUpSession', () => {
  afterEach(() => vi.clearAllMocks());

  interface QueryResult {
    data: unknown;
    error: { message: string } | null;
  }

  function builder(result: QueryResult): Record<string, unknown> {
    const query: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'in', 'not', 'order', 'limit']) {
      query[method] = vi.fn(() => query);
    }
    query.maybeSingle = vi.fn().mockResolvedValue(result);
    query.then = (
      onFulfilled?: (value: QueryResult) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected);
    return query;
  }

  function install(rows: {
    sessions?: QueryResult;
    exam?: QueryResult;
    report?: QueryResult;
  }): void {
    const sessions = builder(rows.sessions ?? { data: [], error: null });
    const exam = builder(rows.exam ?? { data: null, error: null });
    const report = builder(rows.report ?? { data: null, error: null });
    const from = vi.fn((table: string) => {
      if (table === 'sessions') return sessions;
      if (table === 'mock_exams') return exam;
      if (table === 'daily_progress_reports') return report;
      return builder({ data: null, error: null });
    });
    vi.mocked(getSupabaseClient).mockReturnValue({ from } as never);
  }

  it('returns today\'s session when the latest completed exam is newer than the report', async () => {
    install({
      sessions: { data: [{ id: 'session-1' }], error: null },
      exam: { data: { session_id: 'session-1', completed_at: '2026-12-09T15:00:00.000Z' }, error: null },
      report: { data: { updated_at: '2026-12-09T14:00:00.000Z' }, error: null },
    });

    await expect(ChatPersistenceService.getReportCatchUpSession('user-1', '2026-12-09'))
      .resolves.toBe('session-1');
  });

  it('returns the session when no report exists yet', async () => {
    install({
      sessions: { data: [{ id: 'session-1' }], error: null },
      exam: { data: { session_id: 'session-1', completed_at: '2026-12-09T15:00:00.000Z' }, error: null },
      report: { data: null, error: null },
    });

    await expect(ChatPersistenceService.getReportCatchUpSession('user-1', '2026-12-09'))
      .resolves.toBe('session-1');
  });

  it('returns null when the report is newer than the exam', async () => {
    install({
      sessions: { data: [{ id: 'session-1' }], error: null },
      exam: { data: { session_id: 'session-1', completed_at: '2026-12-09T15:00:00.000Z' }, error: null },
      report: { data: { updated_at: '2026-12-09T16:00:00.000Z' }, error: null },
    });

    await expect(ChatPersistenceService.getReportCatchUpSession('user-1', '2026-12-09'))
      .resolves.toBeNull();
  });

  it('returns null without a day session or a completed exam', async () => {
    install({ sessions: { data: [], error: null } });
    await expect(ChatPersistenceService.getReportCatchUpSession('user-1', '2026-12-09'))
      .resolves.toBeNull();

    install({
      sessions: { data: [{ id: 'session-1' }], error: null },
      exam: { data: null, error: null },
    });
    await expect(ChatPersistenceService.getReportCatchUpSession('user-1', '2026-12-09'))
      .resolves.toBeNull();
  });
});
