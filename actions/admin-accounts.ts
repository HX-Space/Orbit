"use server";

import { TEMP_USER_SLICES, accountInSliceSql } from "@/lib/shared-employee-sql";
import { revalidatePath } from "next/cache";
import {
  assertViewerMayManageUser,
  OUTSIDE_OP_SCOPE_ERROR,
  requireFullAdminActor,
} from "@/lib/admin-access";
import { pool, queryOne } from "@/lib/db";
import { publicAdminMutationError } from "@/lib/admin-action-error";
import { normalizeSocialAccountInput } from "@/lib/account-scope";
import {
  uniqueAccountUrlError,
  validateSocialAccountInput,
} from "@/lib/social-account-validation";
import {
  createAlphaaSocialAccountRow,
  deleteAlphaaSocialAccountRow,
  setAlphaaSocialAccountSpareRow,
  updateAlphaaSocialAccountRow,
} from "@/lib/admin-alphaa-mutate";
import { logOrbitAction } from "@/lib/orbit-log";
import { fillProjectRegionForNewAccounts } from "@/lib/strategy-projects-data";
import { accountLogLabel, accountLogSnapshot, logChanges } from "@/lib/orbit-log-snapshots";
import { MAIN_PROJECT_LABEL } from "@/lib/project-labels";
import type {
  AdminAccountMutationResult,
  AdminEmployeeSource,
  AdminSocialAccountInput,
  SharedPlace,
} from "@/types/admin";
import type { AdminPermissionAction } from "@/types/permissions";
import { extraPlaceFor } from "@/lib/shared-employees-data";

/**
 * Adding or editing an account is an employee update (OPs may do it); deleting
 * needs delete. Operation Managers: only their own projects' people, never
 * the Main project's (ALPHAA) holders.
 */
async function requireAdmin(
  action: AdminPermissionAction = "canUpdate",
  source: AdminEmployeeSource = "temp"
) {
  const { scope } = await requireFullAdminActor("employees", action);
  if (scope && source === "alphaa") throw new Error(OUTSIDE_OP_SCOPE_ERROR);
  return scope;
}

async function requireSpareAdmin() {
  await requireFullAdminActor("spare", "canUpdate");
}

function revalidateAccounts(
  userId?: number,
  source: AdminEmployeeSource = "temp"
) {
  revalidatePath("/admin/employees");
  if (userId) {
    revalidatePath(
      source === "alphaa"
        ? `/admin/employees/alphaa/${userId}`
        : `/admin/employees/${userId}`
    );
  }
  revalidatePath("/manager");
  revalidatePath("/dashboard");
}

function withAlphaaEmailPassword(
  payload: AdminSocialAccountInput
): AdminSocialAccountInput {
  const emailPassword = payload.emailPassword.trim();
  if (emailPassword) return payload;
  return {
    ...payload,
    emailPassword: payload.accountPassword || "n/a",
  };
}

export async function createAdminSocialAccount(
  userId: number,
  payload: AdminSocialAccountInput,
  source: AdminEmployeeSource = "temp",
  /** Shared employees: the place (row) the account is added from. */
  place?: SharedPlace | null
): Promise<AdminAccountMutationResult> {
  try {
    const scope = await requireAdmin("canUpdate", source);
    if (!Number.isFinite(userId)) return { error: "Invalid employee." };
    await assertViewerMayManageUser(scope, userId);
    const checked = validateSocialAccountInput(
      source === "alphaa" ? withAlphaaEmailPassword(payload) : payload
    );
    if ("error" in checked) return checked;
    const data = normalizeSocialAccountInput(checked.data);
    if (source === "alphaa") {
      const result = await createAlphaaSocialAccountRow(userId, data);
      if (!result.error) {
        revalidateAccounts(userId, source);
        await logOrbitAction({
          action: "create",
          resource: "account",
          summary: `Created ${MAIN_PROJECT_LABEL} ${data.platform} account for employee #${userId}`,
          details: { userId, platform: data.platform, username: data.username, source },
        });
      }
      return result;
    }

    const user = await queryOne<{ id: number }>(
      // Shared people (e.g. an Operation Manager who is an Employee in Main) hold accounts too.
      `SELECT id FROM temp_users WHERE id = $1 AND (role IN ('employee', 'team_lead') OR is_shared = TRUE)`,
      [userId]
    );
    if (!user) return { error: "Employee not found." };
    // Added from a shared employee's extra place: it counts for that place.
    const extra = place ? await extraPlaceFor(userId, place) : null;

    const accountName = data.username.replace(/^@/, "");
    await pool.query(
      `INSERT INTO temp_social_media_accounts
        (user_id, platform, account_name, account_handle, account_url,
         starting_followers, current_followers, category, username,
         account_email, account_password, email_password, mobile_number, status,
         account_scope, assigned_region, assigned_country, bio, language1, language2)
       VALUES ($1, $2, $3, $4, $5, 0, 0, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
      [
        userId,
        data.platform,
        accountName,
        data.accountHolder,
        data.url,
        data.category,
        data.username,
        data.email,
        data.accountPassword,
        data.emailPassword,
        data.mobileNumber,
        data.status ?? "active",
        data.accountScope,
        extra?.region ?? null,
        extra?.country ?? null,
        data.bio?.trim() || null,
        data.language1?.trim() || null,
        data.language2?.trim() || null,
      ]
    );
    revalidateAccounts(userId);
    await fillProjectRegionForNewAccounts();
    await logOrbitAction({
      action: "create",
      resource: "account",
      summary: `Created ${data.platform} account for employee #${userId}`,
      details: { userId, platform: data.platform, username: data.username, source },
    });
    return {};
  } catch (error) {
    return { error: uniqueAccountUrlError(error) };
  }
}

