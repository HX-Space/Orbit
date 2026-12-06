/**
 * Google Sheet tab per Strategy project, set in Strategy (strategy_projects.sheet_tab).
 * Empty = the tab used before: the Vercel env var / default for Africa, Europe,
 * Asia and Main (ALPHAA), or the project's own name for projects created in Strategy.
 * Until migration 0032 has run, everything falls back to those old names.
 */
import { query } from "@/lib/db";
import { fetchEmployeeCreateProjectOptions } from "@/lib/employee-create-projects-data";
import { sheetsTabForProject, type SheetsExportTab } from "@/lib/sheets-export-region";

/** The four built-in tabs; "Alphaa" is Main's ALPHAA tab. */
export type BuiltInSheetTab = SheetsExportTab | "Alphaa";

/** The env var / default name of a built-in tab (unchanged from before). */
export function defaultBuiltInSheetTab(tab: BuiltInSheetTab): string {
  if (tab === "Europe") {
    return (
      process.env.GOOGLE_SHEETS_TAB_EUROPE?.trim() ||
      process.env.GOOGLE_SHEETS_TAB_BALKAN?.trim() ||
      "Europe"
    );
  }
  if (tab === "Alphaa") return process.env.GOOGLE_SHEETS_TAB_ALPHAA?.trim() || "ALPHAA";
  if (tab === "Asia") return process.env.GOOGLE_SHEETS_TAB_ASIA?.trim() || "Asia";
  return process.env.GOOGLE_SHEETS_TAB?.trim() || "Africa";
}

/** Saved tab names by project slug (empty map before migration 0032). */
async function fetchSavedSheetTabs(): Promise<Map<string, string>> {
  try {
    const rows = await query<{ slug: string; sheet_tab: string }>(
      `SELECT slug, TRIM(sheet_tab) AS sheet_tab
         FROM strategy_projects
        WHERE parent_id IS NULL AND COALESCE(TRIM(sheet_tab), '') <> ''`
    );
    return new Map(rows.map((row) => [row.slug, row.sheet_tab]));
  } catch {
    return new Map();
  }
}

export type ProjectSheetTab =
  /** The project writes to its own tab (built-in or a Strategy project's). */
  | { kind: "own"; tab: string; saved: string; fallback: string }
  /** The project writes into a built-in project's tab (e.g. Africa 2 → Africa). */
  | { kind: "joins"; tab: string; parent: BuiltInSheetTab };

/**
 * Every project's tab: which built-in tab each of Africa / Europe / Asia / Main
 * writes to, and the tab of each project with its own tab (by temp_users.region).
 */
export async function resolveSheetTabs() {
  const [projects, saved] = await Promise.all([
    fetchEmployeeCreateProjectOptions(),
    fetchSavedSheetTabs(),
  ]);
  const builtIn: Record<BuiltInSheetTab, string> = {
    Africa: defaultBuiltInSheetTab("Africa"),
    Europe: defaultBuiltInSheetTab("Europe"),
    Asia: defaultBuiltInSheetTab("Asia"),
    Alphaa: defaultBuiltInSheetTab("Alphaa"),
  };
  const byProject = new Map<string, ProjectSheetTab>();
  const builtInOwner: Record<string, BuiltInSheetTab> = {
    alphaa: "Alphaa",
    africa: "Africa",
    europe: "Europe",
    asia: "Asia",
  };
  // Built-in projects first, so projects that join their tab see the final name.
  for (const project of projects) {
    const owner = builtInOwner[project.slug.toLowerCase()];
    if (!owner) continue;
    const savedTab = saved.get(project.slug) ?? "";
    if (savedTab) builtIn[owner] = savedTab;
    byProject.set(project.slug, {
      kind: "own",
      tab: builtIn[owner],
      saved: savedTab,
      fallback: defaultBuiltInSheetTab(owner),
    });
  }
  const custom = new Map<string, string>();
  for (const project of projects) {
    if (builtInOwner[project.slug.toLowerCase()]) continue;
    const parent = sheetsTabForProject(project.region, projects);
    if (parent) {
      byProject.set(project.slug, { kind: "joins", tab: builtIn[parent], parent });
      continue;
    }
    const savedTab = saved.get(project.slug) ?? "";
    const tab = savedTab || project.region;
    custom.set(project.region.toLowerCase(), tab);
    byProject.set(project.slug, { kind: "own", tab, saved: savedTab, fallback: project.region });
  }
  return { builtIn, custom, byProject };
}

/** Save a project's tab name ('' = back to the old default). */
export async function saveStrategySheetTab(slug: string, tab: string) {
  const value = tab.trim().slice(0, 100) || null;
  try {
    await query(
      `UPDATE strategy_projects SET sheet_tab = $2 WHERE slug = $1 AND parent_id IS NULL`,
      [slug, value]
    );
  } catch (error) {
    if ((error as { code?: string })?.code === "42703") {
      throw new Error("The Google Sheet tab can't be saved yet: run database migration 0032 first.");
    }
    throw error;
  }
}
