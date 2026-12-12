-- M-4 (D-11 / §5.2): the server freezes the set size on the activity row.
--
-- set_size and set_reason are written only by the service role through the
-- M-2 guard trigger, on the first server call that references the activity,
-- and never change afterwards. A fatigue end changes only set_reason; the
-- size stays frozen so the ring still fills to 100%.
--
-- Rollback: alter table public.learning_activities
--   drop column set_reason, drop column set_size;
-- The frozen sizes are a computation cache; dropping them loses the history
-- of past set sizes but no answer or result.

alter table public.learning_activities
  add column set_size smallint null
    constraint learning_activities_set_size_check check (set_size between 1 and 40),
  add column set_reason text null;
