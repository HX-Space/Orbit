"use server";

import { revalidatePath } from "next/cache";
import { pool, queryOne } from "@/lib/db";
import { requireManagerPermission } from "@/lib/manager-permissions";
import {
  assertManagerCanEditEmployee,
  assertManagerCanSpareAccount,
} from "@/lib/manager-data";
import { setAlphaaSocialAccountSpareRow } from "@/lib/admin-alphaa-mutate";
import { normalizeSocialAccountInput } from "@/lib/account-scope";
import { publicAdminMutationError } from "@/lib/admin-action-error";
import {
  uniqueAccountUrlError,
  validateSocialAccountInput,
} from "@/lib/social-account-validation";
import { savedLinkError } from "@/lib/account-link-duplicates";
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
import { extraPlaceFor } from "@/lib/shared-employees-data";
import { ALPHAA_EXTRA_PLATFORM_KEYS } from "@/lib/alphaa-coverage-platforms";

function revalidateManagerAccounts(userId: number) {
  revalidatePath("/manager");
  revalidatePath("/dashboard");
  revalidatePath("/admin");
  revalidatePath("/admin/employees");
  revalidatePath(`/admin/employees/${userId}`);
}

/** CM adds one account by hand for an employee on their team. */
export async function createManagerSocialAccount(
  userId: number,
  payload: AdminSocialAccountInput,
  /** Shared employees: the place (row) the account is added from. */
  place?: SharedPlace | null,
): Promise<AdminAccountMutationResult> {
  try {
    const managerId = await requireManagerPermission(
      "manager_team",
      "canCreate",
    );
    if (!Number.isFinite(userId)) return { error: "Invalid employee." };
    const allowed = await assertManagerCanEditEmployee(managerId, userId);
    if (!allowed) return { error: "You can only add accounts for your team." };
    const checked = validateSocialAccountInput(payload);
    if ("error" in checked) return checked;
    const data = normalizeSocialAccountInput(checked.data);
    // A link already saved in Orbit (any person, any project) can't be added again.
    const linkTaken = await savedLinkError(data.platform, data.url);
    if (linkTaken) return { error: linkTaken };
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
      ],
    );
    revalidateManagerAccounts(userId);
    await fillProjectRegionForNewAccounts();
    await logOrbitAction({
      action: "create",
      resource: "account",
      summary: `Manager added a ${data.platform} account for employee #${userId}`,
      details: { userId, platform: data.platform, username: data.username },
    });
    return {};
  } catch (error) {
    return { error: uniqueAccountUrlError(error) };
  }
}

export async function updateManagerSocialAccount(
  accountId: number,
  payload: AdminSocialAccountInput,
): Promise<AdminAccountMutationResult> {
  try {
    const managerId = await requireManagerPermission(
      "manager_team",
      "canUpdate",
    );
    if (!Number.isFinite(accountId)) return { error: "Invalid account." };

    // The place the account counts for: its own assignment, else the holder's project.
    const existing = await queryOne<{
      id: number;
      user_id: number;
      place_region: string | null;
    }>(
      `SELECT a.id, a.user_id, COALESCE(a.assigned_region, u.region) AS place_region
         FROM temp_social_media_accounts a
         JOIN temp_users u ON u.id = a.user_id
        WHERE a.id = $1`,
      [accountId],
    );
    if (!existing) return { error: "Account not found." };

    // YouTube, Threads, … only for Main accounts.
    const isMainPlace = existing.place_region?.trim().toLowerCase() === "alphaa";
    const checked = validateSocialAccountInput(payload, {
      allowMainPlatforms: isMainPlace,
    });
    if ("error" in checked) return checked;
    const data = normalizeSocialAccountInput(checked.data);
    // Changing the link to one already saved on another account is refused.
    const linkTaken = await savedLinkError(data.platform, data.url, { accountId });
    if (linkTaken) return { error: linkTaken };

    const allowed = await assertManagerCanEditEmployee(
      managerId,
      existing.user_id,
    );
    if (!allowed) return { error: "You cannot edit this account." };

    let nextUserId = existing.user_id;
    if (data.holderUserId != null && data.holderUserId !== existing.user_id) {
      const canMove = await assertManagerCanEditEmployee(
        managerId,
        data.holderUserId,
      );
      if (!canMove) {
        return { error: "You cannot move this account to that person." };
      }
      // A YouTube / Threads / … account can only move to another Main holder.
      if ((ALPHAA_EXTRA_PLATFORM_KEYS as string[]).includes(data.platform)) {
        const target = await queryOne<{ region: string | null }>(
          `SELECT region FROM temp_users WHERE id = $1`,
          [data.holderUserId],
        );
        if (target?.region?.trim().toLowerCase() !== "alphaa") {
          return { error: "This platform is only for Main project holders." };
        }
      }
      nextUserId = data.holderUserId;
    }

    const before = await accountLogSnapshot(accountId);
    const accountName = data.username.replace(/^@/, "");
    await pool.query(
      `UPDATE temp_social_media_accounts
          SET user_id = $2,
              platform = $3,
              account_name = $4,
              account_handle = $5,
              account_url = $6,
              category = $7,
              username = $8,
              account_email = $9,
              account_password = $10,
              email_password = $11,
              mobile_number = $12,
              status = $13,
              account_scope = $14,
              bio = $15,
              language1 = $16,
              language2 = $17
        WHERE id = $1`,
      [
        accountId,
        nextUserId,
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
      ],
    );
    revalidateManagerAccounts(existing.user_id);
    if (nextUserId !== existing.user_id) {
      revalidateManagerAccounts(nextUserId);
    }
    const after = await accountLogSnapshot(accountId);
    await logOrbitAction({
      action: "update",
      resource: "account",
      summary: `Manager updated account ${accountLogLabel(after)}`,
      details: {
        accountId,
        userId: nextUserId,
        platform: data.platform,
        username: data.username,
        changes: logChanges(before, after, "account"),
      },
    });
    return {};
  } catch (error) {
    return { error: uniqueAccountUrlError(error) };
  }
}