export async function updateAdminSocialAccount(
  accountId: number,
  payload: AdminSocialAccountInput,
  source: AdminEmployeeSource = "temp"
): Promise<AdminAccountMutationResult> {
  try {
    const scope = await requireAdmin("canUpdate", source);
    if (!Number.isFinite(accountId)) return { error: "Invalid account." };
    if (scope) {
      const owner = await queryOne<{ user_id: number }>(
        `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
        [accountId]
      );
      if (!owner) return { error: "Account not found." };
      await assertViewerMayManageUser(scope, owner.user_id);
    }
    // YouTube, Threads, … only for Main accounts (same rule as the CM page).
    const place = await queryOne<{ place_region: string | null }>(
      `SELECT COALESCE(a.assigned_region, u.region) AS place_region
         FROM temp_social_media_accounts a
         JOIN temp_users u ON u.id = a.user_id
        WHERE a.id = $1`,
      [accountId]
    );
    const isMainPlace =
      source === "alphaa" || place?.place_region?.trim().toLowerCase() === "alphaa";
    const checked = validateSocialAccountInput(
      source === "alphaa" ? withAlphaaEmailPassword(payload) : payload,
      { allowMainPlatforms: isMainPlace }
    );
    if ("error" in checked) return checked;
    const data = normalizeSocialAccountInput(checked.data);
    if (source === "alphaa") {
      const existing = await queryOne<{ user_id: number }>(
        `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
        [accountId]
      );
      const before = await accountLogSnapshot(accountId);
      const result = await updateAlphaaSocialAccountRow(accountId, data);
      if (!result.error) {
        revalidateAccounts(existing?.user_id, source);
        const after = await accountLogSnapshot(accountId);
        await logOrbitAction({
          action: "update",
          resource: "account",
          summary: `Updated ${MAIN_PROJECT_LABEL} account ${accountLogLabel(after)}`,
          details: {
            accountId,
            userId: existing?.user_id,
            platform: data.platform,
            username: data.username,
            source,
            changes: logChanges(before, after, "account"),
          },
        });
      }
      return result;
    }

    const existing = await queryOne<{ id: number; user_id: number }>(
      `SELECT id, user_id FROM temp_social_media_accounts WHERE id = $1`,
      [accountId]
    );
    if (!existing) return { error: "Account not found." };
    const before = await accountLogSnapshot(accountId);

    const accountName = data.username.replace(/^@/, "");
    await pool.query(
      `UPDATE temp_social_media_accounts
          SET platform = $2,
              account_name = $3,
              account_handle = $4,
              account_url = $5,
              category = $6,
              username = $7,
              account_email = $8,
              account_password = $9,
              email_password = $10,
              mobile_number = $11,
              status = $12,
              account_scope = $13,
              bio = $14,
              language1 = $15,
              language2 = $16
        WHERE id = $1`,
      [
        accountId,
        data.platform,
        accountName,
        data.accountHolder,
        data.url,
        data.category,
        data.username,
        data.email,
        data.accountPassword,
        data.emailPassword,
        data.mobileNumber,
        data.status ?? "active",
        data.accountScope,
        data.bio?.trim() || null,
        data.language1?.trim() || null,
        data.language2?.trim() || null,
      ]
    );
    revalidateAccounts(existing.user_id);
    const after = await accountLogSnapshot(accountId);
    await logOrbitAction({
      action: "update",
      resource: "account",
      summary: `Updated account ${accountLogLabel(after)}`,
      details: {
        accountId,
        userId: existing.user_id,
        platform: data.platform,
        username: data.username,
        source,
        changes: logChanges(before, after, "account"),
      },
    });
    return {};
  } catch (error) {
    return { error: uniqueAccountUrlError(error) };
  }
}

