-- M-2 (A-1 / D-4): the database owns the learning-activity lifecycle.
--
-- Clients may create an activity and may close/touch/link it. Identity fields
-- are immutable, a closed row cannot be reopened, links must point at rows the
-- same user owns, and (from M-4) only the service role can freeze set sizing.
--
-- Rollback: drop trigger guard_learning_activity_write on
-- public.learning_activities; drop function public.guard_learning_activity_write();
-- revoke insert, update on public.learning_activities from authenticated;
-- grant insert, update on public.learning_activities to anon, authenticated;
-- (the pre-M-2 broad table grants). Rolling back re-opens the write surface and
-- is not recommended while clients run the restricted build.

revoke insert, update on table public.learning_activities from anon, authenticated;

grant insert (user_id, session_id, mode, test_version, focus_category_ids, exam_id)
  on table public.learning_activities to authenticated;
grant update (ended_at, last_activity_at, outcome, exam_id, session_id, summary_shown_at)
  on table public.learning_activities to authenticated;

create or replace function public.guard_learning_activity_write()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  v_new jsonb := to_jsonb(new);
  v_uid uuid := (select auth.uid());
  v_role text := coalesce((select auth.role()), current_user);
  v_is_service boolean := v_role in ('service_role', 'postgres', 'supabase_admin');
begin
  if tg_op = 'UPDATE' then
    if (v_new->>'user_id') is distinct from (v_old->>'user_id')
      or (v_new->>'mode') is distinct from (v_old->>'mode')
      or (v_new->>'test_version') is distinct from (v_old->>'test_version')
      or (v_new->>'started_at') is distinct from (v_old->>'started_at') then
      raise exception 'learning activity identity columns are immutable'
        using errcode = '42501';
    end if;

    if (v_old->>'ended_at') is not null and (v_new->>'ended_at') is null then
      raise exception 'a closed learning activity cannot be reopened'
        using errcode = '42501';
    end if;

    -- M-4 columns may not exist yet; to_jsonb keys make this guard become
    -- active as soon as the migration lands without referencing NEW.set_size.
    if not v_is_service and (
      (v_new ? 'set_size' and (v_new->'set_size') is distinct from (v_old->'set_size'))
      or (v_new ? 'set_reason' and (v_new->'set_reason') is distinct from (v_old->'set_reason'))
    ) then
      raise exception 'set sizing is written by the service role only'
        using errcode = '42501';
    end if;
  end if;

  if not v_is_service and v_uid is not null
    and (v_new->>'user_id')::uuid is distinct from v_uid then
    raise exception 'learning activity must belong to the authenticated user'
      using errcode = '42501';
  end if;

  if new.session_id is not null and not exists (
    select 1 from public.sessions s
    where s.id = new.session_id and s.user_id = new.user_id
  ) then
    raise exception 'learning activity session is not owned by this user'
      using errcode = '42501';
  end if;

  if new.exam_id is not null and not exists (
    select 1 from public.mock_exams e
    where e.id = new.exam_id and e.user_id = new.user_id
  ) then
    raise exception 'learning activity exam is not owned by this user'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_learning_activity_write on public.learning_activities;
create trigger guard_learning_activity_write
  before insert or update on public.learning_activities
  for each row execute function public.guard_learning_activity_write();

revoke all on function public.guard_learning_activity_write()
  from public, anon;