export async function deleteManagerSocialAccount(
  accountId: number,
): Promise<AdminAccountMutationResult> {
  try {
    const managerId = await requireManagerPermission(
      "manager_team",
      "canDelete",
    );
    if (!Number.isFinite(accountId)) return { error: "Invalid account." };
    const existing = await queryOne<{ user_id: number }>(
      `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
      [accountId],
    );
    if (!existing) return { error: "Account not found." };

    const allowed = await assertManagerCanEditEmployee(
      managerId,
      existing.user_id,
    );
    if (!allowed) return { error: "You cannot delete this account." };

    const gone = await accountLogSnapshot(accountId);
    await pool.query(`DELETE FROM temp_social_media_accounts WHERE id = $1`, [
      accountId,
    ]);
    revalidateManagerAccounts(existing.user_id);
    await logOrbitAction({
      action: "delete",
      resource: "account",
      summary: `Manager deleted account ${accountLogLabel(gone) || `#${accountId}`}`,
      details: { accountId, userId: existing.user_id, account: accountLogLabel(gone), holder: gone?.holder },
    });
    return {};
  } catch (error) {
    return { error: publicAdminMutationError(error) };
  }
}

export async function setManagerSocialAccountSpare(
  accountId: number,
  isSpare: boolean,
  source: AdminEmployeeSource = "temp",
): Promise<AdminAccountMutationResult> {
  try {
    const managerId = await requireManagerPermission(
      "manager_spare",
      "canUpdate",
    );
    if (!Number.isFinite(accountId)) return { error: "Invalid account." };
    const allowed = await assertManagerCanSpareAccount(
      managerId,
      accountId,
      source,
    );
    if (!allowed) {
      return { error: "You can only mark spare accounts in your countries." };
    }

    if (source === "alphaa") {
      const existing = await queryOne<{ user_id: number }>(
        `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
        [accountId],
      );
      const result = await setAlphaaSocialAccountSpareRow(accountId, isSpare);
      if (!result.error) {
        revalidateManagerAccounts(existing?.user_id ?? 0);
        await logOrbitAction({
          action: "spare",
          resource: "account",
          summary: isSpare
            ? `Manager marked ${MAIN_PROJECT_LABEL} account #${accountId} as spare`
            : `Manager unmarked ${MAIN_PROJECT_LABEL} account #${accountId} as spare`,
          details: { accountId, userId: existing?.user_id, isSpare, source },
        });
      }
      return result;
    }

    const existing = await queryOne<{ user_id: number }>(
      `SELECT user_id FROM temp_social_media_accounts WHERE id = $1`,
      [accountId],
    );
    if (!existing) return { error: "Account not found." };

    await pool.query(
      `UPDATE temp_social_media_accounts SET is_spare = $2 WHERE id = $1`,
      [accountId, isSpare],
    );
    revalidateManagerAccounts(existing.user_id);
    await logOrbitAction({
      action: "spare",
      resource: "account",
      summary: isSpare
        ? `Manager marked account #${accountId} as spare`
        : `Manager unmarked account #${accountId} as spare`,
      details: { accountId, userId: existing.user_id, isSpare, source },
    });
    return {};
  } catch (error) {
    return { error: publicAdminMutationError(error) };
  }
}
