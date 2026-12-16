"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { pool, queryOne } from "@/lib/db";
import { publicAdminMutationError } from "@/lib/admin-action-error";
import {
  assertViewerMayManageAccount,
  requireAdminOnlyActor,
  requirePagePermission,
} from "@/lib/admin-access";
import {
  ACCOUNT_HEALTH_LABELS,
  AUTO_FIXED_ISSUES,
  MUST_FIX_ISSUES,
  isAccountHealthIssueKey,
} from "@/lib/account-health-data";
import { runAccountHealthJob } from "@/lib/account-health-job";
import { assertManagerCanEditEmployee } from "@/lib/manager-data";
import { requireManagerPermission } from "@/lib/manager-permissions";
import { logOrbitAction } from "@/lib/orbit-log";
import type { AccountHealthRunResult } from "@/types/account-health";

/** Who may mark this account's problems: its CM, or an admin / HOO / OP in scope. */
async function requireMayMark(accountId: number): Promise<number> {
  const session = await auth();
  if (session?.user?.role === "manager") {
    const managerId = await requireManagerPermission("manager_team", "canUpdate");
    const account = await queryOne<{ user_id: number }>(
      `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
      [accountId]
    );
    if (!account) throw new Error("Account not found.");
    if (!(await assertManagerCanEditEmployee(managerId, account.user_id))) {
      throw new Error("You can only mark accounts on your team.");
    }
    return managerId;
  }
  const viewer = await requirePagePermission("checks", "canRead");
  await assertViewerMayManageAccount(viewer.scope, accountId);
  return viewer.userId;
}

/**
 * Mark a flagged problem as "not a problem" (with the reason), or undo that
 * (note = null). Link cleaning is automatic, so it can't be marked.
 */
export async function setAccountHealthDismissal(
  accountId: number,
  issue: string,
  note: string | null
): Promise<{ error?: string }> {
  try {
    if (!Number.isFinite(accountId)) return { error: "Invalid account." };
    if (!isAccountHealthIssueKey(issue) || AUTO_FIXED_ISSUES.includes(issue)) {
      return { error: "This problem can't be marked." };
    }
    // Undoing an old mark is always allowed; a new mark is not for must-fix problems.
    if (note !== null && MUST_FIX_ISSUES.includes(issue)) {
      return { error: "This problem must be fixed, it can't be marked as not a problem." };
    }
    const userId = await requireMayMark(accountId);
    const reason = (note ?? "").trim().slice(0, 300);
    if (note !== null && !reason) return { error: "Write why this is not a problem." };

    if (note === null) {
      await pool.query(
        `DELETE FROM temp_account_health_dismissals WHERE account_id = $1 AND issue = $2`,
        [accountId, issue]
      );
    } else {
      await pool.query(
        `INSERT INTO temp_account_health_dismissals (account_id, issue, note, dismissed_by, dismissed_at)
         VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
         ON CONFLICT (account_id, issue) DO UPDATE
           SET note = EXCLUDED.note, dismissed_by = EXCLUDED.dismissed_by,
               dismissed_at = EXCLUDED.dismissed_at`,
        [accountId, issue, reason, userId]
      );
    }
    await logOrbitAction({
      action: "check",
      resource: "data_health",
      summary:
        note === null
          ? `Data health: "${ACCOUNT_HEALTH_LABELS[issue]}" flagged again`
          : `Data health: "${ACCOUNT_HEALTH_LABELS[issue]}" marked not a problem`,
      details: { accountId, issue, note: note === null ? null : reason },
    });
    revalidatePath("/admin/checks/health");
    revalidatePath("/manager");
    return {};
  } catch (error) {
    return { error: publicAdminMutationError(error) };
  }
}

/** Admin: run the Monday data check now (cleans links, sends notifications). */
export async function runDataHealthNow(): Promise<{ error?: string; result?: AccountHealthRunResult }> {
  try {
    await requireAdminOnlyActor();
    const session = await auth();
    const result = await runAccountHealthJob({
      id: Number(session?.user?.id) || 0,
      name: session?.user?.name ?? "Admin",
      email: session?.user?.email ?? "",
      role: session?.user?.role ?? "admin",
    });
    revalidatePath("/admin/checks/health");
    return { result };
  } catch (error) {
    return { error: publicAdminMutationError(error) };
  }
}
