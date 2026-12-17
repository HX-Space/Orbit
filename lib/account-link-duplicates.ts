import { query } from "@/lib/db";
import { accountUrlKey } from "@/lib/setup-validation";
import type { Platform } from "@/lib/platform-config";

/**
 * Links already saved in Orbit (every project, every person, every status).
 * Same matching as the in-sheet "Same URL used twice" check, so http/www,
 * trailing slashes and extra link parts don't hide a duplicate.
 */

/** Accounts that don't count: the one being edited, or the ones an import replaces. */
export type SavedLinkExclusion = {
  accountId?: number;
  /** A holder's accounts in one place (home = no assignment). */
  holderPlace?: { userId: number; region: string | null; country: string | null };
};

type SavedLinkRow = {
  id: number;
  platform: string;
  account_url: string;
  user_id: number;
  assigned_region: string | null;
  assigned_country: string | null;
  holder_name: string;
  country: string | null;
};

function excluded(row: SavedLinkRow, exclude: SavedLinkExclusion) {
  if (exclude.accountId !== undefined && row.id === exclude.accountId) return true;
  const place = exclude.holderPlace;
  if (!place || row.user_id !== place.userId) return false;
  const same = (a: string | null, b: string | null) =>
    (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
  return same(row.assigned_region, place.region) && same(row.assigned_country, place.country);
}

export function savedLinkMessage(owner: { holderName: string; country: string | null }) {
  return `This link is already saved in Orbit on ${owner.holderName}${
    owner.country ? ` (${owner.country})` : ""
  }. Use a different account.`;
}

/** For each given link that is already saved, who has it (keyed like accountUrlKey). */
export async function findSavedLinks(
  links: { platform: string; url: string }[],
  exclude: SavedLinkExclusion = {}
): Promise<Map<string, { holderName: string; country: string | null }>> {
  const wanted = new Set(
    links
      .filter((link) => link.platform && link.url.trim())
      .map((link) => accountUrlKey(link.platform as Platform, link.url))
  );
  const found = new Map<string, { holderName: string; country: string | null }>();
  if (!wanted.size) return found;
  const platforms = [...new Set(links.map((link) => link.platform).filter(Boolean))];
  const rows = await query<SavedLinkRow>(
    `SELECT a.id, a.platform, a.account_url, a.user_id,
            a.assigned_region, a.assigned_country,
            u.full_name AS holder_name,
            COALESCE(NULLIF(TRIM(a.assigned_country), ''), u.country) AS country
       FROM temp_social_media_accounts a
       JOIN temp_users u ON u.id = a.user_id
      WHERE a.platform = ANY($1::text[])
        AND COALESCE(TRIM(a.account_url), '') <> ''`,
    [platforms]
  );
  for (const row of rows) {
    if (excluded(row, exclude)) continue;
    const key = accountUrlKey(row.platform as Platform, row.account_url);
    if (wanted.has(key) && !found.has(key)) {
      found.set(key, { holderName: row.holder_name, country: row.country });
    }
  }
  return found;
}

/** One account being added or edited: an error when its link is already saved. */
export async function savedLinkError(
  platform: string,
  url: string | null | undefined,
  exclude: SavedLinkExclusion = {}
): Promise<string | null> {
  if (!platform || !url?.trim()) return null;
  // An edit that keeps the account's link isn't blocked by an older duplicate
  // (the weekly data check reports those); only a changed link is checked.
  if (exclude.accountId !== undefined) {
    const current = await query<{ platform: string; account_url: string | null }>(
      `SELECT platform, account_url FROM temp_social_media_accounts WHERE id = $1`,
      [exclude.accountId]
    );
    const before = current[0];
    if (
      before?.account_url?.trim() &&
      accountUrlKey(before.platform as Platform, before.account_url) ===
        accountUrlKey(platform as Platform, url)
    ) {
      return null;
    }
  }
  const found = await findSavedLinks([{ platform, url }], exclude);
  const owner = found.values().next().value;
  return owner ? savedLinkMessage(owner) : null;
}
