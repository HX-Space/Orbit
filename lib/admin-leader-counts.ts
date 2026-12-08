import { query } from "@/lib/db";
import { regionFromStrategyProjectSlug } from "@/lib/employee-create-projects";
import { fetchEmployeeCreateProjectOptions } from "@/lib/employee-create-projects-data";
import { regionKeySql } from "@/lib/project-region-sql";
import { adminRegionSlug } from "@/lib/region-config";
import type { AdminLeaderCounts, AdminRegion } from "@/types/admin";

/** People who can still sign in (same rule as login). */
const ACTIVE = `u.is_active = TRUE AND u.employment_status <> 'deactivated'`;

function regionKey(value: string) {
  const key = value.trim().toLowerCase();
  if (key === "balkan") return "europe";
  if (key === "main") return "alphaa";
  return key;
}

/**
 * Country Managers and Operation Managers for an Overview tab.
 * All regions: everyone. A project tab: CMs saved in that project, OPs who cover it.
 * `countries` (Operation Manager viewers): only CMs in those countries.
 */
export async function fetchAdminLeaderCounts(
  region: AdminRegion,
  countries?: string[]
): Promise<AdminLeaderCounts> {
  const allRegions = region === "Overview";
  const slug = allRegions ? "" : adminRegionSlug(region).toLowerCase();
  const projectRegion = allRegions
    ? ""
    : regionKey(
        regionFromStrategyProjectSlug(slug, await fetchEmployeeCreateProjectOptions()) || slug
      );

  const cmParams: unknown[] = [];
  let cmWhere = `LOWER(u.role) = 'manager' AND ${ACTIVE}`;
  if (!allRegions) {
    cmParams.push(projectRegion);
    // Old rows may say Main for the Main project.
    cmWhere += ` AND (CASE WHEN ${regionKeySql("u.region")} = 'main' THEN 'alphaa'
                           ELSE ${regionKeySql("u.region")} END) = $${cmParams.length}`;
  }
  if (countries) {
    cmParams.push(countries);
    cmWhere += ` AND (u.country = ANY($${cmParams.length}::text[])
                      OR EXISTS (SELECT 1 FROM temp_manager_countries mc
                                  WHERE mc.user_id = u.id
                                    AND mc.country = ANY($${cmParams.length}::text[])))`;
  }

  const opCount = async (withProjectColumn: boolean) => {
    if (allRegions) {
      return query<{ n: string }>(
        `SELECT COUNT(*)::text AS n FROM temp_users u WHERE LOWER(u.role) = 'op' AND ${ACTIVE}`
      );
    }
    const extra = withProjectColumn
      ? ` OR EXISTS (SELECT 1 FROM temp_op_countries oc
                      WHERE oc.user_id = u.id AND LOWER(TRIM(oc.project_slug)) = $1)`
      : "";
    return query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM temp_users u
        WHERE LOWER(u.role) = 'op' AND ${ACTIVE}
          AND (LOWER(TRIM(COALESCE(u.op_project_slug, ''))) = $1${extra})`,
      [slug]
    );
  };

  const [cms, ops] = await Promise.all([
    query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM temp_users u WHERE ${cmWhere}`,
      cmParams
    ),
    opCount(true).catch((error) => {
      // Before migration 0029 temp_op_countries has no project_slug.
      if ((error as { code?: string }).code !== "42703") throw error;
      return opCount(false);
    }),
  ]);

  return {
    countryManagers: Number(cms[0]?.n ?? 0),
    operationManagers: Number(ops[0]?.n ?? 0),
  };
}
