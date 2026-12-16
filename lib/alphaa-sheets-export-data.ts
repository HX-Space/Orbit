import { TEMP_USER_SLICES, accountInSliceSql } from "@/lib/shared-employee-sql";
import { query } from "@/lib/db";
import {
  ALPHAA_LEGACY_COUNTRY,
  ALPHAA_REGION_WHERE,
} from "@/lib/alphaa-platform-sql";
import { regionForCountry } from "@/lib/region-config";
import { capRowsToPlan, fetchStrategySheetValues, languageKey } from "@/lib/admin-sheets-export-data";
import type { AlphaaSheetsExportAccountRow } from "@/types/admin";

type AlphaaSheetsExportQueryRow = {
  account_id: number;
  raw_platform: string;
  region: string | null;
  country: string | null;
  platform: string | null;
  acc_name: string | null;
  acc_bio: string | null;
  acc_url: string | null;
  personal: AlphaaSheetsExportAccountRow["personal"];
  umberlla: AlphaaSheetsExportAccountRow["umberlla"];
  blogs: AlphaaSheetsExportAccountRow["blogs"];
  native: AlphaaSheetsExportAccountRow["native"];
  golden: AlphaaSheetsExportAccountRow["golden"];
  acc_state: string | null;
  language1: string | null;
  language2: string | null;
  handler_name: string | null;
  acc_username: string | null;
  acc_email: string | null;
  acc_password_hash: string | null;
  acc_mobile: string | null;
  direction: string | null;
  rss: string | null;
  dropbox: string | null;
};

function mapAlphaaSheetsExportRow(
  row: AlphaaSheetsExportQueryRow
): AlphaaSheetsExportAccountRow {
  return {
    region: row.region,
    country: row.country,
    platform: row.platform,
    direction: row.direction,
    acc_name: row.acc_name,
    acc_bio: row.acc_bio,
    acc_url: row.acc_url,
    personal: row.personal,
    umberlla: row.umberlla,
    native: row.native,
    blogs: row.blogs,
    golden: row.golden,
    acc_state: row.acc_state,
    language1: row.language1,
    language2: row.language2,
    handler_name: row.handler_name,
    acc_username: row.acc_username,
    acc_email: row.acc_email,
    acc_password_hash: row.acc_password_hash,
    acc_mobile: row.acc_mobile,
    rss: row.rss,
    dropbox: row.dropbox,
  };
}

// Main (ALPHAA) accounts from Orbit tables, shaped like the original ALPHAA sheet:
// x → twitter and facebook_* → facebook so the "Platforms" column reads the same.
const ALPHAA_SHEETS_EXPORT_QUERY = `
  SELECT
      sma.id AS account_id,
      sma.platform AS raw_platform,
      sma.geo_region AS region,
      ${ALPHAA_LEGACY_COUNTRY} AS country,
      CASE
        WHEN sma.platform = 'x' THEN 'twitter'
        WHEN sma.platform IN ('facebook_personal', 'facebook_umbrella') THEN 'facebook'
        ELSE sma.platform
      END AS platform,
      sma.account_name AS acc_name,
      sma.bio AS acc_bio,
      sma.account_url AS acc_url,
      (sma.account_scope = 'personal') AS personal,
      (sma.account_scope = 'umbrella') AS umberlla,
      sma.is_blogs AS blogs,
      sma.is_native AS native,
      sma.is_golden AS golden,
      sma.status AS acc_state,
      sma.language1,
      sma.language2,
      u.full_name AS handler_name,
      sma.username AS acc_username,
      sma.account_email AS acc_email,
      sma.account_password AS acc_password_hash,
      sma.mobile_number AS acc_mobile,
      sma.category AS direction,
      sma.rss,
      sma.dropbox
    FROM temp_social_media_accounts sma
    INNER JOIN ${TEMP_USER_SLICES} u
      ON u.id = sma.user_id AND ${accountInSliceSql("sma", "u")}
    WHERE ${ALPHAA_REGION_WHERE}
      AND sma.is_spare = false
  ORDER BY country ASC NULLS LAST,
           u.full_name ASC NULLS LAST,
           platform ASC,
           sma.id ASC
`;

/**
 * Region for accounts saved without one (added through Orbit's account forms or
 * the project import): what the other Main accounts of that country use, else
 * the country's own project when it is Africa or Europe (Sudan, Somalia → Africa).
 */
export function fillMissingRegions<T extends { region: string | null; country: string | null }>(
  rows: T[]
): T[] {
  const counts = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const region = row.region?.trim();
    const country = row.country?.trim().toLowerCase();
    if (!region || !country) continue;
    const byRegion = counts.get(country) ?? new Map<string, number>();
    byRegion.set(region, (byRegion.get(region) ?? 0) + 1);
    counts.set(country, byRegion);
  }
  const usual = new Map(
    [...counts].map(([country, byRegion]) => [
      country,
      [...byRegion].sort((a, b) => b[1] - a[1])[0]![0],
    ])
  );
  return rows.map((row) => {
    if (row.region?.trim()) return row;
    const country = row.country?.trim() ?? "";
    const project = country ? regionForCountry(country) : null;
    const region =
      usual.get(country.toLowerCase()) ??
      (project === "Africa" || project === "Europe" ? project : null);
    return region ? { ...row, region } : row;
  });
}

/**
 * Loads Main (ALPHAA) accounts from temp_social_media_accounts. Like the other
 * tabs, each Main country is cut to its Strategy plan, platform by platform
 * (Active first, then the oldest); the accounts over it stay in Orbit and are
 * returned as extras.
 */
export async function fetchAlphaaAccountsForSheetsExport(): Promise<{
  accounts: AlphaaSheetsExportAccountRow[];
  /** Accounts over the plan, not sent, by country. */
  extras: Record<string, number>;
}> {
  const [rows, strategy] = await Promise.all([
    query<AlphaaSheetsExportQueryRow>(ALPHAA_SHEETS_EXPORT_QUERY),
    fetchStrategySheetValues(),
  ]);
  // Main's plan is keyed by project "Alphaa"; region here is the geo region.
  const { kept, extras } = capRowsToPlan(
    fillMissingRegions(rows).map((row) => ({
      row,
      account_id: row.account_id,
      region: "Alphaa",
      country: row.country,
      platform: row.raw_platform,
      status: row.acc_state ?? "",
    })),
    strategy.targets
  );
  return {
    accounts: kept.map(({ row }) => ({
      ...mapAlphaaSheetsExportRow(row),
      plan_language: strategy.languages.get(languageKey("Alphaa", row.country)) ?? null,
    })),
    extras,
  };
}
