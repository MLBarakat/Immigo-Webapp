-- M-3 (A-8 / D-4): one in-progress interview per user, and an atomic start.
--
-- The repair keeps the newest in-progress exam per user and abandons the rest
-- so the unique index can be created. That repair is one-way: the previous
-- status is not retained, and an abandoned duplicate cannot be distinguished
-- from an interview the learner really left. Run against a copy first; the
-- converted row count is raised as a notice.
--
-- Rollback: drop function public.start_mock_exam(uuid, uuid, text, boolean,
-- text[], text[], text); drop index public.mock_exams_one_in_progress_per_user;
-- The data repair cannot be rolled back.

do $$
declare
  abandoned integer;
begin
  with ranked as (
    select id,
           row_number() over (
             partition by user_id
             order by created_at desc, id desc
           ) as position
    from public.mock_exams
    where status = 'in_progress'
  )
  update public.mock_exams as exam
  set status = 'abandoned',
      completed_at = null,
      updated_at = now()
  from ranked
  where exam.id = ranked.id
    and ranked.position > 1;

  get diagnostics abandoned = row_count;
  raise notice 'Abandoned % duplicate in-progress mock exam(s)', abandoned;
end
$$;

create unique index mock_exams_one_in_progress_per_user
  on public.mock_exams(user_id)
  where status = 'in_progress';

create or replace function public.start_mock_exam(
  p_exam_id uuid,
  p_session_id uuid,
  p_test_version text,
  p_include_english_simulation boolean,
  p_reading_prompt_ids text[],
  p_writing_prompt_ids text[],
  p_first_question_id text
)
returns public.mock_exams
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_exam public.mock_exams;
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;

  if p_test_version not in ('2008', '2020') then
    raise exception 'invalid test version' using errcode = '22023';
  end if;

  if p_first_question_id is null or length(p_first_question_id) = 0 then
    raise exception 'a first question is required' using errcode = '22023';
  end if;

  if p_session_id is not null and not exists (
    select 1 from public.sessions s
    where s.id = p_session_id and s.user_id = v_user_id
  ) then
    raise exception 'session is not owned by this user' using errcode = '42501';
  end if;

  -- Abandon first: the partial unique index allows only one in-progress row.
  -- Both statements share this function's transaction, so a failed insert
  -- restores the previous interview as still in progress.
  update public.mock_exams
  set status = 'abandoned',
      completed_at = null,
      updated_at = now()
  where user_id = v_user_id
    and status = 'in_progress';

  insert into public.mock_exams (
    id,
    user_id,
    session_id,
    test_version,
    include_english_simulation,
    english_stage,
    reading_prompt_ids,
    writing_prompt_ids,
    status,
    question_ids,
    current_index,
    correct_count,
    incorrect_count,
    updated_at
  ) values (
    p_exam_id,
    v_user_id,
    p_session_id,
    p_test_version,
    coalesce(p_include_english_simulation, false),
    'none',
    coalesce(p_reading_prompt_ids, '{}'::text[]),
    coalesce(p_writing_prompt_ids, '{}'::text[]),
    'in_progress',
    array[p_first_question_id],
    0,
    0,
    0,
    now()
  )
  returning * into v_exam;

  return v_exam;
end;
$$;

revoke all on function public.start_mock_exam(uuid, uuid, text, boolean, text[], text[], text)
  from public, anon;
grant execute on function public.start_mock_exam(uuid, uuid, text, boolean, text[], text[], text)
  to authenticated, service_role;
