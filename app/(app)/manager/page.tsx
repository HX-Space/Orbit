import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ManagerHome } from "@/components/manager/ManagerHome";
import { ManagerHomeTable } from "@/components/manager/ManagerHomeTable";
import { fetchAdminCountryCoverage } from "@/lib/admin-country-coverage";
import {
  fetchManagerCountries,
  fetchManagerHomeGroups,
  fetchManagerRegion,
} from "@/lib/manager-data";
import { fetchManagerAccountHealth } from "@/lib/account-health-data";
import { fetchManagerPermissions } from "@/lib/manager-permissions";
import { adminRegionFromSlug } from "@/lib/region-config";
import { homePathForRole } from "@/lib/setup-complete";
import type { Role } from "@/types/db";

export const metadata: Metadata = {
  title: "Team",
};

export default async function ManagerHomePage() {
  const session = await auth();
  if (!session) redirect("/login");

  const role = (session.user.role ?? "employee") as Role;
  if (role !== "manager") redirect(homePathForRole(role));

  const managerId = Number(session.user.id);
  if (!Number.isFinite(managerId)) redirect("/login");

  const [groups, countries, managerRegion, permissions] = await Promise.all([
    fetchManagerHomeGroups(managerId),
    fetchManagerCountries(managerId),
    fetchManagerRegion(managerId),
    fetchManagerPermissions(managerId),
  ]);
  const accountIds = groups.flatMap((group) =>
    group.holders.flatMap((holder) => holder.accounts.map((account) => account.id))
  );
  const [coverage, health] = await Promise.all([
    // Same project only: Palestine / Sudan / Somalia are in two projects.
    fetchAdminCountryCoverage({
      countries,
      region: managerRegion ? adminRegionFromSlug(managerRegion) : undefined,
    }),
    fetchManagerAccountHealth(accountIds),
  ]);

  return (
    <main className="w-full">
      <Suspense fallback={<ManagerHomeTable groups={groups} />}>
        <ManagerHome
          groups={groups}
          permissions={permissions}
          coverage={coverage}
          health={health}
        />
      </Suspense>
    </main>
  );
}
