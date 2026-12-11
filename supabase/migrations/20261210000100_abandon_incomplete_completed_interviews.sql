-- PR-1 (P1-16, I-1 / §4.6): one-time repair for interviews that were marked
-- completed without a stored report (or before English practice finished).
-- Such rows can never be reviewed, resumed, or counted by the returning intro.
--
-- Rollback: irreversible. The previous status was not retained, so the exact
-- rows cannot be restored. A rollback would have to rerun the completion path
-- for each interview, which is not safe without its original report.
--
-- Run against a copy first; the converted row count is raised as a notice.

do $$
declare
  abandoned integer;
begin
  update public.mock_exams
  set status = 'abandoned',
      completed_at = null
  where status = 'completed'
    and (
      report_markdown is null
      or (include_english_simulation and english_stage is distinct from 'complete')
    );

  get diagnostics abandoned = row_count;
  raise notice 'Abandoned % incomplete completed interview(s)', abandoned;
end
$$;
