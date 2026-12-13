import { query } from "@/lib/db";
import { managerEmployeeScopeSql } from "@/lib/manager-employee-scope";
import { TEMP_USER_SLICES } from "@/lib/shared-employee-sql";
import { regionFromStrategyProjectSlug } from "@/lib/employee-create-projects";
import { fetchEmployeeCreateProjectOptions } from "@/lib/employee-create-projects-data";
import { MAIN_PROJECT_LABEL } from "@/lib/project-labels";
import { regionKeySql } from "@/lib/project-region-sql";
import { adminRegionSlug } from "@/lib/region-config";
import type {
  AdminLeaderPerson,
  AdminLeaders,
  AdminRegion,
  EmployeeCreateProjectOption,
} from "@/types/admin";

/** People who can still sign in (same rule as login). */
const ACTIVE = `u.is_active = TRUE AND u.employment_status <> 'deactivated'`;
/** Same rule for the people reporting to them. */
const TEAM_ACTIVE = `t.is_active = TRUE AND t.employment_status <> 'deactivated'`;

/** A Country Manager's team: same rule as their own page (manager-data). */
const CM_TEAM_SCOPE = managerEmployeeScopeSql(
  "t",
  "u.id",
  "ARRAY(SELECT mc.country FROM temp_manager_countries mc WHERE mc.user_id = u.id)"
);

function regionKey(value: string | null | undefined) {
  const key = (value ?? "").trim().toLowerCase();
  if (key === "balkan") return "europe";
  if (key === "main") return "alphaa";
  return key;
}

type LeaderRow = {
  id: number;
  full_name: string;
  email: string;
  employment_status: string;
  team: string;
};

type CmRow = LeaderRow & {
  region: string | null;
  country: string | null;
  countries: string[] | null;
};

type OpRow = LeaderRow & { op_project_slug: string | null };

/** Project name for a saved temp_users.region (Main for Alphaa). */
function projectNameForRegion(
  region: string | null,
  catalog: EmployeeCreateProjectOption[]
): string {
  const key = regionKey(region);
  if (!key) return "—";
  if (key === "alphaa") return MAIN_PROJECT_LABEL;
  return catalog.find((project) => regionKey(project.region) === key)?.name ?? region!.trim();
}

function projectNameForSlug(slug: string, catalog: EmployeeCreateProjectOption[]): string {
  if (slug === "alphaa") return MAIN_PROJECT_LABEL;
  return catalog.find((project) => project.slug === slug)?.name ?? slug;
}

function person(
  row: LeaderRow,
  places: AdminLeaderPerson["places"]
): AdminLeaderPerson {
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    onHold: row.employment_status === "on_hold",
    places,
    team: Number(row.team),
  };
}

/** Each OP's (project, country) rows; older databases have no project column. */
async function opCountryRows(ids: number[]) {
  if (ids.length === 0) return [];
  try {
    return await query<{ user_id: number; project_slug: string | null; country: string }>(
      `SELECT user_id, project_slug, country FROM temp_op_countries
        WHERE user_id = ANY($1::int[]) ORDER BY country ASC`,
      [ids]
    );
  } catch (error) {
    // Before migration 0029 temp_op_countries has no project_slug.
    if ((error as { code?: string }).code !== "42703") throw error;
    return (
      await query<{ user_id: number; country: string }>(
        `SELECT user_id, country FROM temp_op_countries
          WHERE user_id = ANY($1::int[]) ORDER BY country ASC`,
        [ids]
      )
    ).map((row) => ({ ...row, project_slug: null }));
  }
}

/**
 * Country Managers and Operation Managers for an Overview tab.
 * All regions: everyone. A project tab: CMs saved in that project, OPs who cover it.
 * `countries` (Operation Manager viewers): only CMs in those countries.
 */
export async function fetchAdminLeaders(
  region: AdminRegion,
  countries?: string[]
): Promise<AdminLeaders> {
  const allRegions = region === "Overview";
  const slug = allRegions ? "" : adminRegionSlug(region).toLowerCase();
  const catalog = await fetchEmployeeCreateProjectOptions();
  const projectRegion = allRegions
    ? ""
    : regionKey(regionFromStrategyProjectSlug(slug, catalog) || slug);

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

  const [cmRows, allOps] = await Promise.all([
    query<CmRow>(
      `SELECT u.id, u.full_name, u.email, u.employment_status, u.region, u.country,
              ARRAY(SELECT mc.country FROM temp_manager_countries mc
                     WHERE mc.user_id = u.id ORDER BY mc.country) AS countries,
              -- Same people the Country Manager sees on their own page.
              (SELECT COUNT(DISTINCT t.id) FROM ${TEMP_USER_SLICES} t
                WHERE ${CM_TEAM_SCOPE})::text AS team
         FROM temp_users u
        WHERE ${cmWhere}
        ORDER BY u.full_name ASC, u.id ASC`,
      cmParams
    ),
    query<OpRow>(
      `SELECT u.id, u.full_name, u.email, u.employment_status, u.op_project_slug,
              -- Country Managers who report to them.
              (SELECT COUNT(*) FROM temp_users t
                WHERE t.op_id = u.id AND LOWER(t.role) = 'manager'
                  AND ${TEAM_ACTIVE})::text AS team
         FROM temp_users u
        WHERE LOWER(u.role) = 'op' AND ${ACTIVE}
        ORDER BY u.full_name ASC, u.id ASC`
    ),
  ]);

  const countryRows = await opCountryRows(allOps.map((op) => op.id));
  const operationManagers: AdminLeaderPerson[] = [];
  for (const op of allOps) {
    const mainSlug = (op.op_project_slug ?? "").trim().toLowerCase();
    // Project slug → countries, the OP's main project first.
    const bySlug = new Map<string, string[]>();
    if (mainSlug) bySlug.set(mainSlug, []);
    for (const row of countryRows) {
      if (row.user_id !== op.id) continue;
      const rowSlug = (row.project_slug ?? "").trim().toLowerCase() || mainSlug;
      if (!rowSlug) continue;
      const list = bySlug.get(rowSlug) ?? [];
      list.push(row.country);
      bySlug.set(rowSlug, list);
    }
    if (!allRegions && !bySlug.has(slug)) continue;
    operationManagers.push(
      person(
        op,
        [...bySlug.entries()].map(([projectSlug, list]) => ({
          project: projectNameForSlug(projectSlug, catalog),
          countries: list,
        }))
      )
    );
  }

  return {
    countryManagers: cmRows.map((cm) =>
      person(cm, [
        {
          project: projectNameForRegion(cm.region, catalog),
          countries: cm.countries?.length ? cm.countries : cm.country ? [cm.country] : [],
        },
      ])
    ),
    operationManagers,
  };
}
