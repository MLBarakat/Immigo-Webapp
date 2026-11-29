-- F-17 PLAN-REC-01 PR-05 M3/M4: persisted recommendation history.
-- Expand only. These are new tables, so no existing row changes or backfill is
-- needed. D-09 keeps every snapshot, bounded by the application dedupe rule;
-- account deletion removes them through cascading auth.users foreign keys.
--
-- Rollback note: drop the policies, triggers, indexes and tables below in
-- reverse order. That discards learner history; restore a pre-migration backup
-- if the history must be retained. No existing table or policy is altered.
--
-- M3: one immutable, versioned plan per persisted snapshot.
create table public.learner_progress_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  engine_version text not null,
  "trigger" text not null,
  test_version text not null,
  pool_kind text not null,
  stage text not null,
  readiness numeric(5, 4),
  readiness_low numeric(5, 4),
  readiness_high numeric(5, 4),
  coverage numeric(5, 4) not null,
  mastered_items integer not null,
  pool_size integer not null,
  primary_action_type text not null,
  plan jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint learner_progress_snapshots_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  constraint learner_progress_snapshots_trigger_check
    check ("trigger" in (
      'onboarding', 'daily_first_open', 'session_end', 'mock_exam_complete',
      'profile_change', 'backfill_replay'
    )),
  constraint learner_progress_snapshots_test_version_check
    check (test_version in ('2008', '2020')),
  constraint learner_progress_snapshots_pool_kind_check
    check (pool_kind in ('full', 'special_65_20')),
  constraint learner_progress_snapshots_stage_check
    check (stage in ('profile_only', 'foundation', 'building', 'rehearsing', 'ready')),
  constraint learner_progress_snapshots_readiness_check
    check (readiness is null or (readiness >= 0 and readiness <= 1)),
  constraint learner_progress_snapshots_readiness_band_check
    check (
      (readiness is null and readiness_low is null and readiness_high is null)
      or (
        readiness is not null
        and readiness_low is not null
        and readiness_high is not null
        and readiness_low <= readiness
        and readiness <= readiness_high
      )
    ),
  constraint learner_progress_snapshots_coverage_check
    check (coverage >= 0 and coverage <= 1),
  constraint learner_progress_snapshots_counts_check
    check (mastered_items >= 0 and pool_size >= 1 and mastered_items <= pool_size),
  constraint learner_progress_snapshots_primary_action_type_check
    check (primary_action_type in (
      'start_mode', 'review_due', 'take_mock_interview', 'resume_mock_interview',
      'practice_english', 'set_location_state', 'confirm_test_version',
      'set_weekly_target', 'update_interview_timeframe', 'complete_learning_profile',
      'special_list_unavailable'
    )),
  constraint learner_progress_snapshots_plan_check
    check (jsonb_typeof(plan) = 'object')
);

create index idx_learner_progress_snapshots_user_created
  on public.learner_progress_snapshots (user_id, created_at desc);

create trigger set_learner_progress_snapshots_updated_at
  before update on public.learner_progress_snapshots
  for each row execute function public.set_updated_at();

alter table public.learner_progress_snapshots enable row level security;

revoke all on table public.learner_progress_snapshots from anon;
grant select, insert on table public.learner_progress_snapshots to authenticated;
grant all on table public.learner_progress_snapshots to service_role;

create policy "Users can read their own progress snapshots"
  on public.learner_progress_snapshots
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own progress snapshots"
  on public.learner_progress_snapshots
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- M4: action events attached to a snapshot. No update/delete policy: the log
-- is append-only for the owner. Removing a snapshot keeps its events but
-- clears their reference; deleting the account cascades them away.
create table public.recommendation_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  snapshot_id uuid,
  action_id text not null,
  action_type text not null,
  event text not null,
  surface text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint recommendation_events_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  constraint recommendation_events_snapshot_id_fkey
    foreign key (snapshot_id) references public.learner_progress_snapshots (id) on delete set null,
  constraint recommendation_events_action_id_check
    check (char_length(btrim(action_id)) > 0),
  constraint recommendation_events_action_type_check
    check (action_type in (
      'start_mode', 'review_due', 'take_mock_interview', 'resume_mock_interview',
      'practice_english', 'set_location_state', 'confirm_test_version',
      'set_weekly_target', 'update_interview_timeframe', 'complete_learning_profile',
      'special_list_unavailable'
    )),
  constraint recommendation_events_event_check
    check (event in ('shown', 'accepted', 'dismissed', 'overridden', 'completed')),
  constraint recommendation_events_surface_check
    check (surface in (
      'onboarding', 'next_step_card', 'right_panel', 'exam_review',
      'mode_gate', 'welcome_banner'
    ))
);

create unique index recommendation_events_user_snapshot_action_event_key
  on public.recommendation_events (user_id, snapshot_id, action_id, event);

create index idx_recommendation_events_user_created
  on public.recommendation_events (user_id, created_at desc);

create trigger set_recommendation_events_updated_at
  before update on public.recommendation_events
  for each row execute function public.set_updated_at();

alter table public.recommendation_events enable row level security;

revoke all on table public.recommendation_events from anon;
grant select, insert on table public.recommendation_events to authenticated;
grant all on table public.recommendation_events to service_role;

create policy "Users can read their own recommendation events"
  on public.recommendation_events
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own recommendation events"
  on public.recommendation_events
  for insert
  to authenticated
  with check (auth.uid() = user_id);
