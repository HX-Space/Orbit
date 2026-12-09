/**
 * Strategy plan download: the client's "Alpha Strategy" Excel template, filled
 * with Orbit's plan (one row per project country) for the tabs that were asked
 * for. The template (templates/alpha-strategy-template.xlsx) keeps its styling;
 * only rows from row 2 down are written, and tabs not asked for are removed.
 */
import path from "node:path";
import ExcelJS from "exceljs";
import { fetchEmployeeCreateProjectOptions } from "@/lib/employee-create-projects-data";
import { projectRegionValue } from "@/lib/employee-create-projects";
import { sheetsTabForProject } from "@/lib/sheets-export-region";
import { sheetCountryName } from "@/lib/sheets-country-config";
import { fetchStrategyProjects } from "@/lib/strategy-projects-data";
import { fetchAdminExtract, mergeAdminExtractResults } from "@/lib/admin-extract-data";
import { emptyAdminExtractFilters } from "@/lib/admin-extract-filters";
import { extractFilterPlatformLabel } from "@/lib/admin-extract-platform";
import { baseCountryFromDisplay } from "@/lib/overview-country-display";
import { opScopeIncludes } from "@/lib/op-scope";
import { MAIN_PROJECT_LABEL } from "@/lib/project-labels";
import type {
  AdminExtractRegionFilter,
  AdminExtractRow,
  OpAccessScope,
} from "@/types/admin";
import type {
  StrategyAccountScope,
  StrategyPlatformKey,
  StrategyProject,
  StrategyScopeCounts,
} from "@/types/strategy";

/** Template tabs, in template order. */
export const STRATEGY_TEMPLATE_TABS = ["Main", "Africa", "Europe", "Asia"] as const;
export type StrategyTemplateTab = (typeof STRATEGY_TEMPLATE_TABS)[number];

const TEMPLATE_PATH = path.join(process.cwd(), "templates", "alpha-strategy-template.xlsx");

/** Rows the template pre-formats (header + a few sample rows); cleared below the table. */
const TEMPLATE_STYLED_ROWS = 10;

const THIN = { style: "thin" as const, color: { argb: "FF000000" } };
const DATA_BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

/**
 * Template column (header text) for each Strategy platform and scope.
 * Twitter / Facebook "native" targets count as Umbrella, as Orbit's coverage does.
 */
const COLUMN_FOR: Record<StrategyPlatformKey, Record<StrategyAccountScope, string>> = {
  twitter: { personal: "Twitter-Personal", umbrella: "Twitter-Umbrella", native: "Twitter-Umbrella" },
  facebook: { personal: "Facebook-Personal", umbrella: "Facebook-Umbrella", native: "Facebook-Umbrella" },
  instagram: { personal: "Instagram-Personal", umbrella: "Instagram-Umbrella", native: "Instagram-Umbrella" },
  threads: { personal: "Threads-Personal", umbrella: "Threads-Umbrella", native: "Threads-Umbrella" },
  reddit: { personal: "Reddit-Personal", umbrella: "Reddit-Umbrella", native: "Reddit-Umbrella" },
  youtube: { personal: "YouTube-Personal", umbrella: "YouTube-Umbrella", native: "YouTube-Umbrella" },
  blogspot: { personal: "BlogSpot-Personal", umbrella: "BlogSpot-Umbrella", native: "BlogSpot-Umbrella" },
  tiktok: { personal: "TikTok-Personal", umbrella: "TikTok-Umbrella", native: "TikTok-Umbrella" },
  pinterest: { personal: "Pinterest-Personal", umbrella: "Pinterest-Umbrella", native: "Pinterest-Umbrella" },
  website: { personal: "Website", umbrella: "Website", native: "Website" },
  telegram: { personal: "Telegram-Native", umbrella: "Telegram-Native", native: "Telegram-Native" },
  turkkitap: { personal: "1000Kitap-Native", umbrella: "1000Kitap-Native", native: "1000Kitap-Native" },
  kizlarsoruyor: {
    personal: "KizlarSoruyor-Native",
    umbrella: "KizlarSoruyor-Native",
    native: "KizlarSoruyor-Native",
  },
  balatarin: { personal: "Balatarin-Native", umbrella: "Balatarin-Native", native: "Balatarin-Native" },
};

type TemplateRow = {
  region: string;
  country: string;
  language: string;
  resources: number;
  counts: Map<string, number>;
};

