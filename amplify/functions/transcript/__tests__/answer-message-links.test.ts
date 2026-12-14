// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { validateAnswerMessageIds } from '../handler';

type Row = { client_message_id?: string; role?: string; session_id?: string | null };

function fakeDb(rows: Row[], onQuery?: () => void) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    in: vi.fn(() => query),
    then: (resolve: (value: { data: Row[]; error: null }) => unknown) => {
      onQuery?.();
      return Promise.resolve({ data: rows, error: null }).then(resolve);
    },
  };
  return { from: vi.fn(() => query) };
}

const USER = 'user-1';

describe('validateAnswerMessageIds (F-10)', () => {
  it('keeps a user message from this session', async () => {
    const db = fakeDb([{ client_message_id: 'm1', role: 'user', session_id: 's1' }]);
    const ids = await validateAnswerMessageIds(db as never, USER, ['m1'], 's1');
    expect(ids).toEqual(['m1']);
  });

  it('drops an assistant message, even when the id exists', async () => {
    const db = fakeDb([
      { client_message_id: 'm1', role: 'assistant', session_id: 's1' },
      { client_message_id: 'm2', role: 'user', session_id: 's1' },
    ]);
    const ids = await validateAnswerMessageIds(db as never, USER, ['m1', 'm2'], 's1');
    expect(ids).toEqual(['m2']);
  });

  it('drops a message from another session', async () => {
    const db = fakeDb([{ client_message_id: 'm1', role: 'user', session_id: 'other' }]);
    const ids = await validateAnswerMessageIds(db as never, USER, ['m1'], 's1');
    expect(ids).toEqual([]);
  });

  it('accepts any owned session when no session id is given', async () => {
    const db = fakeDb([{ client_message_id: 'm1', role: 'user', session_id: 'other' }]);
    const ids = await validateAnswerMessageIds(db as never, USER, ['m1'], null);
    expect(ids).toEqual(['m1']);
  });

  it('drops a missing row and a non-string id, and never checks more than two ids', async () => {
    let queries = 0;
    const db = fakeDb(
      [{ client_message_id: 'm1', role: 'user', session_id: 's1' }],
      () => { queries += 1; },
    );
    const ids = await validateAnswerMessageIds(
      db as never,
      USER,
      ['m1', 'missing', 'm3', 'm4', 42 as unknown as string],
      's1',
    );
    expect(ids).toEqual(['m1']);
    expect(queries).toBe(1);
    const query = (db.from as ReturnType<typeof vi.fn>).mock.results[0]?.value as { in: ReturnType<typeof vi.fn> };
    expect(query.in).toHaveBeenCalledWith('client_message_id', ['m1', 'missing']);
  });

  it('returns an empty list without a query when no ids are sent', async () => {
    const from = vi.fn();
    const ids = await validateAnswerMessageIds({ from } as never, USER, undefined, 's1');
    expect(ids).toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });
});
