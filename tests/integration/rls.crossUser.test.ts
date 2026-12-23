// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from 'pg';

/**
 * Behavioral row-level-security check (IDOR). The catalog tests prove that RLS
 * is enabled; this proves it holds: signed in as user A, every learner-owned
 * table refuses to show, change, delete or create rows that belong to user B.
 *
 * The table list is discovered from the schema (every public table with a
 * `user_id` column), so a new table is covered automatically. For each table a
 * row for user B is created by the owner connection with only `user_id` and
 * column defaults; tables that need more columns than that are reported in
 * `uncovered` and must stay under a small ceiling, so a new table cannot
 * silently escape the check.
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

async function ownedTables(): Promise<string[]> {
  const { rows } = await client.query<{ table_name: string }>(`
    select c.table_name
    from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name = 'user_id' and t.table_type = 'BASE TABLE'
    order by c.table_name`);
  return rows.map((row) => row.table_name);
}


/** Columns whose CHECK constraint needs a specific value that cannot be derived from the type. */
const COLUMN_OVERRIDES: Record<string, Record<string, unknown>> = {
  learner_progress_snapshots: { pool_size: 1, test_version: '2020' },
};

interface RequiredColumn { column_name: string; data_type: string; udt_name: string }

/** Values for the NOT NULL columns without a default, chosen by column type. */
async function requiredValues(
  table: string,
  userId: string,
  overrides: Record<string, unknown> = {},
): Promise<{ columns: string[]; values: unknown[] }> {
  const { rows } = await client.query<RequiredColumn>(
    `select column_name, data_type, udt_name
       from information_schema.columns
      where table_schema = 'public' and table_name = $1
        and is_nullable = 'NO' and column_default is null and is_generated = 'NEVER'
        and column_name <> 'user_id'
      order by ordinal_position`,
    [table],
  );
  const columns = ['user_id'];
  const values: unknown[] = [userId];
  for (const column of rows) {
    columns.push(column.column_name);
    if (column.column_name in overrides) {
      values.push(overrides[column.column_name]);
      continue;
    }
    switch (column.data_type) {
      case 'uuid': values.push(randomUUID()); break;
      case 'integer': case 'bigint': case 'smallint': case 'numeric': case 'double precision': case 'real': values.push(0); break;
      case 'boolean': values.push(false); break;
      case 'jsonb': case 'json': values.push('{}'); break;
      case 'ARRAY': values.push('{}'); break;
      case 'timestamp with time zone': case 'timestamp without time zone': values.push(new Date().toISOString()); break;
      case 'date': values.push('2026-01-01'); break;
      case 'USER-DEFINED': {
        const label = await client.query<{ enumlabel: string }>(
          `select e.enumlabel from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = $1 order by e.enumsortorder limit 1`,
          [column.udt_name],
        );
        values.push(label.rows[0]?.enumlabel ?? null);
        break;
      }
      default: values.push(await allowedText(table, column.column_name));
    }
  }
  return { columns, values };
}

/** First value allowed by a CHECK constraint on a text column, or a plain placeholder. */
async function allowedText(table: string, column: string): Promise<string> {
  const { rows } = await client.query<{ def: string }>(
    `select pg_get_constraintdef(c.oid) as def
       from pg_constraint c
       join pg_class r on r.oid = c.conrelid
       join pg_namespace n on n.oid = r.relnamespace
      where c.contype = 'c' and n.nspname = 'public' and r.relname = $1`,
    [table],
  );
  for (const { def } of rows) {
    if (!def.includes(column)) continue;
    const match = def.match(/'([^']+)'::/);
    if (match) return match[1];
  }
  return 'xxxxxxxxxxxxxxxxxxxx';
}

