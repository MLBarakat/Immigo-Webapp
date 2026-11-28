-- F-17 PLAN-REC-01 PR-03 M1: learner-profile answers on the existing settings row.
-- Expand only. Existing rows keep nulls; no backfill is needed.
--
-- Rollback note: drop the constraints and columns below in reverse order. That
-- discards learner-profile answers, so restore a pre-migration backup if the
-- answers must be retained. RLS and the owner policies on public.user_settings
-- are unchanged and continue to protect every new column.
alter table public.user_settings
  add column if not exists learning_motivation text,
  add column if not exists interview_timeframe text,
  add column if not exists self_rated_civics text,
  add column if not exists spoken_english_level text,
  add column if not exists n400_filing_window text,
  add column if not exists age_residency_exception text,
  add column if not exists learning_profile_updated_at timestamptz,
  add column if not exists learning_profile_version smallint;

alter table public.user_settings
  drop constraint if exists user_settings_learning_motivation_check,
  add constraint user_settings_learning_motivation_check
    check (
      learning_motivation is null
      or learning_motivation in ('pass_interview', 'learn_civics', 'practice_english', 'build_confidence')
    );

alter table public.user_settings
  drop constraint if exists user_settings_interview_timeframe_check,
  add constraint user_settings_interview_timeframe_check
    check (
      interview_timeframe is null
      or interview_timeframe in ('within_1_month', 'one_to_three_months', 'over_3_months', 'awaiting_notice')
    );

alter table public.user_settings
  drop constraint if exists user_settings_self_rated_civics_check,
  add constraint user_settings_self_rated_civics_check
    check (
      self_rated_civics is null
      or self_rated_civics in ('almost_none', 'some', 'most', 'nearly_all')
    );

alter table public.user_settings
  drop constraint if exists user_settings_spoken_english_level_check,
  add constraint user_settings_spoken_english_level_check
    check (
      spoken_english_level is null
      or spoken_english_level in ('just_starting', 'slow_simple', 'conversational', 'fluent')
    );

alter table public.user_settings
  drop constraint if exists user_settings_n400_filing_window_check,
  add constraint user_settings_n400_filing_window_check
    check (
      n400_filing_window is null
      or n400_filing_window in ('before_2025_10_20', 'on_or_after_2025_10_20', 'not_filed', 'unsure')
    );

alter table public.user_settings
  drop constraint if exists user_settings_age_residency_exception_check,
  add constraint user_settings_age_residency_exception_check
    check (
      age_residency_exception is null
      or age_residency_exception in ('none', 'exception_50_20', 'exception_55_15', 'special_65_20')
    );

alter table public.user_settings
  drop constraint if exists user_settings_learning_profile_version_check,
  add constraint user_settings_learning_profile_version_check
    check (learning_profile_version is null or learning_profile_version >= 1);
