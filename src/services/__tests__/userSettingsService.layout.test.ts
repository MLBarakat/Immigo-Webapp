import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { UserSettingsService, userSettingsRowToSettings, type UserSettingsRow } from '../userSettingsService';
import { DEFAULT_USER_SETTINGS } from '../../types/settings';

type ReadResult = { data: unknown; error: null | { message: string } };
type WriteResult = { data: unknown; error: null | { message: string } };

/**
 * Minimal fake of the Supabase query builder used by patchWorkspaceLayout:
 *   read:  from().select().eq().maybeSingle()
 *   write: from().update(payload).eq().eq().select()
 * Each read/write consumes the next queued result. Records every call.
 */
function fakeLayoutClient(reads: ReadResult[], writes: WriteResult[]) {
  const updates: Array<Record<string, unknown>> = [];
  const eqCalls: Array<[string, unknown]> = [];
  const from = vi.fn(() => {
    let op: 'select' | 'update' | null = null;
    const builder: Record<string, unknown> = {
      select: vi.fn(() => {
        if (op === 'update') return Promise.resolve(writes.shift() ?? { data: [], error: null });
        op = 'select';
        return builder;
      }),
      update: vi.fn((payload: Record<string, unknown>) => {
        op = 'update';
        updates.push(payload);
        return builder;
      }),
      eq: vi.fn((column: string, value: unknown) => {
        eqCalls.push([column, value]);
        return builder;
      }),
      maybeSingle: vi.fn(() => Promise.resolve(reads.shift() ?? { data: null, error: null })),
    };
    return builder;
  });
  return {
    client: { from } as unknown as SupabaseClient,
    from,
    updates,
    eqCalls,
  };
}

const row = (layout: unknown, rev: number): ReadResult => ({
  data: { workspace_layout: layout, workspace_layout_rev: rev },
  error: null,
});