async function insertOwnedBy(table: string, userId: string, depth = 0): Promise<Record<string, unknown>> {
  if (depth > 3) throw new Error(`foreign key chain too deep at ${table}`);
  const fks = await client.query<{ column_name: string; ref_table: string; ref_column: string }>(
    `select a.attname as column_name, rc.relname as ref_table, ra.attname as ref_column
       from pg_constraint c
       join pg_class r on r.oid = c.conrelid
       join pg_namespace n on n.oid = r.relnamespace
       join pg_class rc on rc.oid = c.confrelid
       join pg_namespace rn on rn.oid = rc.relnamespace
       join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
       join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
      where c.contype = 'f' and array_length(c.conkey, 1) = 1
        and n.nspname = 'public' and r.relname = $1 and rn.nspname = 'public'
        and a.attnotnull and a.attname <> 'user_id'`,
    [table],
  );
  const overrides: Record<string, unknown> = { ...(COLUMN_OVERRIDES[table] ?? {}) };
  for (const fk of fks.rows) {
    const parent = await insertOwnedBy(fk.ref_table, userId, depth + 1);
    overrides[fk.column_name] = parent[fk.ref_column];
  }
  const seed = await requiredValues(table, userId, overrides);
  const placeholders = seed.values.map((_, index) => `$${index + 1}`).join(', ');
  const columnList = seed.columns.map((c) => `"${c}"`).join(', ');
  const result = await client.query(
    `insert into public."${table}" (${columnList}) values (${placeholders}) returning *`,
    seed.values,
  );
  return result.rows[0] as Record<string, unknown>;
}

async function asUser(userId: string): Promise<void> {
  await client.query('reset role');
  await client.query('set local role authenticated');
  await client.query(`select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`, [userId]);
  await client.query(`select pg_catalog.set_config('request.jwt.claims', $1, true)`, [
    JSON.stringify({ sub: userId, role: 'authenticated' }),
  ]);
}

describe('RLS: one learner cannot reach another learner\'s rows', () => {
  it('blocks read, update, delete and insert across users on every learner-owned table', async () => {
    const userA = randomUUID();
    const userB = randomUUID();
    const tables = await ownedTables();
    expect(tables.length, 'learner-owned tables found').toBeGreaterThan(5);

    const covered: string[] = [];
    const uncovered: string[] = [];
    const violations: string[] = [];

    await client.query('BEGIN');
    try {
      for (const [id, tag] of [[userA, 'a'], [userB, 'b']] as const) {
        await client.query(
          `insert into auth.users (id, aud, role, email, encrypted_password)
           values ($1, 'authenticated', 'authenticated', $2, '')`,
          [id, `${id}-${tag}@rls-cross-user.test`],
        );
      }

      for (const table of tables) {
        // Owner connection (bypasses RLS): create a row for user B using defaults.
        await client.query('savepoint seed_row');
        let seeded = true;
        try {
          await insertOwnedBy(table, userB);
        } catch (error) {
          console.log(`[RLS seed] ${table}: ${(error as Error).message}`);
          await client.query('rollback to savepoint seed_row');
          seeded = false;
        }
        if (!seeded) {
          uncovered.push(table);
          continue;
        }
        covered.push(table);

        await client.query('savepoint as_a');
        await asUser(userA);

        const visible = await client.query(`select count(*)::int as n from public."${table}" where user_id = $1`, [userB]);
        if (visible.rows[0].n !== 0) violations.push(`${table}: user A can SELECT user B rows`);

        for (const [verb, sql] of [
          ['UPDATE', `update public."${table}" set user_id = user_id where user_id = $1`],
          ['DELETE', `delete from public."${table}" where user_id = $1`],
        ] as const) {
          try {
            const result = await client.query(sql, [userB]);
            if ((result.rowCount ?? 0) !== 0) violations.push(`${table}: user A can ${verb} user B rows (${result.rowCount})`);
          } catch {
            // A permission error is also a refusal.
          }
        }

        await client.query('rollback to savepoint as_a');
        await client.query('reset role');
        await client.query('savepoint as_a_insert');
        await asUser(userA);
        let inserted = false;
        try {
          await insertOwnedBy(table, userB);
          inserted = true;
        } catch {
          inserted = false;
        }
        if (inserted) violations.push(`${table}: user A can INSERT a row owned by user B`);
        await client.query('rollback to savepoint as_a_insert');
        await client.query('reset role');
        // Remove this table's rows (and any parent rows) so the next table starts clean.
        await client.query('rollback to savepoint seed_row');
      }
    } finally {
      await client.query('rollback');
    }

    expect(violations, `RLS violations:\n${violations.join('\n')}`).toEqual([]);
    // Guard against the check quietly covering nothing.
    expect(covered.length, `covered tables: ${covered.join(', ')}`).toBeGreaterThanOrEqual(14);
    // A new learner-owned table must be seedable here (add a COLUMN_OVERRIDES entry
    // if a CHECK constraint needs a specific value), so it cannot escape the check.
    expect(uncovered, `tables this test could not seed: ${uncovered.join(", ")}`).toEqual([]);
    console.log(`[RLS cross-user] covered ${covered.length}: ${covered.join(", ")}`);
  }, 120000);
});
