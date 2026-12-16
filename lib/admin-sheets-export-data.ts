import { TEMP_USER_SLICES, accountInSliceSql, sliceRoleSql } from "@/lib/shared-employee-sql";
import { query } from "@/lib/db";
import { ALPHAA_REGION_WHERE } from "@/lib/alphaa-platform-sql";
import { fetchEmployeeCreateProjectOptions } from "@/lib/employee-create-projects-data";
import { projectRegionValue } from "@/lib/employee-create-projects";
import { fetchStrategyProjects } from "@/lib/strategy-projects-data";
import { splitAccountsBySheetsTab } from "@/lib/sheets-export-region";
import { sheetCountryName } from "@/lib/sheets-country-config";
import { platformTotal, scopeCount, targetsGrandTotal } from "@/lib/strategy-platforms";
import type { StrategyPlatformKey, StrategyScopeCounts } from "@/types/strategy";
import type { Platform } from "@/lib/platform-config";
import type { AccountScope } from "@/types/db";
import type { SheetsExportAccountRow } from "@/types/admin";

type SheetsExportQueryRow = {
  account_id: number;
  user_id: number;
  region: string | null;
  country: string | null;
  language: string | null;
  handler_name: string;
  platform: Platform;
  account_name: string;
  account_handle: string | null;
  account_url: string | null;
  category: string | null;
  account_scope: AccountScope;
  username: string | null;
  account_email: string | null;
  account_password: string | null;
  mobile_number: string | null;
  status: SheetsExportAccountRow["status"];
  account_language1: string | null;
  account_language2: string | null;
};

export function languageKey(region: string | null, country: string | null) {
  return `${region?.trim().toLowerCase() ?? ""}|${country?.trim().toLowerCase() ?? ""}`;
}

/**
 * From Strategy: each project country's language and planned account total
 * (keyed by people region + country) and each project's region (keyed by people region).
 */
export async function fetchStrategySheetValues() {
  const languages = new Map<string, string>();
  const regions = new Map<string, string>();
  const totals = new Map<string, number>();
  const targets = new Map<string, StrategyScopeCounts>();
  try {
    for (const project of await fetchStrategyProjects()) {
      const region = projectRegionValue(project.slug, project.name);
      const projectRegion = project.region?.trim();
      if (projectRegion) regions.set(region.toLowerCase(), projectRegion);
      for (const country of project.subProjects) {
        const language = country.language?.trim();
        if (language) languages.set(languageKey(region, country.name), language);
        const total = targetsGrandTotal(country.projectTargets);
        if (total > 0) {
          totals.set(languageKey(region, country.name), total);
          targets.set(languageKey(region, country.name), country.projectTargets);
        }
      }
    }
  } catch (error) {
    // Without Strategy values the sheet keeps the old language / tab-name region.
    console.error("Strategy values for sheets failed", error);
  }
  return { languages, regions, totals, targets };
}

/**
 * The Overview table's slots for one account platform: X (every scope),
 * Facebook personal, Facebook umbrella (+ native), Instagram, TikTok, and
 * each Main extra platform. Same buckets as adminCountryPlanFromTargets.
 */
function platformSlots(targets: StrategyScopeCounts, platform: string): number {
  if (platform === "x") return platformTotal(targets, "twitter");
  if (platform === "facebook_personal") return scopeCount(targets, "facebook", "personal");
  if (platform === "facebook_umbrella")
    return scopeCount(targets, "facebook", "umbrella") + scopeCount(targets, "facebook", "native");
  return platformTotal(targets, platform as StrategyPlatformKey);
}

/**
 * Cap each country to its Strategy plan, platform by platform, like the
 * Overview table's Total: a platform sends at most its own target (Active
 * accounts first, then the oldest). Countries without a plan are sent whole.
 * Kept rows keep their order; the rest are counted as extra (kept in Orbit,
 * not sent), by Orbit country name.
 */
export function capRowsToPlan<
  T extends {
    account_id: number;
    region: string | null;
    country: string | null;
    platform: string;
    status: string;
  },
>(rows: T[], targets: Map<string, StrategyScopeCounts>): { kept: T[]; extras: Record<string, number> } {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const place = languageKey(row.region, row.country);
    if (!targets.has(place)) continue;
    const key = `${place}|${row.platform}`;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  const dropped = new Set<T>();
  const extras: Record<string, number> = {};
  for (const list of groups.values()) {
    const first = list[0];
    const cap = platformSlots(targets.get(languageKey(first.region, first.country))!, first.platform);
    if (list.length <= cap) continue;
    const ranked = [...list].sort(
      (a, b) =>
        Number(b.status === "active") - Number(a.status === "active") ||
        a.account_id - b.account_id
    );
    for (const row of ranked.slice(cap)) dropped.add(row);
    const country = first.country?.trim() || "No country";
    extras[country] = (extras[country] ?? 0) + list.length - cap;
  }
  return { kept: rows.filter((row) => !dropped.has(row)), extras };
}

