-- PR-2 (S-1, §4.1 / F-7): the learning-activity lifecycle.
--
-- An activity is one continuous learning window in a single mode. Exactly one
-- row per user may be open (ended_at is null); the partial unique index is the
-- database boundary for that rule, not a client convention.
--
-- Rollback: drop public.learning_activities (cascades its policies, indexes and
-- trigger) after dropping public.graded_answers.activity_id. Any activity ids
-- already stored on graded answers are lost; graded answers themselves remain.
-- Expand-only: no existing column or policy is altered.
--
-- created_at/updated_at are the repository-wide row timestamps required by the
-- schema guard (tests/integration/migrations.test.ts); started_at and
-- last_activity_at remain the lifecycle timestamps named in the plan.

create table public.learning_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  mode text not null check (mode in ('standard', 'practice', 'study')),
  test_version text not null check (test_version in ('2008', '2020')),
  focus_category_ids text[] not null default '{}',
  exam_id uuid references public.mock_exams(id) on delete set null,
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  ended_at timestamptz,
  outcome text check (outcome in ('completed', 'exited', 'interrupted')),
  summary_shown_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learning_activities_outcome_consistency_check
    check ((ended_at is null and outcome is null) or (ended_at is not null and outcome is not null))
);

create unique index learning_activities_one_open_per_user
  on public.learning_activities(user_id)
  where ended_at is null;

create index learning_activities_user_started_idx
  on public.learning_activities(user_id, started_at desc);

alter table public.graded_answers
  add column activity_id uuid references public.learning_activities(id) on delete set null;

alter table public.learning_activities enable row level security;

create policy "Users can read their own learning activities"
  on public.learning_activities
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own learning activities"
  on public.learning_activities
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own learning activities"
  on public.learning_activities
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- No DELETE policy: activities are an audit trail and are closed, never erased.

create trigger set_learning_activities_updated_at
  before update on public.learning_activities
  for each row execute function public.set_updated_at();