function countsByColumn(targets: StrategyScopeCounts): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [platform, scopes] of Object.entries(targets) as [
    StrategyPlatformKey,
    Partial<Record<StrategyAccountScope, number>>,
  ][]) {
    const columns = COLUMN_FOR[platform];
    if (!columns || !scopes) continue;
    for (const [scope, value] of Object.entries(scopes) as [StrategyAccountScope, number][]) {
      const n = Number(value) || 0;
      if (n <= 0) continue;
      const column = columns[scope];
      counts.set(column, (counts.get(column) ?? 0) + n);
    }
  }
  return counts;
}

/** The base tab a project without its own template tab is laid out like. */
const CUSTOM_TAB_BASE: StrategyTemplateTab = "Africa";

function isTemplateTab(name: string): name is StrategyTemplateTab {
  return (STRATEGY_TEMPLATE_TABS as readonly string[]).includes(name);
}

/** Excel tab names: at most 31 characters, none of \ / ? * [ ] : */
function sheetTabName(name: string) {
  return name.replace(/[\\/?*[\]:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Project";
}

/**
 * The tab a Strategy project goes in: Africa 2 â†’ Africa, etc. A project that
 * fits none of the template's tabs (e.g. US) gets its own tab, named after it.
 */
function tabForProject(
  project: StrategyProject,
  options: Awaited<ReturnType<typeof fetchEmployeeCreateProjectOptions>>
): string {
  const region = projectRegionValue(project.slug, project.name);
  if (region.toLowerCase() === "alphaa") return "Main";
  return sheetsTabForProject(region, options) ?? sheetTabName(project.name);
}

/** Every tab the download can have: the template's four, then one per new project. */
export async function strategyTemplateTabNames(projectSlugs?: string[]): Promise<string[]> {
  const [projects, options] = await Promise.all([
    fetchStrategyProjects(),
    fetchEmployeeCreateProjectOptions(),
  ]);
  const tabs: string[] = [...STRATEGY_TEMPLATE_TABS];
  for (const project of projects) {
    if (projectSlugs && !projectSlugs.includes(project.slug)) continue;
    const tab = tabForProject(project, options);
    if (!tabs.includes(tab)) tabs.push(tab);
  }
  return tabs;
}

/**
 * Plan rows per tab: one row per country of every project in that tab.
 * `projectSlugs` limits it to those projects (Operation Managers).
 */
export async function fetchStrategyTemplateRows(
  projectSlugs?: string[]
): Promise<Record<string, TemplateRow[]>> {
  const [projects, options] = await Promise.all([
    fetchStrategyProjects(),
    fetchEmployeeCreateProjectOptions(),
  ]);
  const byTab: Record<string, TemplateRow[]> = {
    Main: [],
    Africa: [],
    Europe: [],
    Asia: [],
  };
  for (const project of projects) {
    if (projectSlugs && !projectSlugs.includes(project.slug)) continue;
    const tab = tabForProject(project, options);
    byTab[tab] ??= [];
    const projectLabel = tab === "Main" ? "Main" : project.name.trim();
    const countries = [...project.subProjects].sort((a, b) => a.name.localeCompare(b.name));
    for (const country of countries) {
      const row: TemplateRow = {
        // Main countries carry their geographic region (e.g. Gulf); others their project.
        region:
          tab === "Main"
            ? country.region?.trim() || project.region?.trim() || projectLabel
            : projectLabel,
        // Orbit-internal "Moldova 2" is the client's Moldova: one row per country.
        country: sheetCountryName(country.name.trim()),
        language: country.language?.trim() || project.language?.trim() || "",
        resources: Number(country.resources) || 0,
        counts: countsByColumn(country.projectTargets ?? {}),
      };
      const same = byTab[tab].find(
        (item) => item.region === row.region && item.country === row.country
      );
      if (!same) {
        byTab[tab].push(row);
        continue;
      }
      same.resources += row.resources;
      same.language ||= row.language;
      for (const [column, value] of row.counts) {
        same.counts.set(column, (same.counts.get(column) ?? 0) + value);
      }
    }
  }
  return byTab;
}

/** The extra tab with every new project's countries under each other. */
export const NEW_PROJECT_TOTAL_TAB = "New Project Assets Total";
/** Region order on that tab; any other region follows, A–Z. */
const NEW_PROJECT_REGION_ORDER = ["Africa", "Asia", "America", "Europe"];

/**
 * "New Project Assets Total": every non-Main project country in the picked tabs,
 * grouped by region (Africa, Asia, America, Europe) under each other, with the
 * same platform columns as the other tabs and a Required Accounts total row.
 * Laid out like the client's "New Project Asset" sheet.
 */
async function addNewProjectTotalSheet(
  workbook: ExcelJS.Workbook,
  tabs: string[],
  platformHeaders: string[],
  projectSlugs?: string[]
) {
  const [projects, options] = await Promise.all([
    fetchStrategyProjects(),
    fetchEmployeeCreateProjectOptions(),
  ]);
  type Row = { region: string; country: string; language: string; counts: Map<string, number> };
  const rows: Row[] = [];
  for (const project of projects) {
    if (projectSlugs && !projectSlugs.includes(project.slug)) continue;
    const tab = tabForProject(project, options);
    if (tab === "Main" || !tabs.includes(tab)) continue;
    // The project's region set in Strategy (e.g. America for US), else its tab.
    const region = project.region?.trim() || tab;
    for (const country of project.subProjects) {
      const row: Row = {
        region,
        country: sheetCountryName(country.name.trim()),
        language: country.language?.trim() || project.language?.trim() || "",
        counts: countsByColumn(country.projectTargets ?? {}),
      };
      const same = rows.find((item) => item.region === row.region && item.country === row.country);
      if (!same) {
        rows.push(row);
        continue;
      }
      same.language ||= row.language;
      for (const [column, value] of row.counts) {
        same.counts.set(column, (same.counts.get(column) ?? 0) + value);
      }
    }
  }
  if (rows.length === 0) return;
  const rank = (region: string) => {
    const index = NEW_PROJECT_REGION_ORDER.findIndex(
      (item) => item.toLowerCase() === region.toLowerCase()
    );
    return index === -1 ? NEW_PROJECT_REGION_ORDER.length : index;
  };
  rows.sort(
    (a, b) =>
      rank(a.region) - rank(b.region) ||
      a.region.localeCompare(b.region) ||
      a.country.localeCompare(b.country)
  );

  // Column groups, as in the client's sheet: Personal, Umbrella, then the rest.
  const personal = platformHeaders.filter((h) => h.endsWith("-Personal"));
  const umbrella = platformHeaders.filter((h) => h.endsWith("-Umbrella"));
  const other = platformHeaders.filter((h) => !personal.includes(h) && !umbrella.includes(h));
  const groups = [
    { title: "Personal Accounts", headers: personal },
    { title: "Umbrella Accounts", headers: umbrella },
    { title: "Native & Other Accounts", headers: other },
  ].filter((group) => group.headers.length > 0);
  const platforms = groups.flatMap((group) => group.headers);
  const shortName = (header: string) => header.replace(/-(Personal|Umbrella)$/, "") || header;

  const sheet = workbook.addWorksheet(NEW_PROJECT_TOTAL_TAB);
  const firstPlatformCol = 5;
  const totalCol = firstPlatformCol + platforms.length;
  const letter = (col: number) => sheet.getRow(1).getCell(col).address.replace(/\d+$/, "");

  const cellStyle = (bold: boolean, fill?: string): Partial<ExcelJS.Style> => ({
    font: { name: "Calibri", size: 12, bold },
    alignment: { horizontal: "center", vertical: "middle", wrapText: true },
    border: DATA_BORDER,
    fill: fill
      ? { type: "pattern", pattern: "solid", fgColor: { argb: fill } }
      : { type: "pattern", pattern: "none" },
  });
  const HEADER_FILL = "FFDEEAF6";

  // Row 1: group titles. Row 2: column names.
  const top = sheet.getRow(1);
  const names = sheet.getRow(2);
  top.getCell(1).value = "Account Details";
  sheet.mergeCells(1, 1, 1, 4);
  ["Project", "Region", "Country", "Language"].forEach((name, index) => {
    names.getCell(index + 1).value = name;
  });
  let col = firstPlatformCol;
  for (const group of groups) {
    top.getCell(col).value = group.title;
    if (group.headers.length > 1) sheet.mergeCells(1, col, 1, col + group.headers.length - 1);
    for (const header of group.headers) {
      names.getCell(col).value = shortName(header);
      col += 1;
    }
  }
  top.getCell(totalCol).value = "Total";
  sheet.mergeCells(1, totalCol, 2, totalCol);
  for (let c = 1; c <= totalCol; c += 1) {
    top.getCell(c).style = cellStyle(true, HEADER_FILL);
    names.getCell(c).style = cellStyle(true, HEADER_FILL);
  }
  top.height = 24;
  names.height = 32;

  rows.forEach((row, index) => {
    const r = index + 3;
    const sheetRow = sheet.getRow(r);
    sheetRow.getCell(1).value = "Alpha";
    sheetRow.getCell(2).value = row.region;
    sheetRow.getCell(3).value = row.country;
    sheetRow.getCell(4).value = row.language;
    let total = 0;
    platforms.forEach((header, i) => {
      const value = row.counts.get(header) ?? 0;
      sheetRow.getCell(firstPlatformCol + i).value = value;
      total += value;
    });
    sheetRow.getCell(totalCol).value = {
      formula: `SUM(${letter(firstPlatformCol)}${r}:${letter(totalCol - 1)}${r})`,
      result: total,
    };
    for (let c = 1; c <= totalCol; c += 1) {
      sheetRow.getCell(c).style = cellStyle(c === 3 || c === totalCol);
    }
  });

  // Required Accounts: every column summed.
  const lastData = rows.length + 2;
  const totals = sheet.getRow(lastData + 1);
  totals.getCell(1).value = "Required Accounts";
  for (let c = firstPlatformCol; c <= totalCol; c += 1) {
    let result = 0;
    for (const row of rows) {
      result +=
        c === totalCol
          ? platforms.reduce((sum, header) => sum + (row.counts.get(header) ?? 0), 0)
          : (row.counts.get(platforms[c - firstPlatformCol]) ?? 0);
    }
    totals.getCell(c).value = { formula: `SUM(${letter(c)}3:${letter(c)}${lastData})`, result };
  }
  for (let c = 1; c <= totalCol; c += 1) totals.getCell(c).style = cellStyle(true, HEADER_FILL);
  sheet.mergeCells(lastData + 1, 1, lastData + 1, 4);

  sheet.getColumn(1).width = 10;
  sheet.getColumn(2).width = 12;
  sheet.getColumn(3).width = Math.max(14, ...rows.map((row) => row.country.length * 1.2 + 3));
  sheet.getColumn(4).width = Math.max(14, ...rows.map((row) => row.language.length * 1.2 + 3));
  for (let c = firstPlatformCol; c < totalCol; c += 1) sheet.getColumn(c).width = 11;
  sheet.getColumn(totalCol).width = 12;
  sheet.views = [{ state: "frozen", xSplit: 4, ySplit: 2, topLeftCell: "E3", activeCell: "E3" }];
}

/** Same columns as the Extract export (and the import template). */
const ACCOUNT_HEADER = [
  "Region",
  "Handler Name",
  "Country",
  "Platforms",
  "Categories",
  "Acount Name",
  "URL",
  "Personal",
  "Umbrella",
  "Status",
  "Language1",
  "Username ",
  "Email",
  "Password",
  "Mobile No.",
];
const ACCOUNT_WIDTHS = [12, 28, 16, 12, 12, 26, 44, 10, 10, 13, 14, 24, 30, 18, 16];
const ACCOUNT_STATUS: Record<AdminExtractRow["status"], string> = {
  active: "Active",
  archived: "Temp locked",
  suspended: "Suspended",
};

/**
 * One "<tab> accounts" sheet per picked tab: every account saved in Orbit for
 * the projects in that tab (all statuses, spare included). `scope` limits an
 * Operation Manager to their own projects and countries.
 */
async function addAccountSheets(
  workbook: ExcelJS.Workbook,
  tabs: string[],
  scope: OpAccessScope | null
) {
  const [projects, options] = await Promise.all([
    fetchStrategyProjects(),
    fetchEmployeeCreateProjectOptions(),
  ]);
  for (const tab of tabs) {
    const tabProjects = projects.filter((project) => tabForProject(project, options) === tab);
    const regions = [
      ...new Set(tabProjects.map((project) => projectRegionValue(project.slug, project.name))),
    ].filter((region) => !scope || scope.projects.some((item) => item.region === region));
    // The language set in Strategy for each country (then the project's own).
    const languageOf = new Map<string, string>();
    for (const project of tabProjects) {
      for (const country of project.subProjects) {
        const language = country.language?.trim() || project.language?.trim();
        const key = country.name.trim().toLowerCase();
        if (language && !languageOf.has(key)) languageOf.set(key, language);
      }
    }
    const results = await Promise.all(
      regions.map((region) =>
        fetchAdminExtract({
          ...emptyAdminExtractFilters(),
          region: region as AdminExtractRegionFilter,
          status: "all",
          spare: "include",
        })
      )
    );
    const rows = mergeAdminExtractResults(results).rows.filter(
      (row) =>
        row.platform &&
        (!scope ||
          opScopeIncludes(scope, row.region, baseCountryFromDisplay(row.country ?? "")))
    );

    const sheet = workbook.addWorksheet(sheetTabName(`${tab} accounts`));
    sheet.addRow(ACCOUNT_HEADER).font = { bold: true };
    for (const row of rows) {
      const umbrella = row.account_scope === "umbrella";
      const country = row.country ? baseCountryFromDisplay(row.country) : "";
      const language =
        row.language?.trim() || languageOf.get(country.trim().toLowerCase()) || "";
      sheet.addRow([
        tab === "Main" ? MAIN_PROJECT_LABEL : row.region ?? "",
        row.handler_name,
        country,
        extractFilterPlatformLabel(row.platform),
        row.category ?? "",
        row.account_name,
        row.account_url ?? "",
        umbrella ? "" : "Yes",
        umbrella ? "Yes" : "",
        ACCOUNT_STATUS[row.status],
        language,
        row.username ?? "",
        row.account_email ?? "",
        row.account_password ?? "",
        row.mobile_number ?? "",
      ]);
    }
    ACCOUNT_WIDTHS.forEach((width, index) => {
      sheet.getColumn(index + 1).width = width;
    });
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ACCOUNT_HEADER.length } };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
  }
}

