-- PR-2 (F-08): store the server-built report facts beside the markdown so the
-- report viewer can chart one immutable snapshot of the same row.
--
-- Expand-only. Rollback:
--   alter table public.daily_progress_reports
--     drop constraint if exists daily_progress_reports_report_facts_check,
--     drop column if exists report_facts;
--
-- Existing rows keep report_facts = null and render markdown only. No backfill.

alter table public.daily_progress_reports
  add column if not exists report_facts jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'daily_progress_reports_report_facts_check'
      and conrelid = 'public.daily_progress_reports'::regclass
  ) then
    alter table public.daily_progress_reports
      add constraint daily_progress_reports_report_facts_check
      check (
        report_facts is null
        or (
          jsonb_typeof(report_facts) = 'object'
          and octet_length(report_facts::text) <= 24576
        )
      );
  end if;
end
$$;
