// Phase 1 persona seeder. Uses the Supabase service role against LOCAL Supabase only.
// Every column name comes from docs/DATABASE.md; each insert fails loudly when the
// schema rejects a row, so a stale column cannot silently seed nothing.
import fs from 'node:fs';
import path from 'node:path';
import { config as dotenvConfig } from 'dotenv';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
const personasConfig = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'tests/ui-agent/personas/personas.json'), 'utf8'),
) as { personas: PersonaDefinition[] };
import type { RecommendationDb } from '../../../amplify/functions/shared/recommendation/io/supabase';

dotenvConfig({ path: path.resolve(process.cwd(), '.env.e2e') });
dotenvConfig({ path: path.resolve(process.cwd(), '.env') });

export type PersonaId = string;
export type Row = Record<string, unknown>;

/** Plan frozen time: 2026-12-14T15:00:00-05:00 (account timezone America/New_York). */
export const FROZEN_NOW = new Date('2026-12-14T15:00:00-05:00');
export const FROZEN_NOW_ISO = FROZEN_NOW.toISOString();
export const ACCOUNT_TIMEZONE = 'America/New_York';
export const PERSONA_PASSWORD = 'UiPersona123!';

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '::1', '[::1]'];

export function assertLocalUrl(url: string, purpose: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${purpose}: invalid Supabase URL: ${url}`);
  }
  if (!LOCAL_HOSTS.includes(parsed.hostname)) {
    throw new Error(`${purpose} refuses non-local Supabase target: ${url}`);
  }
  return parsed;
}

export interface LocalSupabaseConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export function localSupabaseConfig(): LocalSupabaseConfig {
  const url = process.env.E2E_SUPABASE_URL
    || process.env.VITE_SUPABASE_URL
    || process.env.SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !anonKey || !serviceRoleKey) {
    throw new Error(
      'UI seeding needs VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY ' +
        '(local stack). Copy them from `npx supabase status -o env` into .env.e2e.',
    );
  }
  assertLocalUrl(url, 'UI seeding');
  return { url, anonKey, serviceRoleKey };
}

let adminClient: SupabaseClient | null = null;

export function getAdminClient(): SupabaseClient {
  if (adminClient) return adminClient;
  const { url, serviceRoleKey } = localSupabaseConfig();
  adminClient = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  return adminClient;
}

/** Structural DB view for the engine snapshot builder. */
export function getEngineDb(): RecommendationDb {
  return getAdminClient() as unknown as RecommendationDb;
}

export interface PersonaDefinition {
  id: string;
  title: string;
  email: string;
  seed: string;
}

export function personaDefinition(id: PersonaId): PersonaDefinition {
  const found = (personasConfig.personas as PersonaDefinition[]).find((entry) => entry.id === id);
  if (!found) throw new Error(`Unknown persona: ${id}`);
  return found;
}

/** Child tables first so foreign keys never block a reset. */
const OWNED_TABLES = [
  'recommendation_events',
  'messages',
  'graded_answers',
  'mock_exam_english_answers',
  'mock_exam_answers',
  'session_reports',
  'learning_activities',
  'mock_exams',
  'sessions',
  'learner_progress_snapshots',
  'daily_progress_reports',
  'feedback',
  'active_user_sessions',
  'user_settings',
] as const;

function check<T extends { error: { message: string } | null }>(result: T, label: string): T {
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return result;
}

async function ensureAuthUser(email: string): Promise<string> {
  const admin = getAdminClient();
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw new Error(`listUsers: ${error.message}`);
  const existing = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
  if (existing) {
    check(
      await admin.auth.admin.updateUserById(existing.id, {
        password: PERSONA_PASSWORD,
        email_confirm: true,
      }),
      'updateUserById',
    );
    return existing.id;
  }
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: PERSONA_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: `UI ${email.split('@')[0]}` },
  });
  if (createError || !created.user) {
    throw new Error(`createUser ${email}: ${createError?.message ?? 'no user returned'}`);
  }
  return created.user.id;
}

async function deleteOwnedRows(userId: string): Promise<void> {
  const db = getAdminClient();
  for (const table of OWNED_TABLES) {
    check(await db.from(table).delete().eq('user_id', userId), `delete ${table}`);
  }
}

/** Delete every user-owned row for a persona without deleting the auth user. */
export async function clearPersona(id: PersonaId): Promise<string> {
  if (id === 'P00-anon') return '00000000-0000-4000-8000-000000000000';
  const def = personaDefinition(id);
  const userId = await ensureAuthUser(def.email);
  await deleteOwnedRows(userId);
  return userId;
}

/** Delete the auth user entirely (disposable accounts). */
export async function deletePersonaUser(id: PersonaId): Promise<void> {
  const def = personaDefinition(id);
  const admin = getAdminClient();
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw new Error(`listUsers: ${error.message}`);
  const existing = data.users.find((user) => user.email?.toLowerCase() === def.email.toLowerCase());
  if (existing) {
    check(await admin.auth.admin.deleteUser(existing.id), 'deleteUser');
  }
}

function daysAgoIso(days: number, hourUtc = 15): string {
  const base = new Date(FROZEN_NOW_ISO);
  base.setUTCDate(base.getUTCDate() - days);
  base.setUTCHours(hourUtc, 0, 0, 0);
  return base.toISOString();
}

function localDateKey(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ACCOUNT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(iso));
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

export interface SeedContext {
  locale?: string;
  theme?: string;
  now?: Date;
}

export interface SeededPersona {
  persona: PersonaId;
  userId: string;
  email: string;
  locale: string;
  theme: string;
}

interface BaseProfile {
  learningMotivation: string;
  interviewTimeframe: string;
  selfRatedCivics: string;
  spokenEnglishLevel: string;
  n400FilingWindow: string;
  ageResidencyException: string;
}

const STRUGGLING_PROFILE: BaseProfile = {
  learningMotivation: 'pass_interview',
  interviewTimeframe: 'one_to_three_months',
  selfRatedCivics: 'some',
  spokenEnglishLevel: 'slow_simple',
  n400FilingWindow: 'on_or_after_2025_10_20',
  ageResidencyException: 'none',
};

const ON_TRACK_PROFILE: BaseProfile = {
  learningMotivation: 'pass_interview',
  interviewTimeframe: 'within_1_month',
  selfRatedCivics: 'most',
  spokenEnglishLevel: 'conversational',
  n400FilingWindow: 'on_or_after_2025_10_20',
  ageResidencyException: 'none',
};

const DAY0_PROFILE: BaseProfile = {
  learningMotivation: 'pass_interview',
  interviewTimeframe: 'one_to_three_months',
  selfRatedCivics: 'some',
  spokenEnglishLevel: 'conversational',
  n400FilingWindow: 'on_or_after_2025_10_20',
  ageResidencyException: 'none',
};

function itemIds(count: number): string[] {
  // Bank item ids are zero-padded: q-001 .. q-128 (2020 bank).
  return Array.from({ length: count }, (_unused, index) => `q-${String(index + 1).padStart(3, '0')}`);
}

function settingsRow(
  userId: string,
  overrides: Row,
): Row {
  const base: Row = {
    user_id: userId,
    theme: 'light',
    language: 'en-US',
    font_size: 'medium',
    account_timezone: ACCOUNT_TIMEZONE,
    has_seen_welcome: true,
    onboarding_status: 'completed',
    onboarding_completed_at: daysAgoIso(14),
    preferred_mode: 'standard',
    question_bank_test_version: '2020',
    weekly_graded_answer_target: 20,
    learning_goal: null,
    learning_motivation: null,
    interview_timeframe: null,
    self_rated_civics: null,
    spoken_english_level: null,
    n400_filing_window: null,
    age_residency_exception: null,
    learning_profile_version: 1,
    learning_profile_updated_at: daysAgoIso(14),
    include_english_simulation: false,
  };
  return { ...base, ...overrides };
}

function profileRow(userId: string, fullName: string, language: string): Row {
  return { id: userId, full_name: fullName, language };
}

interface HistoryDay {
  daysAgo: number;
  correct: number;
  incorrect: number;
  mode?: 'practice' | 'study';
  outcome?: 'completed' | 'exited';
  gapSeconds?: number;
}

interface HistoryResult {
  sessions: Row[];
  activities: Row[];
  gradedAnswers: Row[];
  reports: Row[];
}

function buildHistory(userId: string, days: HistoryDay[]): HistoryResult {
  const sessions: Row[] = [];
  const activities: Row[] = [];
  const gradedAnswers: Row[] = [];
  const reports: Row[] = [];
  let itemCursor = 0;
  const ids = itemIds(128);

  for (const day of days) {
    const localDate = localDateKey(daysAgoIso(day.daysAgo));
    const sessionId = crypto.randomUUID();
    const activityId = crypto.randomUUID();
    const startedAt = daysAgoIso(day.daysAgo, 14);
    const endedAt = daysAgoIso(day.daysAgo, 15);
    const mode = day.mode ?? 'practice';
    const total = day.correct + day.incorrect;

    sessions.push({
      id: sessionId,
      user_id: userId,
      status: 'completed',
      started_at: startedAt,
      ended_at: endedAt,
      local_date: localDate,
      local_timezone: ACCOUNT_TIMEZONE,
      current_mode: mode,
      test_version: '2020',
    });

    activities.push({
      id: activityId,
      user_id: userId,
      session_id: sessionId,
      mode,
      test_version: '2020',
      focus_category_ids: [],
      exam_id: null,
      started_at: startedAt,
      last_activity_at: endedAt,
      ended_at: endedAt,
      outcome: day.outcome ?? 'completed',
      summary_shown_at: endedAt,
      set_size: total,
      set_reason: 'weekly_share',
    });

    for (let index = 0; index < total; index += 1) {
      const itemId = ids[itemCursor % ids.length];
      itemCursor += 1;
      const verdict = index < day.correct ? 'correct' : 'incorrect';
      gradedAnswers.push({
        id: crypto.randomUUID(),
        user_id: userId,
        session_id: sessionId,
        activity_id: activityId,
        item_id: itemId,
        verdict,
        created_at: new Date(Date.parse(startedAt) + (index + 1) * (day.gapSeconds ?? 45) * 1000).toISOString(),
        simulation_mode: mode,
        test_version: '2020',
        confidence: null,
        used_hint: false,
        attempt_number: 1,
        input_method: 'text',
        reasked: false,
      });
    }
  }

  return { sessions, activities, gradedAnswers, reports };
}

function buildReportFacts(history: HistoryDay[], language: string): Row {
  const accountDate = localDateKey(FROZEN_NOW_ISO);
  const todayDay = history.find((day) => day.daysAgo === 0);
  const correct = todayDay?.correct ?? 0;
  const incorrect = todayDay?.incorrect ?? 0;
  const answered = correct + incorrect;
  const last14Days: Row[] = [];
  for (let daysAgo = 13; daysAgo >= 0; daysAgo -= 1) {
    const day = history.find((entry) => entry.daysAgo === daysAgo);
    last14Days.push({
      date: localDateKey(daysAgoIso(daysAgo)),
      correct: day?.correct ?? 0,
      partial: 0,
      incorrect: day?.incorrect ?? 0,
    });
  }
  const safeLanguage = ['en-US', 'es-ES', 'fr-FR', 'ar-SA'].includes(language) ? language : 'en-US';
  return {
    v: 1,
    generatedAt: FROZEN_NOW_ISO,
    accountDate,
    timezone: ACCOUNT_TIMEZONE,
    language: safeLanguage,
    testVersion: '2020',
    engineMode: 'on',
    today: {
      answered,
      correct,
      partial: 0,
      incorrect,
      byMode: answered > 0 ? [{ mode: 'practice', answered, correct }] : [],
      firstTry: answered > 0 ? { eligible: answered, clean: correct } : null,
    },
    last14Days,
    weeklyGoal: {
      weeks: [{ weekStart: accountDate, answered }],
      target: null,
      targetSource: null,
      daysLeftInWeek: 4,
    },
    bankJourney: [],
    focusAreas: [],
    reviews: null,
    simulations: null,
    firstTry30d: null,
    english: null,
  };
}

function reportRow(userId: string, date: string, markdown: string, facts: Row): Row {
  return {
    user_id: userId,
    date,
    report_markdown: markdown,
    report_facts: facts,
  };
}

async function insertRows(table: string, rows: Row[], label: string): Promise<void> {
  if (rows.length === 0) return;
  const db = getAdminClient();
  check(await db.from(table).insert(rows as never), label);
}

async function insertSettings(row: Row): Promise<void> {
  const db = getAdminClient();
  check(await db.from('user_settings').upsert(row as never, { onConflict: 'user_id' }), 'user_settings');
}

async function insertProfile(userId: string, fullName: string, language: string): Promise<void> {
  const db = getAdminClient();
  check(await db.from('profiles').upsert(profileRow(userId, fullName, language) as never, { onConflict: 'id' }), 'profiles');
}

async function seedCoreRows(ctx: SeedContext): Promise<{ locale: string; theme: string }> {
  const locale = ctx.locale ?? 'en-US';
  const theme = ctx.theme ?? 'light';
  return { locale, theme };
}

async function seedCompletedLearner(
  userId: string,
  profile: BaseProfile,
  ctx: SeedContext,
  history: HistoryDay[] = [],
  reportCount = 0,
): Promise<{ locale: string; theme: string }> {
  const { locale, theme } = await seedCoreRows(ctx);
  await insertProfile(userId, 'UI Persona', locale);
  await insertSettings(settingsRow(userId, {
    language: locale,
    theme,
    learning_motivation: profile.learningMotivation,
    interview_timeframe: profile.interviewTimeframe,
    self_rated_civics: profile.selfRatedCivics,
    spoken_english_level: profile.spokenEnglishLevel,
    n400_filing_window: profile.n400FilingWindow,
    age_residency_exception: profile.ageResidencyException,
  }));

  const built = buildHistory(userId, history);
  await insertRows('sessions', built.sessions, 'sessions');
  await insertRows('learning_activities', built.activities, 'learning_activities');
  await insertRows('graded_answers', built.gradedAnswers, 'graded_answers');

  // Oldest first so tests can rely on the report order.
  const sortedDays = [...history].sort((a, b) => b.daysAgo - a.daysAgo).slice(-reportCount);
  const reports = sortedDays.map((day) =>
    reportRow(
      userId,
      localDateKey(daysAgoIso(day.daysAgo)),
      `Daily progress for ${localDateKey(daysAgoIso(day.daysAgo))}.`,
      buildReportFacts(history, locale),
    ),
  );
  await insertRows('daily_progress_reports', reports, 'daily_progress_reports');
  return { locale, theme };
}

async function seedInterview(userId: string, kind: 'paused' | 'done', ctx: SeedContext = {}): Promise<{ locale: string; theme: string }> {
  const locale = ctx.locale ?? 'en-US';
  const theme = ctx.theme ?? 'light';
  await insertProfile(userId, 'UI Persona', locale);
  await insertSettings(settingsRow(userId, {
    learning_motivation: ON_TRACK_PROFILE.learningMotivation,
    interview_timeframe: ON_TRACK_PROFILE.interviewTimeframe,
    self_rated_civics: ON_TRACK_PROFILE.selfRatedCivics,
    spoken_english_level: ON_TRACK_PROFILE.spokenEnglishLevel,
    n400_filing_window: ON_TRACK_PROFILE.n400FilingWindow,
    age_residency_exception: ON_TRACK_PROFILE.ageResidencyException,
    include_english_simulation: kind === 'done',
    language: locale,
    theme,
  }));

  const examId = crypto.randomUUID();
  const questions = itemIds(10);
  const createdAt = kind === 'paused' ? daysAgoIso(0, 13) : daysAgoIso(1, 14);
  // The completed exam lives in a same-day session so the learner's chat shows the
  // persisted Interview Report marker they can open.
  const completedSessionId = kind === 'done' ? crypto.randomUUID() : null;
  if (completedSessionId) {
    await insertRows('sessions', [{
      id: completedSessionId,
      user_id: userId,
      status: 'active',
      started_at: daysAgoIso(0, 13),
      local_date: localDateKey(daysAgoIso(0, 13)),
      local_timezone: ACCOUNT_TIMEZONE,
      current_mode: 'standard',
      test_version: '2020',
    }], 'sessions');
  }
  const exam: Row = {
    id: examId,
    user_id: userId,
    session_id: completedSessionId,
    test_version: '2020',
    include_english_simulation: kind === 'done',
    status: kind === 'paused' ? 'in_progress' : 'completed',
    question_ids: questions,
    current_index: kind === 'paused' ? 7 : 10,
    correct_count: kind === 'paused' ? 4 : 7,
    incorrect_count: kind === 'paused' ? 3 : 3,
    report_markdown: null,
    created_at: createdAt,
    updated_at: createdAt,
    completed_at: kind === 'done' ? daysAgoIso(1, 15) : null,
    english_stage: kind === 'done' ? 'complete' : 'none',
    reading_prompt_ids: [],
    writing_prompt_ids: [],
    reading_passed: kind === 'done' ? true : null,
    writing_passed: kind === 'done' ? true : null,
    reading_outcome: kind === 'done' ? 'passed' : null,
    writing_outcome: kind === 'done' ? 'passed' : null,
    interview_language: 'en-US',
    duration_seconds: kind === 'done' ? 600 : null,
  };
  await insertRows('mock_exams', [exam], 'mock_exams');

  const answered = kind === 'paused' ? 7 : 10;
  const examAnswers: Row[] = [];
  for (let index = 0; index < answered; index += 1) {
    const correct = index % 10 < (kind === 'paused' ? 4 : 7);
    examAnswers.push({
      id: crypto.randomUUID(),
      exam_id: examId,
      user_id: userId,
      item_id: questions[index],
      verdict: correct ? 'correct' : 'incorrect',
      created_at: new Date(Date.parse(createdAt) + (index + 1) * 60_000).toISOString(),
      updated_at: new Date(Date.parse(createdAt) + (index + 1) * 60_000).toISOString(),
    });
  }
  await insertRows('mock_exam_answers', examAnswers, 'mock_exam_answers');

  if (kind === 'done') {
    const englishAnswers: Row[] = [
      {
        id: crypto.randomUUID(),
        exam_id: examId,
        user_id: userId,
        request_id: `seed-read-1-${examId}`,
        section: 'reading',
        prompt_id: 'reading-1',
        prompt_index: 0,
        response_text: 'The President lives in the White House.',
        verdict: 'correct',
        feedback: 'Clear reading.',
        created_at: createdAt,
        updated_at: createdAt,
      },
      {
        id: crypto.randomUUID(),
        exam_id: examId,
        user_id: userId,
        request_id: `seed-write-1-${examId}`,
        section: 'writing',
        prompt_id: 'writing-1',
        prompt_index: 0,
        response_text: 'The President lives in the White House.',
        verdict: 'correct',
        feedback: 'Clear writing.',
        created_at: createdAt,
        updated_at: createdAt,
      },
    ];
    await insertRows('mock_exam_english_answers', englishAnswers, 'mock_exam_english_answers');
    await insertRows('messages', [{
      id: crypto.randomUUID(),
      session_id: completedSessionId,
      user_id: userId,
      role: 'assistant',
      content: `[[MOCK_EXAM_REVIEW:${examId}]]`,
      created_at: daysAgoIso(1, 15),
      speaker: 'report',
    }], 'messages');
  }
  return { locale, theme };
}

/** Reset the persona's rows and insert its full seed. Returns the user id. */
export async function seedPersona(id: PersonaId, ctx: SeedContext = {}): Promise<SeededPersona> {
  const def = personaDefinition(id);
  if (id === 'P00-anon') {
    // Signed-out visitor: keep the auth user in place but never sign in.
    const userId = await ensureAuthUser(def.email);
    await deleteOwnedRows(userId);
    return { persona: id, userId, email: def.email, locale: ctx.locale ?? 'en-US', theme: ctx.theme ?? 'light' };
  }
  const userId = await ensureAuthUser(def.email);
  await deleteOwnedRows(userId);

  let look: { locale: string; theme: string };

  switch (id) {
    case 'P01-new': {
      look = await seedCoreRows(ctx);
      await insertProfile(userId, 'UI New Learner', look.locale);
      await insertSettings(settingsRow(userId, {
        language: look.locale,
        theme: look.theme,
        onboarding_status: 'not_started',
        onboarding_completed_at: null,
        has_seen_welcome: false,
        preferred_mode: null,
        weekly_graded_answer_target: null,
        learning_profile_version: null,
        learning_profile_updated_at: null,
      }));
      break;
    }
    case 'P02-day0':
      look = await seedCompletedLearner(userId, DAY0_PROFILE, ctx);
      await getAdminClient().from('user_settings').update({ preferred_mode: 'practice' } as never).eq('user_id', userId);
      break;
    case 'P03-struggling':
    case 'P11-arabic':
    case 'P12-es': {
      const history: HistoryDay[] = [5, 4, 3, 2, 1].map((daysAgo) => ({
        daysAgo,
        correct: 1,
        incorrect: 3,
      }));
      const defaultLocale = id === 'P11-arabic' ? 'ar-SA' : id === 'P12-es' ? 'es-ES' : 'en-US';
      look = await seedCompletedLearner(userId, STRUGGLING_PROFILE, {
        ...ctx,
        locale: ctx.locale ?? defaultLocale,
      }, history, 1);
      break;
    }
    case 'P04-final-week':
    case 'P06-special-65-20': {
      const history: HistoryDay[] = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((daysAgo) => ({
        daysAgo,
        correct: 4,
        incorrect: 1,
      }));
      look = await seedCompletedLearner(userId, ON_TRACK_PROFILE, ctx, history, 5);
      if (id === 'P06-special-65-20') {
        await insertSettings(settingsRow(userId, {
          language: look.locale,
          theme: look.theme,
          learning_motivation: ON_TRACK_PROFILE.learningMotivation,
          interview_timeframe: ON_TRACK_PROFILE.interviewTimeframe,
          self_rated_civics: ON_TRACK_PROFILE.selfRatedCivics,
          spoken_english_level: ON_TRACK_PROFILE.spokenEnglishLevel,
          n400_filing_window: ON_TRACK_PROFILE.n400FilingWindow,
          age_residency_exception: 'special_65_20',
        }));
      }
      break;
    }
    case 'P05-returning': {
      const history: HistoryDay[] = [{ daysAgo: 6, correct: 2, incorrect: 2 }];
      look = await seedCompletedLearner(userId, STRUGGLING_PROFILE, ctx, history, 1);
      break;
    }
    case 'P07-interview-paused':
      look = await seedInterview(userId, 'paused', ctx);
      break;
    case 'P08-interview-done':
      look = await seedInterview(userId, 'done', ctx);
      break;
    case 'P09-budget-met':
    case 'P10-very-active': {
      // P09: today's answers exceed the engine daily budget. P10: 30-day history plus
      // a heavy today load that is far past the soft-guidance threshold, used for
      // the calendar, soft guidance and mobile overflow checks.
      const historyDays: HistoryDay[] = [];
      const pastDays = id === 'P10-very-active' ? 29 : 2;
      for (let day = pastDays; day >= 1; day -= 1) {
        historyDays.push({ daysAgo: day, correct: 2, incorrect: 2 });
      }
      historyDays.push(id === 'P10-very-active'
        ? { daysAgo: 0, correct: 12, incorrect: 12, gapSeconds: 180 }
        : { daysAgo: 0, correct: 12, incorrect: 12 });
      look = await seedCompletedLearner(userId, ON_TRACK_PROFILE, { ...ctx, locale: ctx.locale ?? 'en-US' }, historyDays, 1);
      break;
    }
    default:
      throw new Error(`No seed blueprint for persona: ${id}`);
  }

  // The auth trigger owns profile creation; make sure a row exists with our copy.
  await insertProfile(userId, `UI ${id}`, look.locale);

  return { persona: id, userId, email: def.email, locale: look.locale, theme: look.theme };
}

/** resetPersona is the plan's name for clear + seed. */
export async function resetPersona(id: PersonaId, ctx: SeedContext = {}): Promise<SeededPersona> {
  return seedPersona(id, ctx);
}

export interface SeededCounts {
  gradedAnswers: number;
  activities: number;
  reports: number;
  exams: number;
}

export async function personaCounts(userId: string): Promise<SeededCounts> {
  const db = getAdminClient();
  const count = async (table: string): Promise<number> => {
    const { count: value, error } = await db
      .from(table)
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);
    if (error) throw new Error(`count ${table}: ${error.message}`);
    return value ?? 0;
  };
  return {
    gradedAnswers: await count('graded_answers'),
    activities: await count('learning_activities'),
    reports: await count('daily_progress_reports'),
    exams: await count('mock_exams'),
  };
}
