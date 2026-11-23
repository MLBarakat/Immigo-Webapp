-- F-04: first-run welcome onboarding preferences live on user_settings.
-- One settings row per learner; no second settings table.
alter table public.user_settings
  add column if not exists onboarding_status text not null default 'not_started',
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists onboarding_skipped_at timestamptz,
  add column if not exists preferred_mode text;

alter table public.user_settings
  drop constraint if exists user_settings_onboarding_status_check,
  add constraint user_settings_onboarding_status_check
    check (onboarding_status in ('not_started', 'in_progress', 'skipped', 'completed'));

alter table public.user_settings
  drop constraint if exists user_settings_preferred_mode_check,
  add constraint user_settings_preferred_mode_check
    check (preferred_mode is null or preferred_mode in ('standard', 'practice', 'study'));

-- Existing learners have already seen (or dismissed) the old welcome card.
-- Map them to terminal states so they are never re-prompted; only brand-new
-- rows keep the 'not_started' default.
update public.user_settings
   set onboarding_status = case when has_seen_welcome then 'completed' else 'skipped' end
 where onboarding_status = 'not_started';

-- New daily sessions inherit the learner's preferred mode. Existing sessions
-- are never overwritten: only the INSERT path below reads preferred_mode.
CREATE OR REPLACE FUNCTION public.get_or_create_daily_learning_session (
  p_user_id  uuid,
  p_timezone text
)
  RETURNS SETOF public.sessions
  LANGUAGE plpgsql
  SET search_path TO 'public', 'pg_temp'
  AS $function$
DECLARE
  v_session_date DATE;
  v_session public.sessions%ROWTYPE;
  v_preferred_mode text := 'standard';
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Not authorized to access this learner session.' USING ERRCODE = '42501';
  END IF;

  IF p_timezone IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = p_timezone
  ) THEN
    RAISE EXCEPTION 'A valid IANA time zone is required.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::TEXT, 0));
  v_session_date := (now() AT TIME ZONE p_timezone)::DATE;

  SELECT * INTO v_session
  FROM public.sessions
  WHERE user_id = p_user_id AND local_date = v_session_date
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.sessions
      SET status = 'active', ended_at = NULL,
          local_timezone = COALESCE(local_timezone, p_timezone)
      WHERE id = v_session.id
      RETURNING * INTO v_session;
    RETURN NEXT v_session;
    RETURN;
  END IF;

  -- Preserve an in-progress day's original time-zone boundary if the learner
  -- changed their account preference during that day.
  SELECT * INTO v_session
  FROM public.sessions
  WHERE user_id = p_user_id
    AND local_date IS NOT NULL
    AND local_timezone IN (SELECT name FROM pg_catalog.pg_timezone_names)
    AND (now() AT TIME ZONE local_timezone)::DATE = local_date
  ORDER BY started_at DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.sessions
      SET status = 'active', ended_at = NULL
      WHERE id = v_session.id
      RETURNING * INTO v_session;
    RETURN NEXT v_session;
    RETURN;
  END IF;

  -- Adopt a same-day session created before daily session dates were stored.
  SELECT * INTO v_session
  FROM public.sessions
  WHERE user_id = p_user_id
    AND local_date IS NULL
    AND (started_at AT TIME ZONE p_timezone)::DATE = v_session_date
  ORDER BY started_at DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.sessions
      SET local_date = v_session_date, local_timezone = p_timezone,
          status = 'active', ended_at = NULL
      WHERE id = v_session.id
      RETURNING * INTO v_session;
    RETURN NEXT v_session;
    RETURN;
  END IF;

  -- Seed only new sessions from the onboarding choice (standard fallback).
  SELECT COALESCE(us.preferred_mode, 'standard')
    INTO v_preferred_mode
    FROM public.user_settings us
   WHERE us.user_id = p_user_id;
  v_preferred_mode := COALESCE(v_preferred_mode, 'standard');

  INSERT INTO public.sessions (user_id, status, local_date, local_timezone, current_mode)
  VALUES (p_user_id, 'active', v_session_date, p_timezone, v_preferred_mode)
  RETURNING * INTO v_session;

  RETURN NEXT v_session;
END;
$function$;
