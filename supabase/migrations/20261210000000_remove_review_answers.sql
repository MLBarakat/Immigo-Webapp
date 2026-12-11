-- PR-1 (P1-15, H-3 / §4.5): retire the obsolete "review answers" decision.
--
-- Rollback: recreate mock_exams_review_decision_check and the save function with
-- 'review_answers' in the allowed list. Rows already converted to
-- 'finish_for_now' cannot be distinguished from genuine finish-for-now choices,
-- so they are not reverted.
--
-- The decision trigger makes saved decisions immutable. The data step below
-- temporarily disables only the update trigger so the one-time conversion can
-- run; it is re-enabled before the new constraint is installed.

alter table public.mock_exams
  disable trigger guard_mock_exam_review_decision_update;

do $$
declare
  converted integer;
begin
  update public.mock_exams
  set review_decision = 'finish_for_now'
  where review_decision = 'review_answers';

  get diagnostics converted = row_count;
  raise notice 'Converted % review_answers decision(s) to finish_for_now', converted;
end
$$;

alter table public.mock_exams
  enable trigger guard_mock_exam_review_decision_update;

alter table public.mock_exams
  drop constraint mock_exams_review_decision_check;

alter table public.mock_exams
  add constraint mock_exams_review_decision_check
  check (
    review_decision is null
    or review_decision = any (array[
      'practice'::text,
      'study'::text,
      'new_interview'::text,
      'finish_for_now'::text
    ])
  );

create or replace function public.record_mock_exam_review_decision(
  p_exam_id uuid,
  p_decision text,
  p_note text
)
returns table (
  saved boolean,
  review_decision text,
  review_decision_note text,
  review_decision_at timestamptz
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  exam_row public.mock_exams%rowtype;
begin
  p_note := nullif(pg_catalog.btrim(p_note), '');

  if auth.uid() is null then
    raise exception 'Authentication is required'
      using errcode = '42501';
  end if;

  if p_decision is null or p_decision not in (
    'practice',
    'study',
    'new_interview',
    'finish_for_now'
  ) then
    raise exception 'Invalid interview decision'
      using errcode = '22023';
  end if;

  if p_decision in ('practice', 'study') then
    if p_note is null or char_length(btrim(p_note)) not between 1 and 300 then
      raise exception 'A learning focus is required for this decision'
        using errcode = '22023';
    end if;
  elsif p_note is not null then
    raise exception 'A learning focus is only valid for a Practice or Study decision'
      using errcode = '22023';
  end if;

  perform pg_catalog.set_config('immigo.mock_exam_review_decision_write', 'on', true);
  update public.mock_exams as exam
  set review_decision = p_decision,
      review_decision_note = p_note,
      review_decision_at = pg_catalog.now()
  where exam.id = p_exam_id
    and exam.user_id = auth.uid()
    and exam.status = 'completed'
    and exam.review_decision is null
  returning exam.* into exam_row;

  if found then
    if p_decision in ('practice', 'study') then
      update public.user_settings
      set learning_goal = p_note
      where user_id = auth.uid();
      if not found then
        raise exception 'Account learning settings are unavailable'
          using errcode = 'P0002';
      end if;
    end if;

    return query select
      true,
      exam_row.review_decision,
      exam_row.review_decision_note,
      exam_row.review_decision_at;
    return;
  end if;

  select exam.*
  into exam_row
  from public.mock_exams as exam
  where exam.id = p_exam_id
    and exam.user_id = auth.uid()
    and exam.status = 'completed';

  if not found then
    raise exception 'Completed interview was not found'
      using errcode = 'P0002';
  end if;

  return query select
    false,
    exam_row.review_decision,
    exam_row.review_decision_note,
    exam_row.review_decision_at;
end;
$$;

revoke all on function public.record_mock_exam_review_decision(uuid, text, text) from public, anon;
grant execute on function public.record_mock_exam_review_decision(uuid, text, text) to authenticated;