/** Fill the template for the given tabs and return the .xlsx file. */
export async function buildStrategyTemplateWorkbook(
  tabs: string[],
  projectSlugs?: string[],
  /** Also add each tab's saved accounts on a tab of their own. */
  accounts?: { scope: OpAccessScope | null }
): Promise<Buffer> {
  const rowsByTab = await fetchStrategyTemplateRows(projectSlugs);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(TEMPLATE_PATH);

  // New projects' tabs copy the Africa tab's header row and column widths.
  const base = workbook.worksheets.find((sheet) => sheet.name.trim() === CUSTOM_TAB_BASE);
  const baseHeader: { value: ExcelJS.CellValue; style: Partial<ExcelJS.Style> }[] = [];
  const baseWidths: (number | undefined)[] = [];
  base?.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    baseHeader[col] = { value: cell.value, style: JSON.parse(JSON.stringify(cell.style ?? {})) };
    baseWidths[col] = base.getColumn(col).width;
  });
  const baseHeight = base?.getRow(1).height;

  const sheets: { worksheet: ExcelJS.Worksheet; tab: string }[] = [];
  for (const worksheet of [...workbook.worksheets]) {
    const tab = STRATEGY_TEMPLATE_TABS.find((name) => name === worksheet.name.trim());
    if (!tab || !tabs.includes(tab)) {
      workbook.removeWorksheet(worksheet.id);
      continue;
    }
    sheets.push({ worksheet, tab });
  }
  for (const tab of tabs) {
    if (isTemplateTab(tab) || !base) continue;
    const worksheet = workbook.addWorksheet(tab);
    const header = worksheet.getRow(1);
    baseHeader.forEach((cell, col) => {
      if (!cell) return;
      header.getCell(col).value = cell.value;
      header.getCell(col).style = JSON.parse(JSON.stringify(cell.style));
      if (baseWidths[col]) worksheet.getColumn(col).width = baseWidths[col];
    });
    if (baseHeight) header.height = baseHeight;
    header.commit();
    sheets.push({ worksheet, tab });
  }

  for (const { worksheet, tab } of sheets) {
    // Column number for each header in row 1.
    const columnOf = new Map<string, number>();
    worksheet.getRow(1).eachCell((cell, col) => {
      const text = String(cell.value ?? "").trim();
      if (text) columnOf.set(text, col);
    });
    const firstPlatformCol = columnOf.get("Twitter-Personal") ?? 5;
    const totalCol = columnOf.get("Total");
    const lastPlatformCol = totalCol ? totalCol - 1 : worksheet.columnCount;
    const lastCol = totalCol ?? lastPlatformCol;
    const countryCol = columnOf.get("Country");
    const resourcesCol = columnOf.get("# of Resources") ?? firstPlatformCol - 1;
    const headerRow = worksheet.getRow(1);
    const letter = (col: number) => headerRow.getCell(col).address.replace(/\d+$/, "");
    const rows = rowsByTab[tab] ?? [];
    const totalsRowNumber = rows.length + 2;

    // The template only formats a few rows, so every row gets the same look here.
    // A new style object per cell: template cells share style objects, and editing
    // a shared one would reformat every empty row below the table too.
    const styleRow = (sheetRow: ExcelJS.Row, kind: "data" | "totals") => {
      for (let col = 1; col <= lastCol; col += 1) {
        const strong = kind === "totals" || col === countryCol || col === totalCol;
        sheetRow.getCell(col).style = {
          font: { name: "Calibri", size: 14, bold: strong },
          alignment: { horizontal: "center", vertical: "middle" },
          border: DATA_BORDER,
          fill:
            kind === "totals"
              ? { type: "pattern", pattern: "solid", fgColor: { argb: "FFDEEAF6" } }
              : { type: "pattern", pattern: "none" },
          numFmt: "General",
        };
      }
      sheetRow.height = 18;
    };

    rows.forEach((row, index) => {
      const rowNumber = index + 2;
      const sheetRow = worksheet.getRow(rowNumber);
      const set = (header: string, value: string | number) => {
        const col = columnOf.get(header);
        if (col) sheetRow.getCell(col).value = value;
      };
      set("Region", row.region);
      set("Country", row.country);
      set("Language", row.language);
      set("# of Resources", row.resources);
      let total = 0;
      for (let col = firstPlatformCol; col <= lastPlatformCol; col += 1) {
        const header = String(headerRow.getCell(col).value ?? "").trim();
        const value = row.counts.get(header) ?? 0;
        sheetRow.getCell(col).value = value;
        total += value;
      }
      if (totalCol) {
        sheetRow.getCell(totalCol).value = {
          formula: `SUM(${letter(firstPlatformCol)}${rowNumber}:${letter(lastPlatformCol)}${rowNumber})`,
          result: total,
        };
      }
      styleRow(sheetRow, "data");
      sheetRow.commit();
    });

    // Totals row: resources and every platform column, summed.
    if (rows.length > 0) {
      const totalsRow = worksheet.getRow(totalsRowNumber);
      totalsRow.getCell(countryCol ?? 2).value = "Total";
      for (let col = resourcesCol; col <= lastCol; col += 1) {
        let result = 0;
        for (let r = 2; r < totalsRowNumber; r += 1) {
          const value = worksheet.getRow(r).getCell(col).value;
          result +=
            typeof value === "number"
              ? value
              : Number((value as { result?: number } | null)?.result ?? 0) || 0;
        }
        totalsRow.getCell(col).value = {
          formula: `SUM(${letter(col)}2:${letter(col)}${totalsRowNumber - 1})`,
          result,
        };
      }
      styleRow(totalsRow, "totals");
      totalsRow.commit();
    }

    // Clear the template's leftover formatting below the table (e.g. a stray highlighted row).
    for (let r = totalsRowNumber + (rows.length > 0 ? 1 : 0); r <= TEMPLATE_STYLED_ROWS; r += 1) {
      const sheetRow = worksheet.getRow(r);
      for (let col = 1; col <= lastCol; col += 1) sheetRow.getCell(col).style = {};
    }

    // Columns wide enough to read, and the header + Region / Country stay in view.
    const widen = (col: number | undefined, values: string[], min: number) => {
      if (!col) return;
      const longest = Math.max(0, ...values.map((value) => value.length));
      worksheet.getColumn(col).width = Math.max(min, Math.min(40, longest * 1.3 + 3));
    };
    widen(columnOf.get("Region"), rows.map((row) => row.region), 10);
    widen(countryCol, rows.map((row) => row.country), 14);
    widen(columnOf.get("Language"), rows.map((row) => row.language), 14);
    if (totalCol) worksheet.getColumn(totalCol).width = 12;
    worksheet.views = [
      { state: "frozen", xSplit: countryCol ?? 2, ySplit: 1, topLeftCell: "A2", activeCell: "A2" },
    ];
  }

  // Platform columns of the template (between # of Resources and Total), read
  // before the Africa tab may have been removed.
  const templateHeaders = baseHeader
    .map((cell) => String(cell?.value ?? "").trim())
    .filter(Boolean);
  const fromCol = templateHeaders.indexOf("Twitter-Personal");
  const toCol = templateHeaders.indexOf("Total");
  if (fromCol !== -1) {
    await addNewProjectTotalSheet(
      workbook,
      tabs,
      templateHeaders.slice(fromCol, toCol === -1 ? undefined : toCol),
      projectSlugs
    );
  }

  if (accounts) await addAccountSheets(workbook, tabs, accounts.scope);

  // Excel recalculates the Total formulas when the file opens.
  workbook.calcProperties = { ...workbook.calcProperties, fullCalcOnLoad: true };

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
