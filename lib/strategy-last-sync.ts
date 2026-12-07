import { queryOne } from "@/lib/db";
import type { StrategyLastSync } from "@/types/strategy";

type TabRows = { tab?: unknown; rows?: unknown; countries?: unknown };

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
    if (!entry) return { at, tab, rows: null, countries: {} };
    const countries: Record<string, number> = {};
    if (entry.countries && typeof entry.countries === "object") {
      for (const [country, n] of Object.entries(entry.countries as Record<string, unknown>)) {
        if (Number.isFinite(Number(n))) countries[country] = Number(n);
      }
    }
    return { at, tab, rows: Number(entry.rows) || 0, countries };
  } catch (error) {
    console.error("fetchStrategyLastSync failed", error);
    return null;
  }
}
