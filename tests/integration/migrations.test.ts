// @vitest-environment node
//
// Behavioral schema guard. It reads the live local database after migrations
// have been applied, so it checks what PostgreSQL actually enforces instead of
// matching the text of a particular migration file.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type QueryResultRow } from 'pg';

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

async function query<T extends QueryResultRow>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await client.query<T>(sql, params);
  return result.rows;
}

describe('supabase schema and RLS', () => {
  it('enables row level security on every public table', async () => {
    const rows = await query<{ relname: string }>(`
      select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind in ('r', 'p')
        and not c.relrowsecurity
      order by 1
    `);

    expect(rows.map((row) => row.relname)).toEqual([]);
  });

  it('defines graded_answers with an owner-scoped policy', async () => {
    const tables = await query<{ exists: boolean }>(`
      select to_regclass('public.graded_answers') is not null as exists
    `);
    expect(tables[0]?.exists).toBe(true);

    const policies = await query<{ qual: string | null }>(`
      select qual
      from pg_policies
      where schemaname = 'public' and tablename = 'graded_answers' and cmd in ('SELECT', 'ALL')
    `);
    expect(policies.some((policy) => policy.qual?.includes('auth.uid()'))).toBe(true);
  });

  it('adds durable learning-goal fields to owner-scoped user settings', async () => {
    const columns = await query<{ column_name: string; is_nullable: string }>(`
      select column_name, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'user_settings'
        and column_name in ('learning_goal', 'weekly_graded_answer_target')
      order by column_name
    `);

    expect(columns).toEqual([
      { column_name: 'learning_goal', is_nullable: 'YES' },
      { column_name: 'weekly_graded_answer_target', is_nullable: 'YES' },
    ]);

    const policies = await query<{ qual: string | null; with_check: string | null }>(`
      select qual, with_check
      from pg_policies
      where schemaname = 'public' and tablename = 'user_settings' and cmd = 'ALL'
    `);
    expect(policies.some(
      (policy) => policy.qual?.includes('auth.uid()') && policy.with_check?.includes('auth.uid()'),
    )).toBe(true);

    const rls = await query<{ relrowsecurity: boolean }>(`
      select relrowsecurity
      from pg_class
      where oid = 'public.user_settings'::regclass
    `);
    expect(rls[0]?.relrowsecurity).toBe(true);

    const constraints = await query<{ definition: string }>(`
      select pg_get_constraintdef(oid) as definition
      from pg_constraint
      where conrelid = 'public.user_settings'::regclass
        and conname in ('user_settings_learning_goal_length_check', 'user_settings_weekly_target_positive_check')
    `);
    expect(constraints.map((row) => row.definition)).toEqual(expect.arrayContaining([
      expect.stringContaining('learning_goal'),
      expect.stringContaining('weekly_graded_answer_target'),
    ]));
  });

  it('PLAN-REC-01 PR-03 M1 adds nullable learner-profile columns with server-side validation', async () => {
    const columns = await query<{
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(`
      select column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'user_settings'
        and column_name in (
          'learning_motivation',
          'interview_timeframe',
          'self_rated_civics',
          'spoken_english_level',
          'n400_filing_window',
          'age_residency_exception',
          'learning_profile_updated_at',
          'learning_profile_version'
        )
      order by column_name
    `);

    expect(columns).toEqual([
      { column_name: 'age_residency_exception', data_type: 'text', is_nullable: 'YES' },
      { column_name: 'interview_timeframe', data_type: 'text', is_nullable: 'YES' },
      { column_name: 'learning_motivation', data_type: 'text', is_nullable: 'YES' },
      {
        column_name: 'learning_profile_updated_at',
        data_type: 'timestamp with time zone',
        is_nullable: 'YES',
      },
      { column_name: 'learning_profile_version', data_type: 'smallint', is_nullable: 'YES' },
      { column_name: 'n400_filing_window', data_type: 'text', is_nullable: 'YES' },
      { column_name: 'self_rated_civics', data_type: 'text', is_nullable: 'YES' },
      { column_name: 'spoken_english_level', data_type: 'text', is_nullable: 'YES' },
    ]);

    const constraints = await query<{ conname: string; definition: string }>(`
      select conname, pg_get_constraintdef(oid) as definition
      from pg_constraint
      where conrelid = 'public.user_settings'::regclass
        and conname in (
          'user_settings_learning_motivation_check',
          'user_settings_interview_timeframe_check',
          'user_settings_self_rated_civics_check',
          'user_settings_spoken_english_level_check',
          'user_settings_n400_filing_window_check',
          'user_settings_age_residency_exception_check',
          'user_settings_learning_profile_version_check'
        )
      order by conname
    `);

    expect(constraints.map((constraint) => constraint.conname)).toEqual([
      'user_settings_age_residency_exception_check',
      'user_settings_interview_timeframe_check',
      'user_settings_learning_motivation_check',
      'user_settings_learning_profile_version_check',
      'user_settings_n400_filing_window_check',
      'user_settings_self_rated_civics_check',
      'user_settings_spoken_english_level_check',
    ]);

    const definitions = Object.fromEntries(
      constraints.map((constraint) => [constraint.conname, constraint.definition]),
    ) as Record<string, string>;
    expect(definitions.user_settings_learning_motivation_check).toContain('pass_interview');
    expect(definitions.user_settings_learning_motivation_check).toContain('build_confidence');
    expect(definitions.user_settings_interview_timeframe_check).toContain('within_1_month');
    expect(definitions.user_settings_interview_timeframe_check).toContain('awaiting_notice');
    expect(definitions.user_settings_self_rated_civics_check).toContain('almost_none');
    expect(definitions.user_settings_self_rated_civics_check).toContain('nearly_all');
    expect(definitions.user_settings_spoken_english_level_check).toContain('just_starting');
    expect(definitions.user_settings_spoken_english_level_check).toContain('fluent');
    expect(definitions.user_settings_n400_filing_window_check).toContain('before_2025_10_20');
    expect(definitions.user_settings_n400_filing_window_check).toContain('unsure');
    expect(definitions.user_settings_age_residency_exception_check).toContain('exception_50_20');
    expect(definitions.user_settings_age_residency_exception_check).toContain('special_65_20');
    expect(definitions.user_settings_learning_profile_version_check).toContain('>= 1');

    const policies = await query<{ qual: string | null; with_check: string | null }>(`
      select qual, with_check
      from pg_policies
      where schemaname = 'public' and tablename = 'user_settings' and cmd = 'ALL'
    `);
    expect(policies.some(
      (policy) => policy.qual?.includes('auth.uid()') && policy.with_check?.includes('auth.uid()'),
    )).toBe(true);

    const rls = await query<{ relrowsecurity: boolean }>(`
      select relrowsecurity
      from pg_class
      where oid = 'public.user_settings'::regclass
    `);
    expect(rls[0]?.relrowsecurity).toBe(true);
  });

  it('PLAN-REC-01 PR-04 M2 adds validated evidence fields and per-item counters', async () => {
    const gradedColumns = await query<{
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(`
      select column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'graded_answers'
        and column_name in ('attempt_number', 'input_method', 'reasked', 'used_hint')
      order by column_name
    `);

    expect(gradedColumns).toEqual([
      { column_name: 'attempt_number', data_type: 'smallint', is_nullable: 'YES' },
      { column_name: 'input_method', data_type: 'text', is_nullable: 'YES' },
      { column_name: 'reasked', data_type: 'boolean', is_nullable: 'YES' },
      { column_name: 'used_hint', data_type: 'boolean', is_nullable: 'NO' },
    ]);

    const sessionColumns = await query<{
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>(`
      select column_name, data_type, is_nullable, column_default
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'sessions'
        and column_name in ('current_item_attempts', 'current_item_hint_used')
      order by column_name
    `);

    expect(sessionColumns).toEqual([
      {
        column_name: 'current_item_attempts',
        data_type: 'smallint',
        is_nullable: 'NO',
        column_default: expect.stringContaining('0'),
      },
      {
        column_name: 'current_item_hint_used',
        data_type: 'boolean',
        is_nullable: 'NO',
        column_default: expect.stringContaining('false'),
      },
    ]);

    const constraints = await query<{ conname: string; definition: string }>(`
      select conname, pg_get_constraintdef(oid) as definition
      from pg_constraint
      where conrelid = 'public.graded_answers'::regclass
        and conname in ('graded_answers_attempt_number_check', 'graded_answers_input_method_check')
      order by conname
    `);

    expect(constraints.map((constraint) => constraint.conname)).toEqual([
      'graded_answers_attempt_number_check',
      'graded_answers_input_method_check',
    ]);
    expect(constraints[0]?.definition).toContain('attempt_number >= 1');
    expect(constraints[1]?.definition).toContain("'voice'");
    expect(constraints[1]?.definition).toContain("'text'");

    for (const table of ['graded_answers', 'sessions']) {
      const rls = await query<{ relrowsecurity: boolean }>(
        'select relrowsecurity from pg_class where oid = $1::regclass',
        [`public.${table}`],
      );
      expect(rls[0]?.relrowsecurity).toBe(true);

      const policies = await query<{ qual: string | null; with_check: string | null }>(`
        select qual, with_check
        from pg_policies
        where schemaname = 'public' and tablename = $1 and cmd = 'ALL'
      `, [table]);
      expect(policies.some((policy) => policy.qual?.includes('auth.uid()'))).toBe(true);
      if (table === 'graded_answers') {
        expect(policies.some((policy) => policy.with_check?.includes('auth.uid()'))).toBe(true);
      }
    }
  });

  it('stores account-wide Question Bank preferences in user settings', async () => {
    const columns = await query<{ column_name: string; is_nullable: string }>(`
      select column_name, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'user_settings'
        and column_name in ('question_bank_test_version', 'include_english_simulation')
      order by column_name
    `);

    expect(columns).toEqual([
      { column_name: 'include_english_simulation', is_nullable: 'YES' },
      { column_name: 'question_bank_test_version', is_nullable: 'YES' },
    ]);

    const constraints = await query<{ definition: string }>(`
      select pg_get_constraintdef(oid) as definition
      from pg_constraint
      where conrelid = 'public.user_settings'::regclass
        and conname = 'user_settings_question_bank_test_version_check'
    `);
    expect(constraints).toHaveLength(1);
    expect(constraints[0]?.definition).toContain("'2008'");
    expect(constraints[0]?.definition).toContain("'2020'");
  });

  it('stores immutable per-exam decisions and grants the atomic save only to authenticated users', async () => {
    const columns = await query<{ column_name: string; data_type: string; is_nullable: string }>(`
      select column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'mock_exams'
        and column_name in ('review_decision', 'review_decision_note', 'review_decision_at')
      order by column_name
    `);
    expect(columns).toEqual([
      { column_name: 'review_decision', data_type: 'text', is_nullable: 'YES' },
      { column_name: 'review_decision_at', data_type: 'timestamp with time zone', is_nullable: 'YES' },
      { column_name: 'review_decision_note', data_type: 'text', is_nullable: 'YES' },
    ]);

    const constraints = await query<{ definition: string }>(`
      select pg_get_constraintdef(oid) as definition
      from pg_constraint
      where conrelid = 'public.mock_exams'::regclass
        and conname in (
          'mock_exams_review_decision_check',
          'mock_exams_review_decision_timestamp_check',
          'mock_exams_review_decision_note_check'
        )
    `);
    expect(constraints).toHaveLength(3);
    const decisionCheck = constraints.map((row) => row.definition).join(' ');
    expect(decisionCheck).not.toContain('review_answers');
    expect(decisionCheck).toContain('finish_for_now');

    const routine = await query<{
      security_definer: boolean;
      settings: string[] | null;
      anon_execute: boolean;
      authenticated_execute: boolean;
    }>(`
      select
        p.prosecdef as security_definer,
        p.proconfig as settings,
        has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute
      from pg_proc p
      where p.oid = to_regprocedure('public.record_mock_exam_review_decision(uuid,text,text)')
    `);
    expect(routine).toHaveLength(1);
    expect(routine[0]?.security_definer).toBe(false);
    expect(routine[0]?.settings).toContain('search_path=""');
    expect(routine[0]?.anon_execute).toBe(false);
    expect(routine[0]?.authenticated_execute).toBe(true);

    const triggers = await query<{ tgname: string }>(`
      select tgname
      from pg_trigger
      where tgrelid = 'public.mock_exams'::regclass
        and not tgisinternal
        and tgname like 'guard_mock_exam_review_decision_%'
    `);
    expect(triggers.map((trigger) => trigger.tgname).sort()).toEqual([
      'guard_mock_exam_review_decision_insert',
      'guard_mock_exam_review_decision_update',
    ]);
  });

  it('restricts active_user_sessions to the authenticated owner', async () => {
    const policies = await query<{
      cmd: string;
      qual: string | null;
      with_check: string | null;
    }>(`
      select cmd, qual, with_check
      from pg_policies
      where schemaname = 'public' and tablename = 'active_user_sessions'
    `);

    expect(policies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          cmd: 'SELECT',
          qual: expect.stringContaining('auth.uid()'),
        }),
        expect.objectContaining({
          cmd: 'INSERT',
          with_check: expect.stringContaining('auth.uid()'),
        }),
        expect.objectContaining({
          cmd: 'UPDATE',
          qual: expect.stringContaining('auth.uid()'),
          with_check: expect.stringContaining('auth.uid()'),
        }),
      ]),
    );
  });

  it('persists mock exam English columns and request uniqueness', async () => {
    const columns = await query<{ column_name: string }>(`
      select column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'mock_exams'
        and column_name in ('english_stage', 'reading_prompt_ids', 'writing_prompt_ids')
    `);
    expect(columns.map((column) => column.column_name).sort()).toEqual([
      'english_stage',
      'reading_prompt_ids',
      'writing_prompt_ids',
    ]);

    const indexes = await query<{ indexdef: string }>(`
      select indexdef
      from pg_indexes
      where schemaname = 'public' and tablename = 'mock_exam_english_answers'
    `);
    expect(
      indexes.some(
        (index) =>
          index.indexdef.includes('UNIQUE') &&
          index.indexdef.includes('exam_id') &&
          index.indexdef.includes('request_id'),
      ),
    ).toBe(true);

    const rls = await query<{ relrowsecurity: boolean }>(`
      select relrowsecurity
      from pg_class
      where oid = 'public.mock_exam_english_answers'::regclass
    `);
    expect(rls[0]?.relrowsecurity).toBe(true);
  });

  it('F-17 M5 retires the legacy question_mastery view', async () => {
    const rows = await query<{ exists: boolean }>(`
      select to_regclass('public.question_mastery') is not null as exists
    `);
    expect(rows[0]?.exists).toBe(false);
  });

  it('creates a profile for every new auth user with a safe search_path', async () => {
    const triggers = await query<{ tgname: string }>(`
      select t.tgname
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal
    `);
    expect(triggers.map((trigger) => trigger.tgname)).toContain('on_auth_user_created');

    const functions = await query<{ proconfig: string[] | null }>(`
      select proconfig
      from pg_proc
      where oid = to_regprocedure('public.handle_new_user()')
    `);
    expect(
      (functions[0]?.proconfig ?? []).some((setting) => setting.startsWith('search_path=')),
    ).toBe(true);
  });

  it('keeps profiles private to their owner', async () => {
    const policies = await query<{
      roles: string[];
      qual: string | null;
      cmd: string;
    }>(`
      select roles::text[] as roles, qual, cmd
      from pg_policies
      where schemaname = 'public' and tablename = 'profiles' and cmd in ('SELECT', 'ALL')
    `);

    expect(policies.length).toBeGreaterThan(0);
    for (const policy of policies) {
      expect(policy.roles).not.toContain('public');
      expect(policy.qual).toContain('auth.uid()');
    }
  });

  it('enables RLS and owner policies on session_reports with a cascading FK', async () => {
    const rls = await query<{ relrowsecurity: boolean }>(`
      select relrowsecurity
      from pg_class
      where oid = 'public.session_reports'::regclass
    `);
    expect(rls[0]?.relrowsecurity).toBe(true);

    const policies = await query<{ cmd: string }>(`
      select cmd
      from pg_policies
      where schemaname = 'public' and tablename = 'session_reports'
    `);
    expect(policies.map((policy) => policy.cmd).sort()).toEqual([
      'DELETE',
      'INSERT',
      'SELECT',
      'UPDATE',
    ]);

    const foreignKeys = await query<{ confdeltype: string }>(`
      select confdeltype
      from pg_constraint
      where conrelid = 'public.session_reports'::regclass and contype = 'f'
    `);
    expect(foreignKeys.some((foreignKey) => foreignKey.confdeltype === 'c')).toBe(true);
  });

  it('does not expose mutating functions to anon', async () => {
    const rows = await query<{ proname: string; anon_can_execute: boolean }>(`
      select p.proname,
             has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in ('purge_old_messages', 'handle_new_user', 'match_progress_reports')
      order by 1
    `);

    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.anon_can_execute).toBe(false);
    }
  });

  // `sessions` is intentionally excluded: it models a learning window with
  // started_at/ended_at/local_date and has no meaningful created_at/updated_at.
  it('gives every public table except sessions uniform created_at/updated_at columns', async () => {
    const detail = await query<{
      relname: string;
      attname: string;
      attnotnull: boolean;
      default_expr: string | null;
    }>(`
      select c.relname, a.attname, a.attnotnull,
             pg_get_expr(d.adbin, d.adrelid) as default_expr
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid
        and a.attname in ('created_at', 'updated_at')
        and a.attnum > 0 and not a.attisdropped
      left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where n.nspname = 'public' and c.relkind in ('r', 'p')
      order by c.relname, a.attname
    `);

    const tables = await query<{ relname: string }>(`
      select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
        and c.relname <> 'sessions'
      order by c.relname
    `);

    // Any BEFORE UPDATE row trigger counts as updated_at maintenance.
    const triggerRows = await query<{ relname: string; tgname: string }>(`
      select c.relname, t.tgname
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and not t.tgisinternal
        and (t.tgtype::int & 2) = 2   -- BEFORE
        and (t.tgtype::int & 16) = 16 -- UPDATE
    `);

    for (const table of tables) {
      const columns = detail.filter((column) => column.relname === table.relname);
      expect(
        columns.map((column) => column.attname).sort(),
        `${table.relname} must have both created_at and updated_at`,
      ).toEqual(['created_at', 'updated_at']);
      for (const column of columns) {
        expect(column.attnotnull, `${table.relname}.${column.attname} must be NOT NULL`).toBe(true);
        expect(column.default_expr, `${table.relname}.${column.attname} must default to now()`).toBe(
          'now()',
        );
      }

      expect(
        triggerRows.filter((trigger) => trigger.relname === table.relname).length,
        `${table.relname} must maintain updated_at on update`,
      ).toBeGreaterThan(0);
    }
  });

  it('keeps the maintenance purge RPC out of client roles', async () => {
    const rows = await query<{
      anon_can_execute: boolean;
      authenticated_can_execute: boolean;
      service_role_can_execute: boolean;
    }>(`
      select has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
             has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_can_execute
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.oid = to_regprocedure('public.purge_old_messages()')
    `);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      anon_can_execute: false,
      authenticated_can_execute: false,
      service_role_can_execute: true,
    });
  });

  it('keeps the daily session RPC available to authenticated users', async () => {
    const rows = await query<{ allowed: boolean }>(`
      select has_function_privilege(
        'authenticated',
        'public.get_or_create_daily_learning_session(uuid,text)',
        'EXECUTE'
      ) as allowed
    `);
    expect(rows[0]?.allowed).toBe(true);
  });

  it('PLAN-REC-01 PR-05 M3/M4 defines validated, immutable recommendation history', async () => {
    const snapshotColumns = await query<{
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(`
      select column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'learner_progress_snapshots'
        and column_name in (
          'id', 'user_id', 'engine_version', 'trigger', 'test_version', 'pool_kind', 'stage',
          'readiness', 'readiness_low', 'readiness_high', 'coverage', 'mastered_items',
          'pool_size', 'primary_action_type', 'plan', 'created_at', 'updated_at'
        )
      order by column_name
    `);
    expect(snapshotColumns).toEqual([
      { column_name: 'coverage', data_type: 'numeric', is_nullable: 'NO' },
      { column_name: 'created_at', data_type: 'timestamp with time zone', is_nullable: 'NO' },
      { column_name: 'engine_version', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'id', data_type: 'uuid', is_nullable: 'NO' },
      { column_name: 'mastered_items', data_type: 'integer', is_nullable: 'NO' },
      { column_name: 'plan', data_type: 'jsonb', is_nullable: 'NO' },
      { column_name: 'pool_kind', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'pool_size', data_type: 'integer', is_nullable: 'NO' },
      { column_name: 'primary_action_type', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'readiness', data_type: 'numeric', is_nullable: 'YES' },
      { column_name: 'readiness_high', data_type: 'numeric', is_nullable: 'YES' },
      { column_name: 'readiness_low', data_type: 'numeric', is_nullable: 'YES' },
      { column_name: 'stage', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'test_version', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'trigger', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'updated_at', data_type: 'timestamp with time zone', is_nullable: 'NO' },
      { column_name: 'user_id', data_type: 'uuid', is_nullable: 'NO' },
    ]);

    const snapshotConstraints = await query<{ conname: string; definition: string }>(`
      select conname, pg_get_constraintdef(oid) as definition
      from pg_constraint
      where conrelid = 'public.learner_progress_snapshots'::regclass and contype = 'c'
      order by conname
    `);
    const snapshotChecks = Object.fromEntries(
      snapshotConstraints.map((constraint) => [constraint.conname, constraint.definition]),
    ) as Record<string, string>;
    expect(Object.keys(snapshotChecks).sort()).toEqual([
      'learner_progress_snapshots_counts_check',
      'learner_progress_snapshots_coverage_check',
      'learner_progress_snapshots_plan_check',
      'learner_progress_snapshots_pool_kind_check',
      'learner_progress_snapshots_primary_action_type_check',
      'learner_progress_snapshots_readiness_band_check',
      'learner_progress_snapshots_readiness_check',
      'learner_progress_snapshots_stage_check',
      'learner_progress_snapshots_test_version_check',
      'learner_progress_snapshots_trigger_check',
    ]);
    expect(snapshotChecks.learner_progress_snapshots_trigger_check).toContain('backfill_replay');
    expect(snapshotChecks.learner_progress_snapshots_test_version_check).toContain('2020');
    expect(snapshotChecks.learner_progress_snapshots_pool_kind_check).toContain('special_65_20');
    expect(snapshotChecks.learner_progress_snapshots_stage_check).toContain('rehearsing');
    expect(snapshotChecks.learner_progress_snapshots_primary_action_type_check).toContain('start_mode');
    expect(snapshotChecks.learner_progress_snapshots_readiness_check).toContain('<= (1)::numeric');
    expect(snapshotChecks.learner_progress_snapshots_readiness_band_check).toContain('readiness_low');
    expect(snapshotChecks.learner_progress_snapshots_coverage_check).toContain('<= (1)::numeric');
    expect(snapshotChecks.learner_progress_snapshots_counts_check).toContain('mastered_items <= pool_size');
    expect(snapshotChecks.learner_progress_snapshots_plan_check).toContain("jsonb_typeof(plan) = 'object'");

    const eventColumns = await query<{ column_name: string; data_type: string; is_nullable: string }>(`
      select column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'recommendation_events'
        and column_name in (
          'id', 'user_id', 'snapshot_id', 'action_id', 'action_type', 'event', 'surface',
          'created_at', 'updated_at'
        )
      order by column_name
    `);
    expect(eventColumns).toEqual([
      { column_name: 'action_id', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'action_type', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'created_at', data_type: 'timestamp with time zone', is_nullable: 'NO' },
      { column_name: 'event', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'id', data_type: 'uuid', is_nullable: 'NO' },
      { column_name: 'snapshot_id', data_type: 'uuid', is_nullable: 'YES' },
      { column_name: 'surface', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'updated_at', data_type: 'timestamp with time zone', is_nullable: 'NO' },
      { column_name: 'user_id', data_type: 'uuid', is_nullable: 'NO' },
    ]);

    const eventConstraints = await query<{ conname: string; definition: string }>(`
      select conname, pg_get_constraintdef(oid) as definition
      from pg_constraint
      where conrelid = 'public.recommendation_events'::regclass and contype = 'c'
      order by conname
    `);
    const eventChecks = Object.fromEntries(
      eventConstraints.map((constraint) => [constraint.conname, constraint.definition]),
    ) as Record<string, string>;
    expect(Object.keys(eventChecks).sort()).toEqual([
      'recommendation_events_action_id_check',
      'recommendation_events_action_type_check',
      'recommendation_events_event_check',
      'recommendation_events_surface_check',
    ]);
    expect(eventChecks.recommendation_events_event_check).toContain('overridden');
    expect(eventChecks.recommendation_events_surface_check).toContain('welcome_banner');
    expect(eventChecks.recommendation_events_action_type_check).toContain('special_list_unavailable');

    const indexes = await query<{ indexname: string; indexdef: string }>(`
      select indexname, indexdef
      from pg_indexes
      where schemaname = 'public' and tablename in ('learner_progress_snapshots', 'recommendation_events')
    `);
    const indexByName = Object.fromEntries(
      indexes.map((index) => [index.indexname, index.indexdef]),
    ) as Record<string, string>;
    expect(Object.keys(indexByName).sort()).toEqual(expect.arrayContaining([
      'idx_learner_progress_snapshots_user_created',
      'recommendation_events_pkey',
      'recommendation_events_user_snapshot_action_event_key',
      'learner_progress_snapshots_pkey',
      'idx_recommendation_events_user_created',
    ]));
    expect(indexByName.idx_learner_progress_snapshots_user_created).toContain('created_at DESC');
    expect(indexByName.recommendation_events_user_snapshot_action_event_key).toContain('UNIQUE');

    const foreignKeys = await query<{ table_name: string; conname: string; confdeltype: string }>(`
      select c.relname as table_name, conname, confdeltype
      from pg_constraint fk
      join pg_class c on c.oid = fk.conrelid
      where conrelid in (
        'public.learner_progress_snapshots'::regclass,
        'public.recommendation_events'::regclass
      ) and contype = 'f'
      order by 1, 2
    `);
    expect(foreignKeys).toEqual([
      { table_name: 'learner_progress_snapshots', conname: 'learner_progress_snapshots_user_id_fkey', confdeltype: 'c' },
      { table_name: 'recommendation_events', conname: 'recommendation_events_snapshot_id_fkey', confdeltype: 'n' },
      { table_name: 'recommendation_events', conname: 'recommendation_events_user_id_fkey', confdeltype: 'c' },
    ]);

    const triggers = await query<{ relname: string; tgname: string }>(`
      select c.relname, t.tgname
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      where not t.tgisinternal
        and c.relname in ('learner_progress_snapshots', 'recommendation_events')
        and t.tgname like 'set_%_updated_at'
      order by 1, 2
    `);
    expect(triggers).toEqual([
      { relname: 'learner_progress_snapshots', tgname: 'set_learner_progress_snapshots_updated_at' },
      { relname: 'recommendation_events', tgname: 'set_recommendation_events_updated_at' },
    ]);

    for (const table of ['learner_progress_snapshots', 'recommendation_events']) {
      const policies = await query<{ cmd: string; roles: string[]; qual: string | null; with_check: string | null }>(`
        select cmd, roles::text[] as roles, qual, with_check
        from pg_policies
        where schemaname = 'public' and tablename = $1
        order by cmd
      `, [table]);
      expect(policies.map((policy) => policy.cmd)).toEqual(['INSERT', 'SELECT']);
      for (const policy of policies) {
        expect(policy.roles).toEqual(['authenticated']);
        expect((policy.qual ?? policy.with_check ?? '')).toContain('auth.uid()');
      }
    }

    const anonAccess = await query<{ snapshots: boolean; events: boolean }>(`
      select has_table_privilege('anon', 'public.learner_progress_snapshots', 'SELECT') as snapshots,
             has_table_privilege('anon', 'public.recommendation_events', 'SELECT') as events
    `);
    expect(anonAccess[0]).toEqual({ snapshots: false, events: false });
  });

  it('PLAN-REC-01 PR-05 M3/M4 keeps history owner-scoped and deduplicates events', async () => {
    const ownerId = randomUUID();
    const otherUserId = randomUUID();

    await client.query('BEGIN');
    try {
      for (const userId of [ownerId, otherUserId]) {
        await client.query(
          `insert into auth.users (id, aud, role, email, encrypted_password)
           values ($1, 'authenticated', 'authenticated', $2, '')`,
          [userId, `${userId}@recommendation.test`],
        );
      }

      await client.query('set local role authenticated');
      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [ownerId],
      );

      const inserted = await client.query<{ id: string }>(`
        insert into public.learner_progress_snapshots (
          user_id, engine_version, trigger, test_version, pool_kind, stage,
          readiness, readiness_low, readiness_high, coverage, mastered_items,
          pool_size, primary_action_type, plan
        )
        values ($1, 'reco-1.0.0', 'onboarding', '2020', 'full', 'foundation',
                0.5000, 0.4000, 0.6000, 0.2500, 8, 32, 'start_mode', $2::jsonb)
        returning id
      `, [ownerId, JSON.stringify({ engineVersion: 'reco-1.0.0', plan: true })]);
      const snapshotId = inserted.rows[0]?.id;
      if (!snapshotId) throw new Error('Snapshot insert did not return an id.');

      const readable = await client.query<{ id: string }>(
        'select id from public.learner_progress_snapshots where id = $1',
        [snapshotId],
      );
      expect(readable.rows).toEqual([{ id: snapshotId }]);

      async function expectRejected(label: string, sql: string, params: unknown[] = []): Promise<void> {
        await client.query('savepoint rejection');
        let rejected = false;
        try {
          await client.query(sql, params);
        } catch {
          rejected = true;
        }
        await client.query('rollback to savepoint rejection');
        expect(rejected, `${label} must be rejected`).toBe(true);
      }

      await expectRejected('another user\'s snapshot', `
        insert into public.learner_progress_snapshots (
          user_id, engine_version, trigger, test_version, pool_kind, stage,
          coverage, mastered_items, pool_size, primary_action_type, plan
        )
        values ($1, 'reco-1.0.0', 'onboarding', '2020', 'full', 'foundation',
                0.0000, 0, 32, 'start_mode', '{}'::jsonb)
      `, [otherUserId]);

      await expectRejected('invalid readiness band', `
        insert into public.learner_progress_snapshots (
          user_id, engine_version, trigger, test_version, pool_kind, stage,
          readiness, readiness_low, readiness_high, coverage, mastered_items,
          pool_size, primary_action_type, plan
        )
        values ($1, 'reco-1.0.0', 'onboarding', '2020', 'full', 'foundation',
                0.5000, 0.6000, 0.7000, 0.2500, 8, 32, 'start_mode', '{}'::jsonb)
      `, [ownerId]);

      const eventSql = `
        insert into public.recommendation_events (
          user_id, snapshot_id, action_id, action_type, event, surface
        )
        values ($1, $2, 'start_mode:practice:all', 'start_mode', 'shown', 'next_step_card')
      `;
      await client.query(eventSql, [ownerId, snapshotId]);
      await expectRejected('duplicate event', eventSql, [ownerId, snapshotId]);
      await expectRejected('another user\'s event', `
        insert into public.recommendation_events (
          user_id, snapshot_id, action_id, action_type, event, surface
        )
        values ($1, $2, 'start_mode:practice:all', 'start_mode', 'accepted', 'next_step_card')
      `, [otherUserId, snapshotId]);

      const snapshotUpdate = await client.query(
        `update public.learner_progress_snapshots set engine_version = 'tampered' where id = $1`,
        [snapshotId],
      );
      expect(snapshotUpdate.rowCount).toBe(0);
      const snapshotDelete = await client.query(
        'delete from public.learner_progress_snapshots where id = $1',
        [snapshotId],
      );
      expect(snapshotDelete.rowCount).toBe(0);

      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [otherUserId],
      );
      const hiddenSnapshot = await client.query<{ id: string }>(
        'select id from public.learner_progress_snapshots where id = $1',
        [snapshotId],
      );
      expect(hiddenSnapshot.rows).toEqual([]);
      const hiddenEvents = await client.query<{ id: string }>(
        'select id from public.recommendation_events where user_id = $1',
        [ownerId],
      );
      expect(hiddenEvents.rows).toEqual([]);
    } finally {
      await client.query('rollback');
    }
  });

  it('F-08 PR-2 stores validated report facts with owner-only access', async () => {
    const columns = await query<{ column_name: string; data_type: string; is_nullable: string }>(`
      select column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'daily_progress_reports'
        and column_name = 'report_facts'
    `);
    expect(columns).toEqual([
      { column_name: 'report_facts', data_type: 'jsonb', is_nullable: 'YES' },
    ]);

    const constraints = await query<{ conname: string; definition: string }>(`
      select conname, pg_get_constraintdef(oid) as definition
      from pg_constraint
      where conrelid = 'public.daily_progress_reports'::regclass
        and conname = 'daily_progress_reports_report_facts_check'
    `);
    expect(constraints).toHaveLength(1);
    expect(constraints[0]?.definition).toContain("jsonb_typeof(report_facts) = 'object'");
    expect(constraints[0]?.definition).toContain('24576');

    const ownerId = randomUUID();
    const otherUserId = randomUUID();

    await client.query('BEGIN');
    try {
      for (const userId of [ownerId, otherUserId]) {
        await client.query(
          `insert into auth.users (id, aud, role, email, encrypted_password)
           values ($1, 'authenticated', 'authenticated', $2, '')`,
          [userId, `${userId}@report-facts.test`],
        );
      }

      await client.query('set local role authenticated');
      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [ownerId],
      );

      const inserted = await client.query<{ id: string }>(`
        insert into public.daily_progress_reports (user_id, date, report_markdown, report_facts)
        values ($1, '2026-12-09', 'report', '{"v":1,"today":{"answered":10}}'::jsonb)
        returning id
      `, [ownerId]);
      const reportId = inserted.rows[0]?.id;
      if (!reportId) throw new Error('Report insert did not return an id.');

      async function expectRejected(label: string, sql: string, params: unknown[] = []): Promise<void> {
        await client.query('savepoint rejection');
        let rejected = false;
        try {
          await client.query(sql, params);
        } catch {
          rejected = true;
        }
        await client.query('rollback to savepoint rejection');
        expect(rejected, `${label} must be rejected`).toBe(true);
      }

      await expectRejected('an array payload', `
        insert into public.daily_progress_reports (user_id, date, report_markdown, report_facts)
        values ($1, '2026-12-10', 'report', '[]'::jsonb)
      `, [ownerId]);

      await expectRejected('a scalar payload', `
        insert into public.daily_progress_reports (user_id, date, report_markdown, report_facts)
        values ($1, '2026-12-11', 'report', '"not an object"'::jsonb)
      `, [ownerId]);

      await expectRejected('an oversized payload', `
        insert into public.daily_progress_reports (user_id, date, report_markdown, report_facts)
        values ($1, '2026-12-12', 'report', $2::jsonb)
      `, [ownerId, JSON.stringify({ v: 1, pad: 'x'.repeat(24576) })]);

      const readable = await client.query<{ id: string }>(
        'select id from public.daily_progress_reports where id = $1',
        [reportId],
      );
      expect(readable.rows).toEqual([{ id: reportId }]);

      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [otherUserId],
      );
      const hidden = await client.query<{ id: string }>(
        'select id from public.daily_progress_reports where id = $1',
        [reportId],
      );
      expect(hidden.rows).toEqual([]);

      await expectRejected('another user\'s report', `
        insert into public.daily_progress_reports (user_id, date, report_markdown, report_facts)
        values ($1, '2026-12-13', 'report', '{"v":1}'::jsonb)
      `, [ownerId]);

      const update = await client.query(
        `update public.daily_progress_reports set report_markdown = 'tampered' where id = $1`,
        [reportId],
      );
      expect(update.rowCount).toBe(0);
      const removed = await client.query(
        'delete from public.daily_progress_reports where id = $1',
        [reportId],
      );
      expect(removed.rowCount).toBe(0);
    } finally {
      await client.query('rollback');
    }
  });

  it('PLAN-REC-01 PR-05 cascades history on account deletion and nulls events on snapshot deletion', async () => {
    const ownerId = randomUUID();
    const otherUserId = randomUUID();

    await client.query('BEGIN');
    try {
      for (const userId of [ownerId, otherUserId]) {
        await client.query(
          `insert into auth.users (id, aud, role, email, encrypted_password)
           values ($1, 'authenticated', 'authenticated', $2, '')`,
          [userId, `${userId}@cascade.test`],
        );
      }

      const ownerSnapshot = await client.query<{ id: string }>(`
        insert into public.learner_progress_snapshots (
          user_id, engine_version, trigger, test_version, pool_kind, stage,
          coverage, mastered_items, pool_size, primary_action_type, plan
        )
        values ($1, 'reco-1.0.0', 'session_end', '2020', 'full', 'building',
                0.5000, 16, 32, 'review_due', '{}'::jsonb)
        returning id
      `, [ownerId]);
      const ownerSnapshotId = ownerSnapshot.rows[0]?.id;
      if (!ownerSnapshotId) throw new Error('Owner snapshot insert did not return an id.');

      const otherSnapshot = await client.query<{ id: string }>(`
        insert into public.learner_progress_snapshots (
          user_id, engine_version, trigger, test_version, pool_kind, stage,
          coverage, mastered_items, pool_size, primary_action_type, plan
        )
        values ($1, 'reco-1.0.0', 'session_end', '2020', 'full', 'building',
                0.2500, 8, 32, 'start_mode', '{}'::jsonb)
        returning id
      `, [otherUserId]);
      const otherSnapshotId = otherSnapshot.rows[0]?.id;
      if (!otherSnapshotId) throw new Error('Other snapshot insert did not return an id.');

      await client.query(`
        insert into public.recommendation_events (
          user_id, snapshot_id, action_id, action_type, event, surface
        ) values
          ($1, $2, 'start_mode:practice:all', 'start_mode', 'shown', 'next_step_card'),
          ($3, $4, 'review_due:practice:10', 'review_due', 'shown', 'right_panel')
      `, [ownerId, ownerSnapshotId, otherUserId, otherSnapshotId]);

      await client.query('delete from public.learner_progress_snapshots where id = $1', [ownerSnapshotId]);
      const detached = await client.query<{ snapshot_id: string | null; count: number }>(`
        select snapshot_id, count(*)::int as count
        from public.recommendation_events
        where user_id = $1
        group by snapshot_id
      `, [ownerId]);
      expect(detached.rows).toEqual([{ snapshot_id: null, count: 1 }]);

      await client.query('delete from auth.users where id = $1', [otherUserId]);
      const remaining = await client.query<{ snapshots: number; events: number }>(`
        select
          (select count(*)::int from public.learner_progress_snapshots where user_id = $1) as snapshots,
          (select count(*)::int from public.recommendation_events where user_id = $1) as events
      `, [otherUserId]);
      expect(remaining.rows[0]).toEqual({ snapshots: 0, events: 0 });
    } finally {
      await client.query('rollback');
    }
  });

  it('PR-2 §4.1 stores one open learning activity per owner with owner-only access', async () => {
    const rls = await query<{ relrowsecurity: boolean }>(`
      select relrowsecurity
      from pg_class
      where oid = 'public.learning_activities'::regclass
    `);
    expect(rls[0]?.relrowsecurity).toBe(true);

    const policies = await query<{ cmd: string; roles: string[]; qual: string | null; with_check: string | null }>(`
      select cmd, roles::text[] as roles, qual, with_check
      from pg_policies
      where schemaname = 'public' and tablename = 'learning_activities'
      order by cmd
    `);
    expect(policies.map((policy) => policy.cmd)).toEqual(['INSERT', 'SELECT', 'UPDATE']);
    for (const policy of policies) {
      expect(policy.roles).toEqual(['authenticated']);
      expect((policy.qual ?? policy.with_check ?? '')).toContain('auth.uid()');
    }

    const columns = await query<{ column_name: string; data_type: string; is_nullable: string }>(`
      select column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public' and table_name = 'graded_answers' and column_name = 'activity_id'
    `);
    expect(columns).toEqual([{ column_name: 'activity_id', data_type: 'uuid', is_nullable: 'YES' }]);

    const foreignKeys = await query<{ conname: string; confdeltype: string }>(`
      select conname, confdeltype
      from pg_constraint
      where conrelid = 'public.graded_answers'::regclass and conname = 'graded_answers_activity_id_fkey'
    `);
    expect(foreignKeys).toEqual([{ conname: 'graded_answers_activity_id_fkey', confdeltype: 'n' }]);

    const indexes = await query<{ indexname: string; indexdef: string }>(`
      select indexname, indexdef
      from pg_indexes
      where schemaname = 'public' and tablename = 'learning_activities'
    `);
    const oneOpen = indexes.find((index) => index.indexname === 'learning_activities_one_open_per_user');
    expect(oneOpen?.indexdef).toContain('UNIQUE');
    expect(oneOpen?.indexdef).toContain('ended_at IS NULL');

    const ownerId = randomUUID();
    const otherUserId = randomUUID();

    await client.query('BEGIN');
    try {
      for (const userId of [ownerId, otherUserId]) {
        await client.query(
          `insert into auth.users (id, aud, role, email, encrypted_password)
           values ($1, 'authenticated', 'authenticated', $2, '')`,
          [userId, `${userId}@activity.test`],
        );
      }

      await client.query('set local role authenticated');
      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [ownerId],
      );

      const inserted = await client.query<{ id: string }>(`
        insert into public.learning_activities (user_id, mode, test_version, focus_category_ids)
        values ($1, 'practice', '2020', array['geography'])
        returning id
      `, [ownerId]);
      const activityId = inserted.rows[0]?.id;
      if (!activityId) throw new Error('Activity insert did not return an id.');

      const readable = await client.query<{ id: string }>(
        'select id from public.learning_activities where id = $1',
        [activityId],
      );
      expect(readable.rows).toEqual([{ id: activityId }]);

      async function expectRejected(label: string, sql: string, params: unknown[] = []): Promise<void> {
        await client.query('savepoint rejection');
        let rejected = false;
        try {
          await client.query(sql, params);
        } catch {
          rejected = true;
        }
        await client.query('rollback to savepoint rejection');
        expect(rejected, `${label} must be rejected`).toBe(true);
      }

      await expectRejected('a second open activity for the same user', `
        insert into public.learning_activities (user_id, mode, test_version)
        values ($1, 'study', '2020')
      `, [ownerId]);

      await expectRejected('an activity for another user', `
        insert into public.learning_activities (user_id, mode, test_version)
        values ($1, 'practice', '2020')
      `, [otherUserId]);

      await expectRejected('an ended row without an outcome', `
        update public.learning_activities set ended_at = now() where id = $1
      `, [activityId]);

      const update = await client.query(
        `update public.learning_activities
         set ended_at = now(), outcome = 'exited'
         where id = $1`,
        [activityId],
      );
      expect(update.rowCount).toBe(1);

      const reopened = await client.query<{ id: string }>(`
        insert into public.learning_activities (user_id, mode, test_version)
        values ($1, 'study', '2020')
        returning id
      `, [ownerId]);
      expect(reopened.rows).toHaveLength(1);

      const deleted = await client.query(
        'delete from public.learning_activities where id = $1',
        [activityId],
      );
      expect(deleted.rowCount).toBe(0);

      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [otherUserId],
      );
      const hidden = await client.query<{ id: string }>(
        'select id from public.learning_activities where user_id = $1',
        [ownerId],
      );
      expect(hidden.rows).toEqual([]);
    } finally {
      await client.query('rollback');
    }
  });
});
