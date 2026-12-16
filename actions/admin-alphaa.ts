"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  OUTSIDE_OP_SCOPE_ERROR,
  assertViewerMayManageUser,
  opMayManagePerson,
  requireFullAdminActor,
} from "@/lib/admin-access";
import { mapAlphaaRole } from "@/lib/admin-alphaa-roles";
import { baseCountryFromDisplay } from "@/lib/overview-country-display";
import { publicAdminMutationError } from "@/lib/admin-action-error";
import {
  deleteAlphaaEmployeeRow,
  setAlphaaEmployeeActiveRow,
  updateAlphaaEmployeeRow,
} from "@/lib/admin-alphaa-mutate";
import { logOrbitAction } from "@/lib/orbit-log";
import { logChanges, personLogSnapshot } from "@/lib/orbit-log-snapshots";
import { MAIN_PROJECT_LABEL } from "@/lib/project-labels";
import type { UpdateAlphaaEmployeePayload } from "@/types/admin";
import type { AdminPermissionAction } from "@/types/permissions";

/**
 * Operation Managers: only Main people inside their own projects and countries
 * (an OP of the Main project), same rule as the other projects.
 */
async function requireAdmin(userId: number, action: AdminPermissionAction = "canUpdate") {
  const { userId: adminId, scope } = await requireFullAdminActor("employees", action);
  await assertViewerMayManageUser(scope, userId);
  return { adminId, scope };
}

function revalidateAlphaaEmployee(userId?: number) {
  revalidatePath("/admin");
  revalidatePath("/admin/employees");
  if (userId) revalidatePath(`/admin/employees/alphaa/${userId}`);
}

const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Enter a name.").max(255),
  email: z.string().trim().email("Enter a valid email.").max(255),
  phone: z.string().trim().max(50).nullable(),
  roleLabel: z.string().trim().min(1, "Select a role."),
  country: z.string().trim().min(1, "Select a country."),
  department: z.string().trim().max(255).nullable().optional(),
  location: z.string().trim().max(255).nullable().optional(),
  projects: z.array(z.string().trim().max(80)).max(30).optional(),
  isActive: z.boolean(),
});

export async function updateAlphaaEmployeeProfile(
  userId: number,
  payload: UpdateAlphaaEmployeePayload
): Promise<void> {
  if (!Number.isFinite(userId)) throw new Error("Invalid user.");
  const { scope } = await requireAdmin(userId);
  let parsed: z.infer<typeof profileSchema>;
  const before = await personLogSnapshot(userId);
  try {
    parsed = profileSchema.parse(payload);
    // An OP keeps the person inside their own projects and countries.
    if (
      scope &&
      !opMayManagePerson(scope, {
        role: mapAlphaaRole(parsed.roleLabel),
        region: "Alphaa",
        country: baseCountryFromDisplay(parsed.country),
      })
    ) {
      throw new Error(OUTSIDE_OP_SCOPE_ERROR);
    }
    await updateAlphaaEmployeeRow(userId, {
      fullName: parsed.fullName,
      email: parsed.email,
      phone: parsed.phone || null,
      roleLabel: parsed.roleLabel,
      country: parsed.country,
      isActive: parsed.isActive,
      ...(parsed.department !== undefined
        ? { department: parsed.department || null }
        : {}),
      ...(parsed.location !== undefined
        ? { location: parsed.location || null }
        : {}),
      ...(parsed.projects !== undefined ? { projects: parsed.projects } : {}),
    });
  } catch (error) {
    throw new Error(publicAdminMutationError(error));
  }
  revalidateAlphaaEmployee(userId);
  await logOrbitAction({
    action: "update",
    resource: "employee",
    summary: `Updated ${MAIN_PROJECT_LABEL} profile for ${parsed.fullName}`,
    details: {
      userId,
      email: parsed.email,
      source: "alphaa",
      changes: logChanges(before, await personLogSnapshot(userId), "person"),
    },
  });
}

export async function setAlphaaEmployeeActive(
  userId: number,
  isActive: boolean
): Promise<void> {
  if (!Number.isFinite(userId)) throw new Error("Invalid user.");
  await requireAdmin(userId);
  try {
    await setAlphaaEmployeeActiveRow(userId, isActive);
  } catch (error) {
    throw new Error(publicAdminMutationError(error));
  }
  revalidateAlphaaEmployee(userId);
  await logOrbitAction({
    action: "update",
    resource: "employee",
    summary: isActive
      ? `Activated ${MAIN_PROJECT_LABEL} employee #${userId}`
      : `Deactivated ${MAIN_PROJECT_LABEL} employee #${userId}`,
    details: { userId, isActive, source: "alphaa" },
  });
}

export async function setAlphaaEmployeeEmploymentStatus(
  userId: number,
  employmentStatus: "active" | "on_hold" | "deactivated"
): Promise<void> {
  const parsed = z
    .enum(["active", "on_hold", "deactivated"])
    .safeParse(employmentStatus);
  if (!parsed.success) throw new Error("Invalid status.");
  await setAlphaaEmployeeActive(userId, parsed.data === "active");
}

export async function deleteAlphaaEmployee(userId: number): Promise<void> {
  if (!Number.isFinite(userId)) throw new Error("Invalid user.");
  const { adminId } = await requireAdmin(userId, "canDelete");
  if (userId === adminId) {
    throw new Error("You cannot delete your own account.");
  }
  try {
    await deleteAlphaaEmployeeRow(userId);
  } catch (error) {
    throw new Error(publicAdminMutationError(error));
  }
  revalidateAlphaaEmployee();
  await logOrbitAction({
    action: "delete",
    resource: "employee",
    summary: `Deleted ${MAIN_PROJECT_LABEL} employee #${userId}`,
    details: { userId, source: "alphaa" },
  });
}
