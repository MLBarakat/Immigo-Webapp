-- PR-3 (R-1, R-2, R-4 / F-04 F-06 F-08 F-17 F-19): English section outcomes,
-- answer<->message links, and interview language.
--
-- Expand-only: only adds new columns, check constraints, one index, and a
-- data backfill. No existing column or policy is altered or removed.
-- mock_exams / mock_exam_answers / graded_answers already have owner-scoped
-- RLS from the baseline schema; this migration intentionally adds no policies.
--
-- Rollback: drop index idx_mock_exams_interview_language, then drop
-- mock_exams.interview_language, mock_exams.writing_outcome,
-- mock_exams.reading_outcome, mock_exam_answers.answer_client_message_ids,
-- graded_answers.answer_client_message_ids. Backfilled outcome values are
-- lost with the columns; legacy reading_passed/writing_passed are untouched.

-- §4.2 English section outcomes (null while the section isn't reached).
alter table public.mock_exams
  add column reading_outcome text
    constraint mock_exams_reading_outcome_check
    check (reading_outcome is null or reading_outcome in ('passed', 'not_passed', 'skipped', 'not_required')),
  add column writing_outcome text
    constraint mock_exams_writing_outcome_check
    check (writing_outcome is null or writing_outcome in ('passed', 'not_passed', 'skipped', 'not_required'));

-- §4.2 backfill: English off -> not_required; legacy verdict -> passed/not_passed.
-- Past skips cannot be told apart from failures and stay not_passed (documented).
update public.mock_exams
  set reading_outcome = 'not_required', writing_outcome = 'not_required'
  where include_english_simulation = false;

update public.mock_exams
  set reading_outcome = case when reading_passed then 'passed' else 'not_passed' end
  where include_english_simulation = true and reading_passed is not null;

update public.mock_exams
  set writing_outcome = case when writing_passed then 'passed' else 'not_passed' end
  where include_english_simulation = true and writing_passed is not null;

-- §4.3 Answer<->message links (client message ids, validated server-side).
alter table public.mock_exam_answers
  add column answer_client_message_ids text[] not null default '{}';

alter table public.graded_answers
  add column answer_client_message_ids text[] not null default '{}';

-- §4.4 Interview language (default English; non-English is exception-profile only,
-- enforced server-side in the transcript handler, not by DB constraint).
alter table public.mock_exams
  add column interview_language text not null default 'en-US'
    constraint mock_exams_interview_language_check
    check (interview_language in ('en-US', 'es-ES', 'fr-FR', 'ar-SA'));

create index idx_mock_exams_interview_language
  on public.mock_exams(user_id, interview_language);
