-- M-5 (§5.7): a Practice or Study set cannot be marked completed early.
--
-- The frozen set size is the contract. A client may close an activity as
-- exited or interrupted at any time, but outcome = 'completed' is accepted
-- only when the activity has at least set_size distinct graded questions.
-- The server marks a fatigue end by setting set_reason = 'fatigue_end' with
-- the service role before the client closes the set; that reason is the one
-- permitted early completion. Standard interviews have no frozen set size and
-- are unaffected.
--
-- This migration replaces the M-2 guard function in place; the trigger from
-- M-2 keeps firing it, and all earlier checks are preserved verbatim.
--
-- Rollback: re-apply the M-2 function body from
-- 20261213000100_learning_activity_write_guard.sql (create or replace
-- function public.guard_learning_activity_write() ...). Dropping the trigger
-- also works but re-opens the whole write surface. No data is changed by
-- this migration, so rollback loses no rows.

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

    -- §5.7: completion is earned by the frozen set size. A fatigue end is the
    -- only early completion and is marked by the service role beforehand.
    if not v_is_service
      and (v_new->>'outcome') = 'completed'
      and (v_old->>'outcome') is distinct from 'completed'
      and (v_new->'set_size') is not null
      and (v_new->>'set_reason') is distinct from 'fatigue_end'
      and (
        select count(distinct g.item_id)
        from public.graded_answers g
        where g.activity_id = new.id
      ) < (v_new->>'set_size')::int then
      raise exception 'a learning activity set cannot complete before its frozen size'
        using errcode = '23514';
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

revoke all on function public.guard_learning_activity_write()
  from public, anon;
