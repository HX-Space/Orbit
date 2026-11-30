import { query } from "@/lib/db";
import {
  TEMP_USER_SLICES,
  accountInSliceSql,
  homeSliceSql,
} from "@/lib/shared-employee-sql";
import {
  TEMP_USER_COUNTRY,
  tempUserCountryInList,
} from "@/lib/temp-country-sql";

/** How many X / Instagram / TikTok accounts are Umbrella (the rest are Personal). */
export type TempUmbrellaSplit = {
  xUmbrella?: number;
  instagramUmbrella?: number;
  tiktokUmbrella?: number;
};

export type TempCountryActuals = TempUmbrellaSplit & {
  employees: number;
  x: number;
  facebookPersonal: number;
  facebookUmbrella: number;
  instagram: number;
  tiktok: number;
};

const UMBRELLA_SPLIT_SQL = `,
         COUNT(a.id) FILTER (WHERE a.platform = 'x' AND a.account_scope = 'umbrella')::text AS x_umbrella,
         COUNT(a.id) FILTER (WHERE a.platform = 'instagram' AND a.account_scope = 'umbrella')::text AS instagram_umbrella,
         COUNT(a.id) FILTER (WHERE a.platform = 'tiktok' AND a.account_scope = 'umbrella')::text AS tiktok_umbrella`;

type UmbrellaSplitRow = { x_umbrella: string; instagram_umbrella: string; tiktok_umbrella: string };

function umbrellaSplit(row: UmbrellaSplitRow): TempUmbrellaSplit {
  return {
    xUmbrella: Number(row.x_umbrella),
    instagramUmbrella: Number(row.instagram_umbrella),
    tiktokUmbrella: Number(row.tiktok_umbrella),
  };
}

export type TempHolderTargets = {
  x: number;
  facebookPersonal: number;
  facebookUmbrella: number;
  instagram: number;
  tiktok: number;
};

export type TempHolderActuals = TempUmbrellaSplit & {
  id: number;
  fullName: string;
  email: string;
  country: string;
  x: number;
  facebookPersonal: number;
  facebookUmbrella: number;
  instagram: number;
  tiktok: number;
  targets: TempHolderTargets;
};

export type TempCoverageRegionScope =
  | "Africa"
  | "Europe"
  | "AfricaAndEurope"
  /** @deprecated Use Europe */
  | "Balkan"
  /** @deprecated Use AfricaAndEurope */
  | "AfricaAndBalkan";

export function tempRegionClause(scope: TempCoverageRegionScope | undefined) {
  if (scope === "Africa") {
    return ` AND LOWER(TRIM(u.region)) = 'africa'`;
  }
  if (scope === "Europe" || scope === "Balkan") {
    return ` AND LOWER(TRIM(u.region)) IN ('europe', 'balkan')`;
  }
  if (scope === "AfricaAndEurope" || scope === "AfricaAndBalkan") {
    return ` AND LOWER(TRIM(u.region)) IN ('africa', 'europe', 'balkan')`;
  }
  return "";
}

/**
 * Africa / Europe / Overview / custom project tabs — temp_users + temp_social_media_accounts only.
 * Never reads legacy users or social_media_accounts.
 */
