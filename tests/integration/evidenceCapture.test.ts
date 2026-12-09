// @vitest-environment node
//
// PLAN-REC-01 PR-04 M2: the local database is the source of truth for the
// evidence shape. This test runs by default against the migrated local stack.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from 'pg';

const connectionString =
  process.env.SUPABASE_DB_URL ||
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:55322/postgres';

let client: Client;

interface EvidenceRow {
  id?: string;
  attempt_number: number | null;
  input_method: string | null;
  reasked: boolean | null;
  used_hint: boolean;
}

interface SessionEvidenceRow {
  id?: string;
  current_item_attempts: number;
  current_item_hint_used: boolean;
}

beforeAll(async () => {
  client = new Client({ connectionString });
  await client.connect();
}, 30000);

afterAll(async () => {
  await client.end();
});

describe('PLAN-REC-01 PR-04 M2 evidence persistence', () => {
  it('round-trips M2 evidence for the owner, validates it, and hides it from other users', async () => {
    const ownerId = randomUUID();
    const otherUserId = randomUUID();

    await client.query('BEGIN');
    try {
      for (const [userId, suffix] of [[ownerId, 'owner'], [otherUserId, 'other']] as const) {
        await client.query(
          `insert into auth.users (id, aud, role, email, encrypted_password)
           values ($1, 'authenticated', 'authenticated', $2, '')`,
          [userId, `${userId}-${suffix}@evidence.test`],
        );
      }

      await client.query('set local role authenticated');
      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [ownerId],
      );

      const evidence = {
        attempt_number: 1,
        input_method: 'text',
        reasked: false,
        used_hint: false,
      };
      const inserted = await client.query<EvidenceRow>(`
        insert into public.graded_answers (
          user_id, item_id, verdict, attempt_number, input_method, reasked, used_hint
        )
        values ($1, 'q-001', 'correct', $2, $3, $4, $5)
        returning id, attempt_number, input_method, reasked, used_hint
      `, [
        ownerId,
        evidence.attempt_number,
        evidence.input_method,
        evidence.reasked,
        evidence.used_hint,
      ]);
      expect(inserted.rows[0]).toMatchObject(evidence);

      const readBack = await client.query<EvidenceRow>(`
        select attempt_number, input_method, reasked, used_hint
        from public.graded_answers
        where id = $1
      `, [inserted.rows[0]?.id]);
      expect(readBack.rows[0]).toEqual(evidence);

      await client.query('savepoint invalid_attempt');
      let rejectedAttempt = false;
      try {
        await client.query(
          `update public.graded_answers set attempt_number = 0 where id = $1`,
          [inserted.rows[0]?.id],
        );
      } catch {
        rejectedAttempt = true;
      }
      expect(rejectedAttempt).toBe(true);
      await client.query('rollback to savepoint invalid_attempt');

      await client.query('savepoint invalid_input');
      let rejectedInput = false;
      try {
        await client.query(
          `update public.graded_answers set input_method = 'gesture' where id = $1`,
          [inserted.rows[0]?.id],
        );
      } catch {
        rejectedInput = true;
      }
      expect(rejectedInput).toBe(true);
      await client.query('rollback to savepoint invalid_input');

      await client.query('savepoint cross_owner_insert');
      let rejectedCrossOwner = false;
      try {
        await client.query(`
          insert into public.graded_answers (user_id, item_id, verdict, attempt_number)
          values ($1, 'q-001', 'correct', 1)
        `, [otherUserId]);
      } catch {
        rejectedCrossOwner = true;
      }
      expect(rejectedCrossOwner).toBe(true);
      await client.query('rollback to savepoint cross_owner_insert');

      const sessionInsert = await client.query<SessionEvidenceRow>(`
        insert into public.sessions (user_id, current_item_id)
        values ($1, 'q-001')
        returning current_item_attempts, current_item_hint_used
      `, [ownerId]);
      expect(sessionInsert.rows[0]).toEqual({
        current_item_attempts: 0,
        current_item_hint_used: false,
      });

      const sessionUpdate = await client.query<SessionEvidenceRow>(`
        update public.sessions
        set current_item_attempts = 2, current_item_hint_used = true
        where user_id = $1
        returning current_item_attempts, current_item_hint_used
      `, [ownerId]);
      expect(sessionUpdate.rows[0]).toEqual({
        current_item_attempts: 2,
        current_item_hint_used: true,
      });

      await client.query('reset role');
      const otherSession = await client.query<{ id: string }>(`
        insert into public.sessions (user_id, current_item_id)
        values ($1, 'q-001')
        returning id
      `, [otherUserId]);
      await client.query('set local role authenticated');
      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [ownerId],
      );
      const hiddenSession = await client.query(
        'select id from public.sessions where id = $1',
        [otherSession.rows[0]?.id],
      );
      expect(hiddenSession.rows).toEqual([]);
    } finally {
      await client.query('rollback');
    }
  });
});
