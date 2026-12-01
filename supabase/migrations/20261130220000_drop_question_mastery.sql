-- F-17 PLAN-REC-01 M5 (contract): drop the legacy per-question mastery view.
-- The recommendation engine's item model is now the only definition of "mastered";
-- no application code reads this view any more.
--
-- Rollback note: recreate the view from the baseline definition in
-- 20261101133556_remote_schema.sql (security_invoker = true; grouped by
-- user_id, test_version, item_id over public.graded_answers; mastered when
-- count(*) >= 3 and accuracy > 0.85). No data is lost by this migration because
-- the view stores none; graded_answers is untouched.
drop view if exists public.question_mastery;
