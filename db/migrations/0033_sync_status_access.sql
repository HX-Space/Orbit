-- Status (employment_status) and dashboard access (is_active) now stay in step:
--   Suspended ('deactivated')  = access off
--   Active / On hold           = access on
-- This lines up people saved before that rule. Nobody's login changes: whoever
-- cannot sign in today still cannot, and their Status now says Suspended.
--
-- Optional preview (counts only):
--   SELECT employment_status, is_active, COUNT(*) FROM temp_users
--    WHERE (is_active = FALSE AND employment_status <> 'deactivated')
--       OR (is_active = TRUE  AND employment_status =  'deactivated')
--    GROUP BY 1, 2;
--
-- Safe to re-run.

BEGIN;

-- Access off but Status Active / On hold  ->  Status Suspended.
UPDATE temp_users
   SET employment_status = 'deactivated'
 WHERE is_active = FALSE
   AND COALESCE(employment_status, 'active') <> 'deactivated';

-- Status Suspended but access on  ->  access off (they already cannot sign in).
UPDATE temp_users
   SET is_active = FALSE
 WHERE is_active = TRUE
   AND employment_status = 'deactivated';

COMMIT;
