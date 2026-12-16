import { pool, query } from "@/lib/db";
import { cleanAccountUrl } from "@/lib/account-link-clean";
import {
  computeAccountHealth,
  healthRowsInScope,
  openIssues,
} from "@/lib/account-health-data";
import { getTodayCairoDate } from "@/lib/cairo-date";
import { createNotification } from "@/lib/notifications";
import { fetchOpAccessScope } from "@/lib/op-scope";
import { logOrbitAction } from "@/lib/orbit-log";
import type { AccountHealthRunResult } from "@/types/account-health";
import type { OrbitLogActor } from "@/types/logs";

export const DATA_HEALTH_NOTIFICATION_TYPE = "data_health_weekly";

const CORE = ["x", "facebook_personal", "facebook_umbrella", "instagram", "tiktok"];

/**
 * Saved links with extra parts are rewritten to their clean form. A link whose
 * clean form is already saved for the same person and platform is left alone
 * (it shows as "Same link as another account" for a person to sort out).
 */
async function cleanSavedLinks() {
  const rows = await query<{ id: number; user_id: number; platform: string; account_url: string }>(
    `SELECT id, user_id, platform, account_url
       FROM temp_social_media_accounts
      WHERE platform = ANY($1::text[]) AND COALESCE(TRIM(account_url), '') <> ''`,
    [CORE]
  );
  const changes: { id: number; from: string; to: string }[] = [];
  let skipped = 0;
  for (const row of rows) {
    const clean = cleanAccountUrl(row.platform, row.account_url);
    if (!clean || clean === row.account_url) continue;
    try {
      const result = await pool.query(
        `UPDATE temp_social_media_accounts a
            SET account_url = $2, updated_at = CURRENT_TIMESTAMP
          WHERE a.id = $1
            AND NOT EXISTS (
              SELECT 1 FROM temp_social_media_accounts b
               WHERE b.user_id = a.user_id AND b.platform = a.platform
                 AND b.account_url = $2 AND b.id <> a.id)`,
        [row.id, clean]
      );
      if (result.rowCount) changes.push({ id: row.id, from: row.account_url, to: clean });
      else skipped += 1;
    } catch {
      skipped += 1;
    }
  }
  return { changes, skipped };
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** One notification per person per Monday (Cairo date), never twice. */
async function notifyOnce(
  userId: number,
  week: string,
  title: string,
  body: string,
  route: string,
  metadata: Record<string, unknown>
) {
  const existing = await query<{ id: number }>(
    `SELECT id FROM temp_notifications
      WHERE user_id = $1 AND type = $2 AND metadata->>'week' = $3 LIMIT 1`,
    [userId, DATA_HEALTH_NOTIFICATION_TYPE, week]
  );
  if (existing.length) return false;
  await createNotification(pool, {
    user_id: userId,
    type: DATA_HEALTH_NOTIFICATION_TYPE,
    category: "checks",
    title,
    body,
    action_route: route,
    metadata: { ...metadata, week },
  });
  return true;
}

/**
 * The Monday data check (Vercel cron, or "Run now" on Data health):
 * 1. cleans saved links, 2. tells each Country Manager how many of their
 * accounts need fixing, 3. tells each Operation Manager per CM.
 */
export async function runAccountHealthJob(actor: OrbitLogActor): Promise<AccountHealthRunResult> {
  const week = getTodayCairoDate();
  const { changes, skipped } = await cleanSavedLinks();

  const rows = (await computeAccountHealth()).filter((row) => openIssues(row).length > 0);

  let managersNotified = 0;
  const byManager = new Map<number, { name: string; accounts: number; problems: number }>();
  for (const row of rows) {
    if (!row.managerId) continue;
    const item = byManager.get(row.managerId) ?? {
      name: row.managerName ?? "Country Manager",
      accounts: 0,
      problems: 0,
    };
    item.accounts += 1;
    item.problems += openIssues(row).length;
    byManager.set(row.managerId, item);
  }
  for (const [managerId, item] of byManager) {
    const sent = await notifyOnce(
      managerId,
      week,
      `${plural(item.accounts, "account")} on your team need fixing`,
      `${plural(item.problems, "problem")} found in this week's data check: duplicates, wrong links or missing details. Fix them, or mark a false alarm with a reason.`,
      "/manager?tab=fix",
      { accounts: item.accounts, problems: item.problems }
    );
    if (sent) managersNotified += 1;
  }

  let opsNotified = 0;
  const ops = await query<{ id: number }>(
    `SELECT id FROM temp_users WHERE role = 'op' AND is_active = TRUE`
  );
  for (const op of ops) {
    const scope = await fetchOpAccessScope(op.id);
    if (!scope || !scope.countries.length) continue;
    const mine = healthRowsInScope(rows, scope);
    if (!mine.length) continue;
    const perCm = new Map<string, number>();
    for (const row of mine) {
      const name = row.managerName ?? "No Country Manager";
      perCm.set(name, (perCm.get(name) ?? 0) + 1);
    }
    const lines = [...perCm]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => `${name}: ${count}`)
      .join(" · ");
    const sent = await notifyOnce(
      op.id,
      week,
      `Data check: ${plural(mine.length, "account")} need fixing`,
      lines,
      "/admin/checks/health",
      { accounts: mine.length }
    );
    if (sent) opsNotified += 1;
  }

  await logOrbitAction({
    actor,
    action: "check",
    resource: "data_health",
    summary: `Data check: ${plural(changes.length, "link")} cleaned, ${plural(rows.length, "account")} need fixing`,
    details: {
      cleaned: changes.length,
      skipped,
      accountsWithProblems: rows.length,
      managersNotified,
      opsNotified,
      changes: changes.slice(0, 2000),
    },
  });

  return { cleaned: changes.length, skipped, managersNotified, opsNotified };
}
