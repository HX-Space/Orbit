import { queryOne } from "@/lib/db";
import type { StrategyLastSync } from "@/types/strategy";

type TabRows = { tab?: unknown; rows?: unknown; countries?: unknown; extras?: unknown };

/**
 * Rows the last Google Sheets sync wrote to one tab (total and per country),
 * read from that sync's Activity entry. Null before the first sync that recorded them.
 */
export async function fetchStrategyLastSync(tab: string | undefined): Promise<StrategyLastSync | null> {
  if (!tab) return null;
  try {
    const last = await queryOne<{ created_at: Date | string; details: { tabRows?: TabRows[] } | null }>(
      `SELECT created_at, details
         FROM temp_action_logs
        WHERE action = 'sync' AND resource = 'sheets'
        ORDER BY created_at DESC, id DESC
        LIMIT 1`
    );
    if (!last) return null;
    const at = new Date(last.created_at).toISOString();
    const entry = (last.details?.tabRows ?? []).find(
      (item) => typeof item?.tab === "string" && item.tab.trim().toLowerCase() === tab.trim().toLowerCase()
    );
    if (!entry) return { at, tab, rows: null, countries: {}, extras: {} };
    return {
      at,
      tab,
      rows: Number(entry.rows) || 0,
      countries: countsByCountry(entry.countries),
      extras: countsByCountry(entry.extras),
    };
  } catch (error) {
    console.error("fetchStrategyLastSync failed", error);
    return null;
  }
}

function countsByCountry(value: unknown): Record<string, number> {
  const counts: Record<string, number> = {};
  if (value && typeof value === "object") {
    for (const [country, n] of Object.entries(value as Record<string, unknown>)) {
      if (Number.isFinite(Number(n))) counts[country] = Number(n);
    }
  }
  return counts;
}
