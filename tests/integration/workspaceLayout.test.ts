// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from 'pg';

/**
 * T-1.8: the workspace_layout columns, their check constraint, and owner-only RLS.
 * Each test runs inside a transaction that is rolled back.
 */

const connectionString =
  process.env.SUPABASE_DB_URL ||
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:55322/postgres';

let client: Client;

beforeAll(async () => {
  client = new Client({ connectionString });
  await client.connect();
}, 30000);

afterAll(async () => {
  await client.end();
});

async function createUser(userId: string, suffix: string): Promise<void> {
  await client.query(
    `insert into auth.users (id, aud, role, email, encrypted_password)
     values ($1, 'authenticated', 'authenticated', $2, '')`,
    [userId, `${userId}-${suffix}@workspace-layout.test`],
  );
  await client.query('insert into public.user_settings (user_id) values ($1)', [userId]);
}

describe('PLAN-R1 workspace layout persistence (T-1.8)', () => {
  it('adds workspace_layout (jsonb, nullable) and workspace_layout_rev (integer, not null, default 0)', async () => {
    const columns = await client.query<{ column_name: string; data_type: string; is_nullable: string; column_default: string | null }>(
      `select column_name, data_type, is_nullable, column_default
         from information_schema.columns
        where table_schema = 'public' and table_name = 'user_settings'
          and column_name in ('workspace_layout', 'workspace_layout_rev')`,
    );
    const byName = Object.fromEntries(columns.rows.map((row) => [row.column_name, row]));
    expect(byName.workspace_layout).toMatchObject({ data_type: 'jsonb', is_nullable: 'YES' });
    expect(byName.workspace_layout_rev).toMatchObject({ data_type: 'integer', is_nullable: 'NO' });
    expect(byName.workspace_layout_rev.column_default).toContain('0');
  });

  it('the check constraint accepts null and a small JSON object, and rejects non-objects and payloads over 4096 bytes', async () => {
    const userId = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(userId, 'constraint');

      await client.query(
        'update public.user_settings set workspace_layout = $2 where user_id = $1',
        [userId, JSON.stringify({ v: 1, desktop: { 'left.open': true }, mobile: {} })],
      );
      await client.query('update public.user_settings set workspace_layout = null where user_id = $1', [userId]);

      await client.query('SAVEPOINT not_object');
      await expect(
        client.query('update public.user_settings set workspace_layout = $2 where user_id = $1', [userId, JSON.stringify([1, 2])]),
      ).rejects.toThrow(/user_settings_workspace_layout_check/);
      await client.query('ROLLBACK TO SAVEPOINT not_object');

      await client.query('SAVEPOINT not_string');
      await expect(
        client.query('update public.user_settings set workspace_layout = $2 where user_id = $1', [userId, JSON.stringify('layout')]),
      ).rejects.toThrow(/user_settings_workspace_layout_check/);
      await client.query('ROLLBACK TO SAVEPOINT not_string');

      await client.query('SAVEPOINT too_big');
      const oversized = { v: 1, desktop: {}, mobile: {}, pad: 'x'.repeat(4200) };
      await expect(
        client.query('update public.user_settings set workspace_layout = $2 where user_id = $1', [userId, JSON.stringify(oversized)]),
      ).rejects.toThrow(/user_settings_workspace_layout_check/);
      await client.query('ROLLBACK TO SAVEPOINT too_big');
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('is owner-only under RLS: the owner can write and read, another user cannot read or change the row', async () => {
    const ownerId = randomUUID();
    const otherUserId = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(ownerId, 'owner');
      await createUser(otherUserId, 'other');

      await client.query('set local role authenticated');
      await client.query(`select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`, [ownerId]);

      const layout = { v: 1, desktop: { 'left.open': false }, mobile: {} };
      const saved = await client.query<{ workspace_layout_rev: number }>(
        `update public.user_settings
            set workspace_layout = $2, workspace_layout_rev = workspace_layout_rev + 1
          where user_id = $1
        returning workspace_layout_rev`,
        [ownerId, JSON.stringify(layout)],
      );
      expect(saved.rowCount).toBe(1);
      expect(saved.rows[0].workspace_layout_rev).toBe(1);

      await client.query(`select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`, [otherUserId]);
      const visible = await client.query('select user_id from public.user_settings where user_id = $1', [ownerId]);
      expect(visible.rowCount).toBe(0);
      const changed = await client.query(
        'update public.user_settings set workspace_layout = $2 where user_id = $1',
        [ownerId, JSON.stringify({ v: 1, desktop: {}, mobile: {} })],
      );
      expect(changed.rowCount).toBe(0);
    } finally {
      await client.query('ROLLBACK');
    }
  });
});
