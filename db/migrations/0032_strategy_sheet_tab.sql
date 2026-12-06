-- Google Sheet tab per Strategy project (set in Strategy instead of Vercel env vars).
-- Empty / NULL = the tab used before (env var or default, or the project's name).
BEGIN;

ALTER TABLE strategy_projects
  ADD COLUMN IF NOT EXISTS sheet_tab TEXT;

COMMIT;
