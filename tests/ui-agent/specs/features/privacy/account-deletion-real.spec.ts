import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { Client } from 'pg';
import {
  PERSONA_PASSWORD,
  getAdminClient,
  localSupabaseConfig,
  seedPersona,
} from '../../../seed/seedPersona';

/**
 * PRV-01: deleting an account really removes the learner's data.
 *
 * The UI tier mocks the delete call (MOD-03), and the Lambda's unit test mocks
 * Supabase, so neither proves that nothing is left behind. This runs the REAL
 * `deleteAccount` handler against the local Supabase for a richly seeded
 * learner, then checks every public table that has a `user_id` column, plus the
 * auth user itself. The table list comes from the schema, so a new learner-owned
 * table that is not removed by the cascade fails this test.
 *
 * Local Supabase only: seedPersona and the handler's config both refuse a
 * non-local URL.
 */
const connectionString =
  process.env.SUPABASE_DB_URL ||
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:55322/postgres';

test.describe('feature: account deletion removes learner data (PRV-01)', () => {
  test('PRV-01 the real deleteAccount handler leaves no learner rows and no auth user', async () => {
    test.setTimeout(180000);
    const config = localSupabaseConfig();
    const seeded = await seedPersona('P03-struggling');
    const userId = seeded.userId;

    const db = new Client({ connectionString });
    await db.connect();
    try {
      const { rows: tables } = await db.query<{ table_name: string }>(`
        select c.table_name
          from information_schema.columns c
          join information_schema.tables t
            on t.table_schema = c.table_schema and t.table_name = c.table_name
         where c.table_schema = 'public' and c.column_name = 'user_id' and t.table_type = 'BASE TABLE'
         order by c.table_name`);
      const owned = tables.map((row) => row.table_name);
      expect(owned.length, 'learner-owned tables found').toBeGreaterThan(5);

      const countRows = async (table: string) => {
        const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from public."${table}" where user_id = $1`, [userId]);
        return rows[0].n;
      };

      // The learner really has data before deletion, so "zero after" means something.
      const before: Record<string, number> = {};
      for (const table of owned) before[table] = await countRows(table);
      const withData = Object.entries(before).filter(([, n]) => n > 0).map(([table]) => table);
      expect(withData.length, `tables holding learner data before deletion: ${withData.join(', ')}`).toBeGreaterThanOrEqual(4);

      // Sign in as the learner to get a real access token, then call the real handler.
      const anon = createClient(config.url, config.anonKey, {
        auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
      });
      const { data: session, error } = await anon.auth.signInWithPassword({ email: seeded.email, password: PERSONA_PASSWORD });
      expect(error, 'persona sign-in').toBeNull();
      const token = session.session?.access_token ?? '';
      expect(token).not.toBe('');

      const { handler } = await import('../../../../../amplify/functions/deleteAccount/handler');
      const unauthorized = await handler({ headers: { Authorization: 'Bearer not-a-real-token' }, body: '{}' } as never);
      expect(unauthorized.statusCode, 'an invalid token deletes nothing').toBe(401);
      expect(await countRows('user_settings'), 'rows untouched after the rejected call').toBe(before.user_settings);

      const result = await handler({ headers: { Authorization: `Bearer ${token}` }, body: '{}' } as never);
      expect(result.statusCode, result.body).toBe(200);
      expect(JSON.parse(result.body)).toEqual({ deleted: true });

      // Nothing left in any learner-owned table.
      const leftovers: string[] = [];
      for (const table of owned) {
        const n = await countRows(table);
        if (n !== 0) leftovers.push(`${table}: ${n}`);
      }
      expect(leftovers, `rows left behind:\n${leftovers.join('\n')}`).toEqual([]);

      // The auth user is gone, and so is the ability to sign in.
      const { data: gone } = await getAdminClient().auth.admin.getUserById(userId);
      expect(gone.user, 'auth user removed').toBeNull();
      const retry = await anon.auth.signInWithPassword({ email: seeded.email, password: PERSONA_PASSWORD });
      expect(retry.error, 'sign-in after deletion is refused').not.toBeNull();
    } finally {
      await db.end();
    }
  });
});
