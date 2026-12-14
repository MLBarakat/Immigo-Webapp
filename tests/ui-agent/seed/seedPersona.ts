// SKELETON. Seed with the Supabase service role against LOCAL Supabase (127.0.0.1:55321) only.
// Column names MUST be taken from docs/DATABASE.md; the lists below are the tables each persona touches.
// Refuse to run if SUPABASE_URL host is not 127.0.0.1/localhost.
import { createClient } from '@supabase/supabase-js';

export type PersonaId = string;
const url = process.env.UI_SEED_SUPABASE_URL ?? 'http://127.0.0.1:55321';
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) throw new Error(`Refusing non-local seed target: ${url}`);

export async function resetPersona(id: PersonaId, ctx: { locale: string; theme: string; now: Date }) {
  // 1. ensure auth user ui-<id>@immigo.test exists (Admin API; same method as scripts/seed-e2e-user.mjs)
  // 2. delete rows for that user in: messages, graded_answers, mock_exam_answers, mock_exam_english_answers,
  //    mock_exams, learning_activities, sessions, daily_progress_reports, learner_progress_snapshots,
  //    recommendation_events, user_settings (delete children before parents; check FKs in docs/DATABASE.md)
  // 3. insert user_settings (onboarding_status, language, theme, weekly_graded_answer_target, ...)
  // 4. insert persona history relative to ctx.now using a seeded RNG (see eval/recommendation/runner.ts createSeededRandom)
  // TODO(agent): implement per personas.json; verify every column against docs/DATABASE.md before writing.
  void createClient; void id; void ctx;
}
