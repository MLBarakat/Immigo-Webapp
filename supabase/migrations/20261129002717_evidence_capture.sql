-- F-17 PLAN-REC-01 PR-04 M2: evidence fields needed by the recommendation
-- engine. Expand only: existing graded answers keep null evidence and are
-- treated as legacy by the engine. Existing sessions get zeroed counters.
--
-- Rollback note: drop the constraints and columns below in reverse order.
-- That discards M2 attempt/input/re-ask evidence and session counters; restore
-- a pre-migration backup if they must be retained. RLS and the owner policies
-- on public.graded_answers and public.sessions are unchanged and continue to
-- protect every new column.
alter table public.graded_answers
  add column if not exists attempt_number smallint,
  add column if not exists input_method text,
  add column if not exists reasked boolean;

alter table public.graded_answers
  drop constraint if exists graded_answers_attempt_number_check,
  add constraint graded_answers_attempt_number_check
    check (attempt_number is null or attempt_number >= 1);

alter table public.graded_answers
  drop constraint if exists graded_answers_input_method_check,
  add constraint graded_answers_input_method_check
    check (input_method is null or input_method in ('voice', 'text'));

alter table public.sessions
  add column if not exists current_item_attempts smallint not null default 0,
  add column if not exists current_item_hint_used boolean not null default false;
