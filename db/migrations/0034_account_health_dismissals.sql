-- Data health (Checks → Data health, and the CM's "Needs fixing" tab).
-- Problems are worked out live from the accounts; nothing is stored for them.
-- Only a "false alarm" is stored: a CM / OP / admin says a flagged problem on an
-- account is fine (e.g. two people really share a mobile), with a short reason.
-- It stays until someone undoes it, or the account is deleted.
-- Only creates; safe to re-run.
-- Run via: npm run db:migrate (or run this file alone)

BEGIN;

CREATE TABLE IF NOT EXISTS temp_account_health_dismissals (
  account_id INT NOT NULL REFERENCES temp_social_media_accounts (id) ON DELETE CASCADE,
  issue TEXT NOT NULL,
  note TEXT NOT NULL,
  dismissed_by INT REFERENCES temp_users (id) ON DELETE SET NULL,
  dismissed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (account_id, issue)
);

COMMIT;