function mapRow(row: SheetsExportQueryRow): SheetsExportAccountRow {
  return {
    region: row.region,
    country: row.country,
    language: row.language,
    handler_name: row.handler_name,
    platform: row.platform,
    account_name: row.account_name,
    account_handle: row.account_handle,
    account_url: row.account_url,
    category: row.category,
    account_scope: row.account_scope,
    username: row.username,
    account_email: row.account_email,
    account_password: row.account_password,
    mobile_number: row.mobile_number,
    status: row.status,
    account_language1: row.account_language1,
    account_language2: row.account_language2,
  };
}

const SHEETS_EXPORT_QUERY = `
  SELECT
      sma.id AS account_id,
      u.id AS user_id,
      u.region,
      u.country,
      u.language,
      u.full_name AS handler_name,
      sma.platform,
      sma.account_name,
      sma.account_handle,
      sma.account_url,
      sma.category,
      sma.account_scope,
      sma.username,
      sma.account_email,
      sma.account_password,
      sma.mobile_number,
      sma.status,
      sma.language1 AS account_language1,
      sma.language2 AS account_language2
    FROM temp_social_media_accounts sma
    INNER JOIN ${TEMP_USER_SLICES} u
      ON u.id = sma.user_id AND ${accountInSliceSql("sma", "u")}
    WHERE ${sliceRoleSql("u")}
      AND u.is_active = TRUE
      AND sma.is_spare = FALSE
      -- Main (ALPHAA) holders go to the Main tab only (own export).
      AND NOT ${ALPHAA_REGION_WHERE}
`;

const SHEETS_EXPORT_ORDER = `
  ORDER BY u.country ASC NULLS LAST,
           u.full_name ASC,
           u.id ASC,
           CASE sma.platform
             WHEN 'facebook_personal' THEN 1
             WHEN 'facebook_umbrella' THEN 2
             WHEN 'x' THEN 3
             WHEN 'instagram' THEN 4
             WHEN 'tiktok' THEN 5
             ELSE 6
           END,
           sma.id ASC
`;

/**
 * Africa / Europe / Asia strategy export, one list per tab. Each account goes
 * to its holder's project tab (never by country); Strategy-created projects
 * join their parent tab. Each country is cut to its Strategy plan, platform by
 * platform (capRowsToPlan);
 * the accounts over it are returned as extras, by tab and country.
 */
export async function fetchAccountsForSheetsExport(): Promise<{
  Africa: SheetsExportAccountRow[];
  Europe: SheetsExportAccountRow[];
  Asia: SheetsExportAccountRow[];
  /** Projects with a tab of their own, by project name (e.g. US). */
  custom: Record<string, SheetsExportAccountRow[]>;
  /** Accounts over the plan, not sent: by tab (built-in name or project name), then country. */
  extras: Record<string, Record<string, number>>;
  skipped: number;
}> {
  const [rows, projects, strategy] = await Promise.all([
    query<SheetsExportQueryRow>(`${SHEETS_EXPORT_QUERY}${SHEETS_EXPORT_ORDER}`),
    fetchEmployeeCreateProjectOptions(),
    fetchStrategySheetValues(),
  ]);
  const mapSheetsExportRow = (row: SheetsExportQueryRow): SheetsExportAccountRow => ({
    ...mapRow(row),
    plan_language: strategy.languages.get(languageKey(row.region, row.country)) ?? null,
    plan_region: strategy.regions.get(row.region?.trim().toLowerCase() ?? "") ?? null,
  });
  const tabs = splitAccountsBySheetsTab(rows, projects);
  const extras: Record<string, Record<string, number>> = {};
  const toSheet = (name: string, list: SheetsExportQueryRow[]) => {
    const capped = capRowsToPlan(list, strategy.targets);
    if (Object.keys(capped.extras).length > 0) extras[name] = capped.extras;
    return groupInternalCountries(capped.kept).map(mapSheetsExportRow);
  };
  return {
    Africa: toSheet("Africa", tabs.Africa),
    Europe: toSheet("Europe", tabs.Europe),
    Asia: toSheet("Asia", tabs.Asia),
    custom: Object.fromEntries(
      Object.entries(tabs.custom).map(([name, list]) => [name, toSheet(name, list)])
    ),
    extras,
    skipped: tabs.skipped.length,
  };
}

/**
 * The sheet shows Orbit's internal "Moldova 2" as Moldova (sheetCountryName),
 * so its rows go right after Moldova's; every other row keeps its order.
 */
function groupInternalCountries<T extends { country: string | null }>(rows: T[]): T[] {
  const sheetName = (row: T) => sheetCountryName(row.country?.trim() ?? "");
  const moved = rows.filter((row) => sheetName(row) !== (row.country?.trim() ?? ""));
  if (moved.length === 0) return rows;
  const out = rows.filter((row) => !moved.includes(row));
  for (const row of moved) {
    const name = sheetName(row);
    let at = -1;
    out.forEach((item, index) => {
      if (sheetName(item) === name) at = index;
    });
    // After the real country's last row (or where it sorts, if it has none).
    if (at < 0) at = out.findIndex((item) => sheetName(item).localeCompare(name) > 0) - 1;
    out.splice(at < -1 ? out.length : at + 1, 0, row);
  }
  return out;
}
