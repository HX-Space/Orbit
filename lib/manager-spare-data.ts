import {
  fetchAdminSpareAccounts,
  fetchAdminSpareMarkHolders,
} from "@/lib/admin-accounts-data";
import { spareAccountsForCountries, spareMarkHoldersForCountries } from "@/lib/admin-spare";
import { fetchManagerCountries, fetchManagerRegion } from "@/lib/manager-data";
import { fetchManagerPermissions } from "@/lib/manager-permissions";
import { sameProject } from "@/lib/project-region-sql";

/**
 * A Country Manager's spare accounts and handlers: their project and countries
 * only (Palestine / Sudan / Somalia are in two projects). Null without access.
 */
export async function fetchManagerSpareData(managerId: number) {
  const [countries, managerRegion, permissions] = await Promise.all([
    fetchManagerCountries(managerId),
    fetchManagerRegion(managerId),
    fetchManagerPermissions(managerId),
  ]);
  if (!permissions.spare.canRead) return null;
  const [accounts, holders] = await Promise.all([
    fetchAdminSpareAccounts(),
    fetchAdminSpareMarkHolders(),
  ]);
  const inManagerProject = (item: { source: string; region: string | null }) =>
    sameProject(item.source === "alphaa" ? "Alphaa" : item.region, managerRegion);
  return {
    accounts: spareAccountsForCountries(accounts.filter(inManagerProject), countries),
    holders: spareMarkHoldersForCountries(holders.filter(inManagerProject), countries),
  };
}
