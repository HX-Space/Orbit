-- "Sync sheets" in the Permissions matrix: who may press Sync sheets.
-- One switch (Update). Defaults keep today's behaviour: Admin and HOO on;
-- Operation Managers and Country Managers off. Per-person changes are made in
-- Admin -> Employees -> Permissions.
-- Only inserts rows; safe to re-run (never overwrites a changed default).

BEGIN;

INSERT INTO admin_permission_pages (page_key, label, sort_order) VALUES
  ('sync_sheets', 'Sync sheets', 70)
ON CONFLICT (page_key) DO UPDATE
SET label = EXCLUDED.label,
    sort_order = EXCLUDED.sort_order;

INSERT INTO admin_role_permission_defaults
  (role, page_key, can_create, can_read, can_update, can_delete)
VALUES
  ('admin',   'sync_sheets', TRUE,  TRUE,  TRUE,  TRUE),
  ('hoo',     'sync_sheets', FALSE, FALSE, TRUE,  FALSE),
  ('op',      'sync_sheets', FALSE, FALSE, FALSE, FALSE),
  ('manager', 'sync_sheets', FALSE, FALSE, FALSE, FALSE)
ON CONFLICT (role, page_key) DO NOTHING;

COMMIT;
