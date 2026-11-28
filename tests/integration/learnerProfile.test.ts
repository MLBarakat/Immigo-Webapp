// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from 'pg';

const connectionString =
  process.env.SUPABASE_DB_URL ||
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

let client: Client;

beforeAll(async () => {
  client = new Client({ connectionString });
  await client.connect();
}, 30000);

afterAll(async () => {
  await client.end();
});

describe('PLAN-REC-01 PR-03 learner profile persistence', () => {
  it('round-trips M1 answers for the owner and keeps them private and validated', async () => {
    const ownerId = randomUUID();
    const otherUserId = randomUUID();

    await client.query('BEGIN');
    try {
      for (const [userId, suffix] of [[ownerId, 'owner'], [otherUserId, 'other']] as const) {
        await client.query(
          `insert into auth.users (id, aud, role, email, encrypted_password)
           values ($1, 'authenticated', 'authenticated', $2, '')`,
          [userId, `${userId}-${suffix}@learner-profile.test`],
        );
        await client.query('insert into public.user_settings (user_id) values ($1)', [userId]);
      }

      await client.query('set local role authenticated');
      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [ownerId],
      );

      const profileUpdatedAt = new Date('2026-11-28T10:00:00.000Z');
      const profile = {
        learning_motivation: 'pass_interview',
        interview_timeframe: 'one_to_three_months',
        self_rated_civics: 'some',
        spoken_english_level: 'conversational',
        n400_filing_window: 'not_filed',
        age_residency_exception: 'none',
        learning_profile_updated_at: profileUpdatedAt,
        learning_profile_version: 1,
      };

      const saved = await client.query<typeof profile>(`
        update public.user_settings
        set learning_motivation = $2,
            interview_timeframe = $3,
            self_rated_civics = $4,
            spoken_english_level = $5,
            n400_filing_window = $6,
            age_residency_exception = $7,
            learning_profile_updated_at = $8,
            learning_profile_version = $9
        where user_id = $1
        returning learning_motivation, interview_timeframe, self_rated_civics,
          spoken_english_level, n400_filing_window, age_residency_exception,
          learning_profile_updated_at, learning_profile_version
      `, [
        ownerId,
        profile.learning_motivation,
        profile.interview_timeframe,
        profile.self_rated_civics,
        profile.spoken_english_level,
        profile.n400_filing_window,
        profile.age_residency_exception,
        profileUpdatedAt.toISOString(),
        profile.learning_profile_version,
      ]);
      expect(saved.rows[0]).toEqual(profile);

      const ownRow = await client.query<typeof profile>(`
        select learning_motivation, interview_timeframe, self_rated_civics,
          spoken_english_level, n400_filing_window, age_residency_exception,
          learning_profile_updated_at, learning_profile_version
        from public.user_settings
        where user_id = $1
      `, [ownerId]);
      expect(ownRow.rows[0]).toEqual(profile);

      await client.query('savepoint invalid_enum');
      let rejectedEnum = false;
      try {
        await client.query(
          `update public.user_settings set learning_motivation = 'not-a-real-goal' where user_id = $1`,
          [ownerId],
        );
      } catch {
        rejectedEnum = true;
      }
      expect(rejectedEnum).toBe(true);
      await client.query('rollback to savepoint invalid_enum');

      await client.query('savepoint invalid_version');
      let rejectedVersion = false;
      try {
        await client.query(
          `update public.user_settings set learning_profile_version = 0 where user_id = $1`,
          [ownerId],
        );
      } catch {
        rejectedVersion = true;
      }
      expect(rejectedVersion).toBe(true);
      await client.query('rollback to savepoint invalid_version');

      const hiddenRow = await client.query(
        'select learning_motivation from public.user_settings where user_id = $1',
        [otherUserId],
      );
      expect(hiddenRow.rows).toEqual([]);

      const crossOwnerWrite = await client.query(
        `update public.user_settings set learning_motivation = 'learn_civics' where user_id = $1`,
        [otherUserId],
      );
      expect(crossOwnerWrite.rowCount).toBe(0);

      await client.query(
        `select pg_catalog.set_config('request.jwt.claim.sub', $1, true)`,
        [otherUserId],
      );
      const otherRow = await client.query<{ learning_motivation: string | null }>(
        'select learning_motivation from public.user_settings where user_id = $1',
        [otherUserId],
      );
      expect(otherRow.rows).toEqual([{ learning_motivation: null }]);
    } finally {
      await client.query('rollback');
    }
  });
});