describe('UserSettingsService.patchWorkspaceLayout (T-1.6 CAS)', () => {
  it('treats 0 updated rows as a conflict, refetches, re-merges per key and succeeds', async () => {
    const fake = fakeLayoutClient(
      [row({ v: 1, desktop: {}, mobile: {} }, 0), row({ v: 1, desktop: { 'left.performance': false }, mobile: {} }, 1)],
      [{ data: [], error: null }, { data: [{ workspace_layout_rev: 2 }], error: null }],
    );

    const result = await UserSettingsService.patchWorkspaceLayout(
      fake.client, 'user-1', 'desktop', { 'left.studyBank': true }, 0,
    );

    expect(result).toEqual({
      kind: 'ok',
      rev: 2,
      layout: { v: 1, desktop: { 'left.performance': false, 'left.studyBank': true }, mobile: {} },
    });
    expect(fake.updates).toHaveLength(2);
    // Second attempt compares against the revision it just re-read (1), not the stale 0.
    expect(fake.eqCalls).toContainEqual(['workspace_layout_rev', 0]);
    expect(fake.eqCalls).toContainEqual(['workspace_layout_rev', 1]);
  });

  it('two devices changing different keys both survive', async () => {
    const fake = fakeLayoutClient(
      [row({ v: 1, desktop: { 'right.learningProfile': true }, mobile: {} }, 4)],
      [{ data: [{ workspace_layout_rev: 5 }], error: null }],
    );

    const result = await UserSettingsService.patchWorkspaceLayout(
      fake.client, 'user-1', 'desktop', { 'left.studyBank': true }, 4,
    );

    expect(result.kind).toBe('ok');
    expect(fake.updates[0]).toMatchObject({
      workspace_layout: {
        desktop: { 'right.learningProfile': true, 'left.studyBank': true },
      },
      workspace_layout_rev: 5,
    });
  });

  it('keeps retrying at most 3 times, then reports failure so the caller keeps the local value', async () => {
    const fake = fakeLayoutClient(
      [row(null, 0), row(null, 1), row(null, 2), row(null, 3)],
      [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }, { data: [], error: null }],
    );

    const result = await UserSettingsService.patchWorkspaceLayout(
      fake.client, 'user-1', 'desktop', { 'left.studyBank': true }, 0,
    );

    expect(result).toEqual({ kind: 'failed' });
    expect(fake.updates).toHaveLength(4); // initial attempt + 3 retries
  });

  it('a missing user_settings row defers the write and never inserts a row', async () => {
    const fake = fakeLayoutClient([{ data: null, error: null }], []);

    const result = await UserSettingsService.patchWorkspaceLayout(
      fake.client, 'user-1', 'desktop', { 'left.studyBank': true }, 0,
    );

    expect(result).toEqual({ kind: 'missing' });
    expect(fake.updates).toHaveLength(0);
    const calls = fake.from.mock.results.map((r) => r.value as Record<string, unknown>);
    for (const builder of calls) {
      expect(builder.upsert).toBeUndefined();
      expect(builder.insert).toBeUndefined();
    }
  });

  it('a read error is a failure, not a success', async () => {
    const fake = fakeLayoutClient([{ data: null, error: { message: 'network' } }], []);

    const result = await UserSettingsService.patchWorkspaceLayout(
      fake.client, 'user-1', 'desktop', { 'left.studyBank': true }, 0,
    );

    expect(result).toEqual({ kind: 'failed' });
    expect(fake.updates).toHaveLength(0);
  });

  it('writes only into the active device class; the other class is untouched', async () => {
    const fake = fakeLayoutClient(
      [row({ v: 1, desktop: { 'left.performance': false }, mobile: { 'left.performance': true } }, 1)],
      [{ data: [{ workspace_layout_rev: 2 }], error: null }],
    );

    const result = await UserSettingsService.patchWorkspaceLayout(
      fake.client, 'user-1', 'mobile', { 'left.performance': false, 'left.open': false }, 1,
    );

    expect(result.kind).toBe('ok');
    expect(fake.updates[0]).toMatchObject({
      workspace_layout: {
        desktop: { 'left.performance': false },
        mobile: { 'left.performance': false },
      },
    });
  });

  it('drops *.open keys from a mobile patch; a patch with nothing left is a noop with no request', async () => {
    const fake = fakeLayoutClient([row(null, 0)], [{ data: [{ workspace_layout_rev: 1 }], error: null }]);

    const result = await UserSettingsService.patchWorkspaceLayout(fake.client, 'user-1', 'mobile', { 'left.open': false }, 0);

    expect(result).toEqual({ kind: 'noop' });
    expect(fake.from).not.toHaveBeenCalled();
    expect(fake.updates).toHaveLength(0);
  });

  it('never sends *.open keys for mobile when mixed with allowed keys', async () => {
    const fake = fakeLayoutClient([row(null, 0)], [{ data: [{ workspace_layout_rev: 1 }], error: null }]);

    await UserSettingsService.patchWorkspaceLayout(
      fake.client, 'user-1', 'mobile', { 'left.open': false, 'left.performance': false }, 0,
    );

    const sent = fake.updates[0].workspace_layout as { mobile: Record<string, unknown> };
    expect(sent.mobile).toEqual({ 'left.performance': false });
  });

  it('a corrupt stored layout is treated as empty (never retried forever, never throws)', async () => {
    const fake = fakeLayoutClient([row('{not json', 0)], [{ data: [{ workspace_layout_rev: 1 }], error: null }]);

    const result = await UserSettingsService.patchWorkspaceLayout(
      fake.client, 'user-1', 'desktop', { 'left.studyBank': true }, 0,
    );

    expect(result.kind).toBe('ok');
    expect(fake.updates).toHaveLength(1);
  });
});

describe('settings write hygiene (T-1.7)', () => {
  it('a stale whole-row upsert never carries workspace_layout columns', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const client = { from: vi.fn(() => ({ upsert })) } as unknown as SupabaseClient;

    await UserSettingsService.upsertSettings(client, 'user-1', {
      ...DEFAULT_USER_SETTINGS,
      workspace_layout: { v: 1, desktop: { 'left.open': false }, mobile: {} },
      workspace_layout_rev: 99,
    });

    const payload = upsert.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('workspace_layout');
    expect(payload).not.toHaveProperty('workspace_layout_rev');
  });
});

describe('userSettingsRowToSettings workspace_layout parsing (D-5)', () => {
  const base = {
    user_id: 'user-1',
    language: 'en-US',
    theme: 'light',
    updated_at: '2026-12-08T00:00:00.000Z',
  } as unknown as UserSettingsRow;

  it('parses a jsonb object and a JSON string the same way', () => {
    const layout = { v: 1, desktop: { 'left.open': true }, mobile: {} };
    expect(userSettingsRowToSettings({ ...base, workspace_layout: layout, workspace_layout_rev: 3 }).workspace_layout)
      .toEqual(layout);
    expect(userSettingsRowToSettings({ ...base, workspace_layout: JSON.stringify(layout), workspace_layout_rev: 3 }).workspace_layout)
      .toEqual(layout);
  });

  it('never throws on a garbage string; the layout becomes null', () => {
    expect(() => userSettingsRowToSettings({ ...base, workspace_layout: '{garbage', workspace_layout_rev: 1 })).not.toThrow();
    expect(userSettingsRowToSettings({ ...base, workspace_layout: '{garbage', workspace_layout_rev: 1 }).workspace_layout)
      .toBeNull();
  });
});
