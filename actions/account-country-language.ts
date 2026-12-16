"use server";

import { auth } from "@/auth";
import { queryOne } from "@/lib/db";
import { fetchStrategySheetValues, languageKey } from "@/lib/admin-sheets-export-data";
import {
  COUNTRY_SHEET_LANGUAGE,
  sheetCountryName,
  sheetLanguage1,
} from "@/lib/sheets-country-config";
import { normalizeSheetLanguage } from "@/lib/sheets-validation-values";

/**
 * The language the Sheets sync sends when Language 1 / 2 is left empty, so the
 * account form can show it (e.g. "Persian") instead of "Country's language".
 * Same rules as the sync: Strategy language, else the country list,
 * else Arabic (Main) or the holder's language / English (other projects).
 */
export async function accountCountryLanguage(
  holderId: number,
  accountId?: number | null
): Promise<string | null> {
  const session = await auth();
  if (!session?.user) return null;
  const row = await queryOne<{ region: string | null; country: string | null; language: string | null }>(
    `SELECT COALESCE(NULLIF(TRIM(a.assigned_region), ''), u.region) AS region,
            COALESCE(NULLIF(TRIM(a.assigned_country), ''), u.country) AS country,
            u.language
       FROM temp_users u
       LEFT JOIN temp_social_media_accounts a ON a.id = $2 AND a.user_id = u.id
      WHERE u.id = $1`,
    [holderId, accountId ?? null]
  );
  if (!row) return null;
  const isMain = (row.region ?? "").trim().toLowerCase() === "alphaa";
  const { languages } = await fetchStrategySheetValues();
  const plan = languages.get(languageKey(isMain ? "Alphaa" : row.region, row.country))?.trim();
  if (!isMain) return sheetLanguage1(row.country, row.language, plan);
  if (plan) return normalizeSheetLanguage(plan) || plan;
  const name = sheetCountryName(row.country);
  return COUNTRY_SHEET_LANGUAGE[name as keyof typeof COUNTRY_SHEET_LANGUAGE] ?? "Arabic";
}
