-- PR-1: persisted workspace layout on user_settings (§3.4).
-- Expand only: existing rows keep null layout and rev 0; no backfill is needed.
--
-- Schema:
--   workspace_layout jsonb — flat keys, version 1 (§3.4 shape):
--     { "v": 1,
--       "desktop": { "left.collapsed": false, ... },
--       "mobile":  { ... } }
--   workspace_layout_rev integer not null default 0 — compare-and-swap revision.
--
-- Check constraint: layout must be null or a JSON object ≤ 4096 bytes.
--
-- Rollback note: drop the constraint and columns below in reverse order.
-- That discards persisted layout preferences; restore a pre-migration backup
-- if they must be retained. RLS and the owner policies on public.user_settings
-- are unchanged and continue to protect every new column.
alter table public.user_settings
  add column if not exists workspace_layout jsonb,
  add column if not exists workspace_layout_rev integer not null default 0;

alter table public.user_settings
  drop constraint if exists user_settings_workspace_layout_check,
  add constraint user_settings_workspace_layout_check
    check (
      workspace_layout is null
      or (
        jsonb_typeof(workspace_layout) = 'object'
        and octet_length(workspace_layout::text) <= 4096
      )
    );