export async function fetchTempCountryCoverage(
  countries: string[] | null,
  options?: {
    regionScope?: TempCoverageRegionScope;
    /** Exact temp_users.region for a strategy project tab (e.g. Asia). */
    projectRegion?: string;
  }
) {
  const sqlParams: unknown[] = [];
  let regionClause = "";
  const projectRegion = options?.projectRegion?.trim();
  if (projectRegion) {
    sqlParams.push(projectRegion.toLowerCase());
    regionClause = ` AND LOWER(TRIM(u.region)) = $${sqlParams.length}`;
  } else {
    regionClause = tempRegionClause(options?.regionScope);
  }

  let sqlCountryClause = "";
  let countryParamIndex: number | null = null;
  if (countries !== null) {
    sqlParams.push(countries);
    countryParamIndex = sqlParams.length;
    sqlCountryClause = ` AND ${tempUserCountryInList(countryParamIndex)}`;
  }

  const [countryRows, holderRows, onHoldRow, spareRow] = await Promise.all([
    query<{
      country: string;
      employees: string;
      x: string;
      facebook_personal: string;
      facebook_umbrella: string;
      instagram: string;
      tiktok: string;
    } & UmbrellaSplitRow>(
      `SELECT
         ${TEMP_USER_COUNTRY} AS country,
         -- Shared employees count as a person in their home project only.
         COUNT(DISTINCT u.id) FILTER (WHERE ${homeSliceSql("u")})::text AS employees,
         COUNT(a.id) FILTER (WHERE a.platform = 'x')::text AS x,
         COUNT(a.id) FILTER (WHERE a.platform = 'facebook_personal')::text AS facebook_personal,
         COUNT(a.id) FILTER (WHERE a.platform = 'facebook_umbrella')::text AS facebook_umbrella,
         COUNT(a.id) FILTER (WHERE a.platform = 'instagram')::text AS instagram,
         COUNT(a.id) FILTER (WHERE a.platform = 'tiktok')::text AS tiktok${UMBRELLA_SPLIT_SQL}
       FROM ${TEMP_USER_SLICES} u
       LEFT JOIN temp_social_media_accounts a
         ON a.user_id = u.id
        AND ${accountInSliceSql("a", "u")}
        AND a.status = 'active'
        AND a.is_spare = FALSE
      WHERE LOWER(u.role) = 'employee'
        AND u.is_active = TRUE${regionClause}${sqlCountryClause}
      GROUP BY ${TEMP_USER_COUNTRY}`,
      sqlParams
    ),
    query<{
      id: number;
      full_name: string;
      email: string;
      country: string;
      x: string;
      facebook_personal: string;
      facebook_umbrella: string;
      instagram: string;
      tiktok: string;
      target_x_count: number;
      target_facebook_personal_count: number;
      target_facebook_umbrella_count: number;
      target_instagram_count: number;
      target_tiktok_count: number;
    } & UmbrellaSplitRow>(
      `SELECT
         u.id,
         u.full_name,
         u.email,
         ${TEMP_USER_COUNTRY} AS country,
         COUNT(a.id) FILTER (WHERE a.platform = 'x')::text AS x,
         COUNT(a.id) FILTER (WHERE a.platform = 'facebook_personal')::text AS facebook_personal,
         COUNT(a.id) FILTER (WHERE a.platform = 'facebook_umbrella')::text AS facebook_umbrella,
         COUNT(a.id) FILTER (WHERE a.platform = 'instagram')::text AS instagram,
         COUNT(a.id) FILTER (WHERE a.platform = 'tiktok')::text AS tiktok${UMBRELLA_SPLIT_SQL},
         u.target_x_count,
         u.target_facebook_personal_count,
         u.target_facebook_umbrella_count,
         u.target_instagram_count,
         u.target_tiktok_count
       FROM ${TEMP_USER_SLICES} u
       LEFT JOIN temp_social_media_accounts a
         ON a.user_id = u.id
        AND ${accountInSliceSql("a", "u")}
        AND a.status = 'active'
        AND a.is_spare = FALSE
      WHERE LOWER(u.role) = 'employee'
        AND u.is_active = TRUE${regionClause}${sqlCountryClause}
      GROUP BY u.id, u.region, u.full_name, u.email, ${TEMP_USER_COUNTRY},
               u.target_x_count, u.target_facebook_personal_count,
               u.target_facebook_umbrella_count, u.target_instagram_count,
               u.target_tiktok_count
      ORDER BY u.full_name ASC, u.id ASC`,
      sqlParams
    ),
    query<{ on_hold: string }>(
      countryParamIndex === null
        ? `SELECT COUNT(*)::text AS on_hold
             FROM temp_users u
            WHERE employment_status = 'on_hold'
              AND LOWER(u.role) = 'employee'${regionClause}`
        : `SELECT COUNT(*)::text AS on_hold
             FROM temp_users u
            WHERE employment_status = 'on_hold'
              AND LOWER(u.role) = 'employee'${regionClause}
              AND ${tempUserCountryInList(countryParamIndex)}`,
      sqlParams
    ),
    query<{ spare: string }>(
      countryParamIndex === null
        ? `SELECT COUNT(a.id)::text AS spare
             FROM temp_social_media_accounts a
             INNER JOIN ${TEMP_USER_SLICES} u
               ON u.id = a.user_id AND ${accountInSliceSql("a", "u")}
            WHERE a.is_spare = TRUE
              AND a.status = 'active'
              AND LOWER(u.role) = 'employee'
              AND u.is_active = TRUE${regionClause}`
        : `SELECT COUNT(a.id)::text AS spare
             FROM temp_social_media_accounts a
             INNER JOIN ${TEMP_USER_SLICES} u
               ON u.id = a.user_id AND ${accountInSliceSql("a", "u")}
            WHERE a.is_spare = TRUE
              AND a.status = 'active'
              AND LOWER(u.role) = 'employee'
              AND u.is_active = TRUE${regionClause}
              AND ${tempUserCountryInList(countryParamIndex)}`,
      sqlParams
    ),
  ]);

  const actualByCountry = new Map<string, TempCountryActuals>();
  for (const row of countryRows) {
    const country = row.country.trim() || "Unassigned";
    actualByCountry.set(country, {
      employees: Number(row.employees),
      x: Number(row.x),
      facebookPersonal: Number(row.facebook_personal),
      facebookUmbrella: Number(row.facebook_umbrella),
      instagram: Number(row.instagram),
      tiktok: Number(row.tiktok),
      ...umbrellaSplit(row),
    });
  }

  const holdersByCountry = new Map<string, TempHolderActuals[]>();
  for (const row of holderRows) {
    const country = row.country.trim() || "Unassigned";
    const list = holdersByCountry.get(country) ?? [];
    list.push({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      country,
      x: Number(row.x),
      facebookPersonal: Number(row.facebook_personal),
      facebookUmbrella: Number(row.facebook_umbrella),
      instagram: Number(row.instagram),
      tiktok: Number(row.tiktok),
      ...umbrellaSplit(row),
      targets: {
        x: Number(row.target_x_count),
        facebookPersonal: Number(row.target_facebook_personal_count),
        facebookUmbrella: Number(row.target_facebook_umbrella_count),
        instagram: Number(row.target_instagram_count),
        tiktok: Number(row.target_tiktok_count),
      },
    });
    holdersByCountry.set(country, list);
  }

  return {
    actualByCountry,
    holdersByCountry,
    onHoldCount: Number(onHoldRow[0]?.on_hold ?? 0),
    spareCount: Number(spareRow[0]?.spare ?? 0),
  };
}