export async function deleteAdminSocialAccount(
  accountId: number,
  source: AdminEmployeeSource = "temp"
): Promise<AdminAccountMutationResult> {
  try {
    const scope = await requireAdmin("canDelete", source);
    if (!Number.isFinite(accountId)) return { error: "Invalid account." };
    if (scope) {
      const owner = await queryOne<{ user_id: number }>(
        `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
        [accountId]
      );
      if (!owner) return { error: "Account not found." };
      await assertViewerMayManageUser(scope, owner.user_id);
    }
    if (source === "alphaa") {
      const existing = await queryOne<{ user_id: number }>(
        `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
        [accountId]
      );
      const gone = await accountLogSnapshot(accountId);
      const result = await deleteAlphaaSocialAccountRow(accountId);
      if (!result.error) {
        revalidateAccounts(existing?.user_id, source);
        await logOrbitAction({
          action: "delete",
          resource: "account",
          summary: `Deleted ${MAIN_PROJECT_LABEL} account ${accountLogLabel(gone) || `#${accountId}`}`,
          details: { accountId, userId: existing?.user_id, source, account: accountLogLabel(gone), holder: gone?.holder },
        });
      }
      return result;
    }
    const existing = await queryOne<{ user_id: number }>(
      `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
      [accountId]
    );
    if (!existing) return { error: "Account not found." };
    const gone = await accountLogSnapshot(accountId);
    await pool.query(`DELETE FROM temp_social_media_accounts WHERE id = $1`, [
      accountId,
    ]);
    revalidateAccounts(existing.user_id);
    await logOrbitAction({
      action: "delete",
      resource: "account",
      summary: `Deleted account ${accountLogLabel(gone) || `#${accountId}`}`,
      details: { accountId, userId: existing.user_id, source, account: accountLogLabel(gone), holder: gone?.holder },
    });
    return {};
  } catch (error) {
    return { error: publicAdminMutationError(error) };
  }
}

/** Mark/unmark a temp or ALPHAA account as spare (excluded from plan KPIs). */
export async function setAdminSocialAccountSpare(
  accountId: number,
  isSpare: boolean,
  source: AdminEmployeeSource = "temp"
): Promise<AdminAccountMutationResult> {
  try {
    await requireSpareAdmin();
    if (!Number.isFinite(accountId)) return { error: "Invalid account." };
    if (source === "alphaa") {
      const existing = await queryOne<{ user_id: number }>(
        `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
        [accountId]
      );
      const result = await setAlphaaSocialAccountSpareRow(accountId, isSpare);
      if (!result.error) {
        revalidateAccounts(existing?.user_id, source);
        revalidatePath("/admin");
        await logOrbitAction({
          action: "spare",
          resource: "account",
          summary: isSpare
            ? `Marked ${MAIN_PROJECT_LABEL} account #${accountId} as spare`
            : `Unmarked ${MAIN_PROJECT_LABEL} account #${accountId} as spare`,
          details: { accountId, userId: existing?.user_id, isSpare, source },
        });
      }
      return result;
    }

    const existing = await queryOne<{
      user_id: number;
      region: string | null;
    }>(
      `SELECT a.user_id, u.region
         FROM temp_social_media_accounts a
         INNER JOIN ${TEMP_USER_SLICES} u
           ON u.id = a.user_id AND ${accountInSliceSql("a", "u")}
        WHERE a.id = $1`,
      [accountId]
    );
    if (!existing) return { error: "Account not found." };

    const region = existing.region?.trim().toLowerCase() ?? "";
    if (region !== "africa" && region !== "europe" && region !== "balkan") {
      return {
        error: "Spare marking is only available for Africa and Europe accounts.",
      };
    }

    await pool.query(
      `UPDATE temp_social_media_accounts SET is_spare = $2 WHERE id = $1`,
      [accountId, isSpare]
    );
    revalidateAccounts(existing.user_id);
    revalidatePath("/admin");
    await logOrbitAction({
      action: "spare",
      resource: "account",
      summary: isSpare
        ? `Marked account #${accountId} as spare`
        : `Unmarked account #${accountId} as spare`,
      details: { accountId, userId: existing.user_id, isSpare, source },
    });
    return {};
  } catch (error) {
    return { error: publicAdminMutationError(error) };
  }
}
