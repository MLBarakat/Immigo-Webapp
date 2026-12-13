// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from 'pg';

/**
 * PR-A (M-1, M-2, M-3): duration, the learning-activity write guard and the
 * single in-progress interview. Each test runs in a transaction that is rolled
 * back, so the local database is left unchanged.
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
    [userId, `${userId}-${suffix}@learning-activity.test`],
  );
}

/** Run the rest of the test as the authenticated owner. */
async function actAs(userId: string): Promise<void> {
  await client.query(`select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`, [userId]);
  await client.query(`select pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true)`);
  await client.query('set local role authenticated');
}

async function insertActivity(
  userId: string,
  overrides: { mode?: string; sessionId?: string | null; examId?: string | null } = {},
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `insert into public.learning_activities (user_id, mode, test_version, session_id, exam_id)
     values ($1, $2, '2020', $3, $4)
     returning id`,
    [userId, overrides.mode ?? 'practice', overrides.sessionId ?? null, overrides.examId ?? null],
  );
  return result.rows[0].id;
}

describe('M-1 mock exam duration', () => {
  it('adds a nullable non-negative integer duration_seconds', async () => {
    const columns = await client.query<{ data_type: string; is_nullable: string }>(
      `select data_type, is_nullable
         from information_schema.columns
        where table_schema = 'public' and table_name = 'mock_exams'
          and column_name = 'duration_seconds'`,
    );
    expect(columns.rows[0]).toEqual({ data_type: 'integer', is_nullable: 'YES' });

    const userId = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(userId, 'duration');
      await expect(
        client.query(
          `insert into public.mock_exams (user_id, test_version, duration_seconds)
           values ($1, '2020', -1)`,
          [userId],
        ),
      ).rejects.toThrow(/check constraint/i);
    } finally {
      await client.query('ROLLBACK');
    }
  });
});

describe('M-2 learning-activity write guard', () => {
  it('grants only the lifecycle columns to authenticated clients', async () => {
    const allowed = await client.query<{ column_name: string }>(
      `select column_name from information_schema.column_privileges
        where table_schema = 'public' and table_name = 'learning_activities'
          and grantee = 'authenticated' and privilege_type = 'INSERT'
        order by column_name`,
    );
    expect(allowed.rows.map((row) => row.column_name)).toEqual([
      'exam_id', 'focus_category_ids', 'mode', 'session_id', 'test_version', 'user_id',
    ]);

    const updates = await client.query<{ column_name: string }>(
      `select column_name from information_schema.column_privileges
        where table_schema = 'public' and table_name = 'learning_activities'
          and grantee = 'authenticated' and privilege_type = 'UPDATE'
        order by column_name`,
    );
    expect(updates.rows.map((row) => row.column_name)).toEqual([
      'ended_at', 'exam_id', 'last_activity_at', 'outcome', 'session_id', 'summary_shown_at',
    ]);

    const table = await client.query<{ has_insert: boolean; has_update: boolean }>(
      `select has_table_privilege('authenticated', 'public.learning_activities', 'INSERT') as has_insert,
              has_table_privilege('authenticated', 'public.learning_activities', 'UPDATE') as has_update`,
    );
    expect(table.rows[0]).toEqual({ has_insert: false, has_update: false });
  });

  it('rejects a client insert for another user', async () => {
    const owner = randomUUID();
    const other = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'insert-owner');
      await createUser(other, 'insert-other');
      await actAs(owner);
      await expect(insertActivity(other)).rejects.toThrow(/must belong/i);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('rejects identity changes on update', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'identity');
      const activityId = await insertActivity(owner);
      // Column grants already block a client from touching mode/started_at, so
      // the trigger itself is exercised at table-owner level.
      await client.query('SAVEPOINT mode_change');
      await expect(
        client.query('update public.learning_activities set mode = $2 where id = $1', [activityId, 'study']),
      ).rejects.toThrow(/identity columns are immutable/i);
      await client.query('ROLLBACK TO SAVEPOINT mode_change');
      await expect(
        client.query('update public.learning_activities set started_at = now() - interval \'1 day\' where id = $1', [activityId]),
      ).rejects.toThrow(/identity columns are immutable/i);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('rejects reopening an ended activity', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'reopen');
      const activityId = await insertActivity(owner);
      await client.query(
        `update public.learning_activities set ended_at = now(), outcome = 'exited' where id = $1`,
        [activityId],
      );
      await actAs(owner);
      await expect(
        client.query('update public.learning_activities set ended_at = null, outcome = null where id = $1', [activityId]),
      ).rejects.toThrow(/cannot be reopened/i);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('rejects a session or exam that another user owns', async () => {
    const owner = randomUUID();
    const other = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'links-owner');
      await createUser(other, 'links-other');
      const foreignSession = await client.query<{ id: string }>(
        'insert into public.sessions (user_id) values ($1) returning id',
        [other],
      );
      const foreignExam = await client.query<{ id: string }>(
        `insert into public.mock_exams (user_id, test_version) values ($1, '2020') returning id`,
        [other],
      );
      await actAs(owner);
      await client.query('SAVEPOINT foreign_session');
      await expect(
        insertActivity(owner, { sessionId: foreignSession.rows[0].id }),
      ).rejects.toThrow(/session is not owned/i);
      await client.query('ROLLBACK TO SAVEPOINT foreign_session');
      await client.query('SAVEPOINT foreign_exam');
      await expect(
        insertActivity(owner, { examId: foreignExam.rows[0].id }),
      ).rejects.toThrow(/exam is not owned/i);
      await client.query('ROLLBACK TO SAVEPOINT foreign_exam');
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('M-4 lets only the service role freeze set_size and set_reason', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'set-size');
      const activityId = await insertActivity(owner);
      await actAs(owner);
      await client.query('SAVEPOINT client_set_size');
      await expect(
        client.query('update public.learning_activities set set_size = 6 where id = $1', [activityId]),
      ).rejects.toThrow(/permission denied/i);
      await client.query('ROLLBACK TO SAVEPOINT client_set_size');

      // Service role writes both columns, which the trigger allows.
      await client.query('RESET ROLE');
      await client.query(`select pg_catalog.set_config('request.jwt.claim.role', 'service_role', true)`);
      await client.query(
        `update public.learning_activities set set_size = 6, set_reason = 'weekly_share' where id = $1`,
        [activityId],
      );
      const frozen = await client.query<{ set_size: number; set_reason: string }>(
        'select set_size, set_reason from public.learning_activities where id = $1',
        [activityId],
      );
      expect(frozen.rows[0]).toEqual({ set_size: 6, set_reason: 'weekly_share' });

      await expect(
        client.query('update public.learning_activities set set_size = 41 where id = $1', [activityId]),
      ).rejects.toThrow(/check constraint/i);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('keeps reads and updates owner-only', async () => {
    const owner = randomUUID();
    const other = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'rls-owner');
      await createUser(other, 'rls-other');
      const activityId = await insertActivity(owner);

      await actAs(other);
      const visible = await client.query('select id from public.learning_activities where id = $1', [activityId]);
      expect(visible.rowCount).toBe(0);
      const changed = await client.query(
        `update public.learning_activities set outcome = 'exited', ended_at = now() where id = $1`,
        [activityId],
      );
      expect(changed.rowCount).toBe(0);

      await actAs(owner);
      const own = await client.query('select id from public.learning_activities where id = $1', [activityId]);
      expect(own.rowCount).toBe(1);
    } finally {
      await client.query('ROLLBACK');
    }
  });
});

