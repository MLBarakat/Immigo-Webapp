-- M-1 (A-10 / D-2): cumulative active interview seconds.
--
-- A-10 adds one accepted turn's gap to this value, capped at 300 s per turn.
-- Null means "not measured" so older exams keep showing no duration line.
--
-- Rollback: alter table public.mock_exams drop column duration_seconds;
-- The value is derived telemetry; dropping it loses only the displayed
-- duration, never an answer or an exam result.

alter table public.mock_exams
  add column duration_seconds integer null
  constraint mock_exams_duration_seconds_check check (duration_seconds >= 0);