describe('M-3 one in-progress interview and atomic start', () => {
  it('blocks a second in-progress exam for the same user', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'unique');
      await client.query(`insert into public.mock_exams (user_id, test_version) values ($1, '2020')`, [owner]);
      await expect(
        client.query(`insert into public.mock_exams (user_id, test_version) values ($1, '2020')`, [owner]),
      ).rejects.toThrow(/duplicate key|unique/i);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('abandons the previous interview and inserts the new one in one call', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'atomic');
      const previous = await client.query<{ id: string }>(
        `insert into public.mock_exams (user_id, test_version, status) values ($1, '2020', 'in_progress') returning id`,
        [owner],
      );
      await actAs(owner);
      const started = await client.query<{ id: string; status: string }>(
        `select id, status from public.start_mock_exam($1, null, '2020', false, '{}', '{}', 'q-001')`,
        [randomUUID()],
      );
      expect(started.rows[0]?.status).toBe('in_progress');

      const statuses = await client.query<{ id: string; status: string }>(
        `select id, status from public.mock_exams where user_id = $1 order by created_at`,
        [owner],
      );
      const byId = Object.fromEntries(statuses.rows.map((row) => [row.id, row.status]));
      expect(byId[previous.rows[0].id]).toBe('abandoned');
      expect(Object.values(byId).filter((status) => status === 'in_progress')).toHaveLength(1);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('leaves the old interview in progress when the new start fails', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'rollback-start');
      await client.query(
        `insert into public.mock_exams (user_id, test_version, status) values ($1, '2020', 'in_progress')`,
        [owner],
      );
      await actAs(owner);
      await client.query('SAVEPOINT failed_start');
      await expect(
        client.query(
          `select * from public.start_mock_exam($1, null, '2020', false, '{}', '{}', '')`,
          [randomUUID()],
        ),
      ).rejects.toThrow(/first question is required/i);
      await client.query('ROLLBACK TO SAVEPOINT failed_start');
      const status = await client.query<{ status: string }>(
        `select status from public.mock_exams where user_id = $1`,
        [owner],
      );
      expect(status.rows[0]?.status).toBe('in_progress');
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('refuses a session owned by another user before abandoning anything', async () => {
    const owner = randomUUID();
    const other = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'start-owner');
      await createUser(other, 'start-other');
      await client.query(
        `insert into public.mock_exams (user_id, test_version, status) values ($1, '2020', 'in_progress')`,
        [owner],
      );
      const foreignSession = await client.query<{ id: string }>(
        'insert into public.sessions (user_id) values ($1) returning id',
        [other],
      );
      await actAs(owner);
      await client.query('SAVEPOINT foreign_start');
      await expect(
        client.query(
          `select * from public.start_mock_exam($1, $2, '2020', false, '{}', '{}', 'q-001')`,
          [randomUUID(), foreignSession.rows[0].id],
        ),
      ).rejects.toThrow(/session is not owned/i);
      await client.query('ROLLBACK TO SAVEPOINT foreign_start');
      const status = await client.query<{ status: string }>(
        `select status from public.mock_exams where user_id = $1`,
        [owner],
      );
      expect(status.rows[0]?.status).toBe('in_progress');
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('is not executable by anon', async () => {
    const privileges = await client.query<{ can_execute: boolean }>(
      `select has_function_privilege('anon',
        'public.start_mock_exam(uuid,uuid,text,boolean,text[],text[],text)',
        'EXECUTE') as can_execute`,
    );
    expect(privileges.rows[0]?.can_execute).toBe(false);
  });
});

describe('M-5 early completion guard', () => {
  async function addAnswers(userId: string, activityId: string, count: number): Promise<void> {
    for (let index = 0; index < count; index += 1) {
      await client.query(
        `insert into public.graded_answers (user_id, activity_id, item_id, verdict)
         values ($1, $2, $3, 'correct')`,
        [userId, activityId, `item-${index}`],
      );
    }
  }

  it('rejects completed before the frozen set size is reached', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'early-complete');
      const activityId = await insertActivity(owner);
      await client.query(
        `update public.learning_activities set set_size = 5, set_reason = 'weekly_share' where id = $1`,
        [activityId],
      );
      await addAnswers(owner, activityId, 4);

      await actAs(owner);
      await expect(
        client.query(
          `update public.learning_activities
              set outcome = 'completed', ended_at = now()
            where id = $1`,
          [activityId],
        ),
      ).rejects.toThrow(/cannot complete before its frozen size/i);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('accepts completed at the frozen set size', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'natural-complete');
      const activityId = await insertActivity(owner);
      await client.query(
        `update public.learning_activities set set_size = 5, set_reason = 'weekly_share' where id = $1`,
        [activityId],
      );
      await addAnswers(owner, activityId, 5);

      await actAs(owner);
      const updated = await client.query(
        `update public.learning_activities
            set outcome = 'completed', ended_at = now()
          where id = $1`,
        [activityId],
      );
      expect(updated.rowCount).toBe(1);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('accepts an early completion only after the service role marks a fatigue end', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'fatigue-complete');
      const activityId = await insertActivity(owner);
      await client.query(
        `update public.learning_activities set set_size = 8, set_reason = 'weekly_share' where id = $1`,
        [activityId],
      );
      await addAnswers(owner, activityId, 4);

      await actAs(owner);
      await client.query('SAVEPOINT early_complete');
      await expect(
        client.query(
          `update public.learning_activities
              set outcome = 'completed', ended_at = now()
            where id = $1`,
          [activityId],
        ),
      ).rejects.toThrow(/cannot complete before its frozen size/i);
      await client.query('ROLLBACK TO SAVEPOINT early_complete');

      await client.query('RESET ROLE');
      await client.query(`select pg_catalog.set_config('request.jwt.claim.role', 'service_role', true)`);
      await client.query(
        `update public.learning_activities set set_reason = 'fatigue_end' where id = $1`,
        [activityId],
      );

      await actAs(owner);
      const updated = await client.query(
        `update public.learning_activities
            set outcome = 'completed', ended_at = now()
          where id = $1`,
        [activityId],
      );
      expect(updated.rowCount).toBe(1);
    } finally {
      await client.query('ROLLBACK');
    }
  });

  it('leaves Standard interviews without a frozen set size unaffected', async () => {
    const owner = randomUUID();
    await client.query('BEGIN');
    try {
      await createUser(owner, 'standard-complete');
      const activityId = await insertActivity(owner, { mode: 'standard' });
      await actAs(owner);
      const updated = await client.query(
        `update public.learning_activities
            set outcome = 'completed', ended_at = now()
          where id = $1`,
        [activityId],
      );
      expect(updated.rowCount).toBe(1);
    } finally {
      await client.query('ROLLBACK');
    }
  });
});
