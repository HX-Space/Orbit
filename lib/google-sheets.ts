import { google } from "googleapis";
import {
  ALPHAA_SHEETS_EXPORT_HEADERS,
  alphaaSheetsExportValuesFromRow,
  transformAlphaaSheetsExportRow,
} from "@/lib/alphaa-sheets-export-transform";
import {
  sheetsExportValuesFromRow,
  transformSheetsExportRow,
} from "@/lib/sheets-export-transform";
import type { SheetsExportTab } from "@/lib/sheets-export-region";
import { resolveSheetTabs } from "@/lib/strategy-sheet-tabs";
import type {
  AlphaaSheetsExportAccountRow,
  SheetsExportAccountRow,
} from "@/types/admin";

/** Africa/Europe/Asia — row 1 keeps template headers; data starts at row 2. */
const STRATEGY_DATA_START_ROW = 2;
const STRATEGY_MAX_DATA_ROW = 5000;

type RegionSheetsTarget = {
  spreadsheetId: string;
  sheetTab: string;
};

type GoogleSheetsCredentials = {
  clientEmail: string;
  privateKey: string;
};

function getGoogleSheetsCredentials(): GoogleSheetsCredentials {
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKeyRaw = process.env.GOOGLE_PRIVATE_KEY;

  if (!clientEmail || !privateKeyRaw) {
    throw new Error(
      "Google Sheets is not configured. Set GOOGLE_CLIENT_EMAIL and GOOGLE_PRIVATE_KEY."
    );
  }

  return {
    clientEmail,
    privateKey: privateKeyRaw.replace(/\\n/g, "\n"),
  };
}

function getSpreadsheetId(): string {
  const spreadsheetId = process.env.SPREADSHEET_ID?.trim();
  if (!spreadsheetId) {
    throw new Error(
      "Google Sheets is not configured. Set SPREADSHEET_ID."
    );
  }
  return spreadsheetId;
}

function getSheetsClient(credentials: GoogleSheetsCredentials) {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: credentials.clientEmail,
      private_key: credentials.privateKey,
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  return google.sheets({ version: "v4", auth });
}

/** Africa/Europe/Asia strategy tabs — data only (headers live on the sheet template). */
async function syncStrategyAccountsToSheetTab(
  tab: SheetsExportTab | string,
  target: RegionSheetsTarget,
  accounts: SheetsExportAccountRow[],
  credentials: GoogleSheetsCredentials
) {
  const sheets = getSheetsClient(credentials);
  const transformedAccounts = accounts.map((account) =>
    transformSheetsExportRow(account, tab)
  );
  const values = transformedAccounts.map((account, index) =>
    sheetsExportValuesFromRow(account, index + 1)
  );

  const clearRange = `${target.sheetTab}!A${STRATEGY_DATA_START_ROW}:W${STRATEGY_MAX_DATA_ROW}`;
  const updateRange = `${target.sheetTab}!A${STRATEGY_DATA_START_ROW}`;

  await sheets.spreadsheets.values.clear({
    spreadsheetId: target.spreadsheetId,
    range: clearRange,
  });

  if (values.length === 0) {
    return 0;
  }

  await sheets.spreadsheets.values.update({
    spreadsheetId: target.spreadsheetId,
    range: updateRange,
    valueInputOption: "USER_ENTERED",
    requestBody: { values },
  });

  return accounts.length;
}

/** ALPHAA tab — full replace including headers (original ALPHAA sheet format). */
async function syncAlphaaAccountsToSheetTab(
  target: RegionSheetsTarget,
  accounts: AlphaaSheetsExportAccountRow[],
  credentials: GoogleSheetsCredentials
) {
  // Main accounts are read from temp tables now. Until they are copied over the
  // list is empty — leave the existing ALPHAA tab untouched instead of clearing it.
  if (accounts.length === 0) return 0;

  const sheets = getSheetsClient(credentials);
  const transformedAccounts = accounts.map(transformAlphaaSheetsExportRow);
  const values = transformedAccounts.map(alphaaSheetsExportValuesFromRow);

  const clearRange = `${target.sheetTab}!A1:Z`;
  const updateRange = `${target.sheetTab}!A1`;

  await sheets.spreadsheets.values.clear({
    spreadsheetId: target.spreadsheetId,
    range: clearRange,
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId: target.spreadsheetId,
    range: updateRange,
    valueInputOption: "RAW",
    requestBody: {
      values: [Array.from(ALPHAA_SHEETS_EXPORT_HEADERS), ...values],
    },
  });

  return accounts.length;
}

export type SheetsSyncSummary = {
  africaCount: number;
  europeCount: number;
  /** @deprecated Use europeCount */
  balkanCount: number;
  asiaCount: number;
  alphaaCount: number;
  /** Projects written to a tab of their own (e.g. { US: 734 }). */
  projectCounts: Record<string, number>;
  /** Projects with accounts but no tab of that name in the spreadsheet. */
  missingTabs: { name: string; accounts: number }[];
  /** Rows written to each tab, by country (what Strategy shows as "in the sheet"). */
  tabRows: SheetsTabRows[];
  total: number;
};

export type SheetsTabRows = {
  tab: string;
  rows: number;
  countries: Record<string, number>;
  /** Accounts over the country's Strategy total, kept in Orbit and not sent. */
  extras?: Record<string, number>;
};

function tabRows(
  tab: string,
  accounts: { country: string | null }[],
  extras?: Record<string, number>
): SheetsTabRows {
  const countries: Record<string, number> = {};
  for (const account of accounts) {
    const country = account.country?.trim() || "No country";
    countries[country] = (countries[country] ?? 0) + 1;
  }
  return { tab, rows: accounts.length, countries, ...(extras ? { extras } : {}) };
}

/** The spreadsheet's tab names, to find a project's own tab (any letter case). */
async function fetchSheetTabNames(
  spreadsheetId: string,
  credentials: GoogleSheetsCredentials
): Promise<string[]> {
  const sheets = getSheetsClient(credentials);
  const response = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties.title",
  });
  return (response.data.sheets ?? [])
    .map((sheet) => sheet.properties?.title ?? "")
    .filter(Boolean);
}

/** Say which tab failed (e.g. the Asia tab hasn't been created yet). */
async function withTabName<T>(tabName: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`"${tabName}" tab: ${message}`);
  }
}

/** Sync the Africa, Europe, Asia and Main (ALPHAA) tabs, each with its own project's accounts. */
export async function syncAccountsToGoogleSheets(
  projectAccounts: Record<SheetsExportTab, SheetsExportAccountRow[]> & {
    custom?: Record<string, SheetsExportAccountRow[]>;
    /** Accounts over the plan, by tab (built-in or project name), then country. */
    extras?: Record<string, Record<string, number>>;
  },
  alphaaAccounts: AlphaaSheetsExportAccountRow[],
  /** Main accounts over the plan, not sent, by country. */
  alphaaExtras?: Record<string, number>
): Promise<SheetsSyncSummary> {
  const credentials = getGoogleSheetsCredentials();
  const spreadsheetId = getSpreadsheetId();
  // Tab names set in Strategy; empty ones keep the env var / default / project name.
  const tabs = await resolveSheetTabs();
  const syncTab = (tab: SheetsExportTab) => {
    const target = { spreadsheetId, sheetTab: tabs.builtIn[tab] };
    return withTabName(target.sheetTab, () =>
      syncStrategyAccountsToSheetTab(tab, target, projectAccounts[tab], credentials)
    );
  };
  const alphaaTarget = { spreadsheetId, sheetTab: tabs.builtIn.Alphaa };

  // Projects without a built-in tab (US, …): their own tab (Strategy name, else the project's).
  const custom = Object.entries(projectAccounts.custom ?? {});
  const tabNames =
    custom.length > 0 ? await fetchSheetTabNames(spreadsheetId, credentials) : [];
  const missingTabs: SheetsSyncSummary["missingTabs"] = [];
  const customSyncs = custom.flatMap(([name, accounts]) => {
    const wanted = tabs.custom.get(name.toLowerCase()) ?? name;
    const sheetTab = tabNames.find((title) => title.trim().toLowerCase() === wanted.toLowerCase());
    if (!sheetTab) {
      missingTabs.push({ name: wanted, accounts: accounts.length });
      return [];
    }
    const target = { spreadsheetId, sheetTab };
    return [
      withTabName(sheetTab, () =>
        syncStrategyAccountsToSheetTab(name, target, accounts, credentials)
      ).then((count) => [name, count] as const),
    ];
  });

  const [africaCount, europeCount, asiaCount, alphaaCount, ...customCounts] = await Promise.all([
    syncTab("Africa"),
    syncTab("Europe"),
    syncTab("Asia"),
    withTabName(alphaaTarget.sheetTab, () =>
      syncAlphaaAccountsToSheetTab(alphaaTarget, alphaaAccounts, credentials)
    ),
    ...customSyncs,
  ]);
  const projectCounts = Object.fromEntries(
    customCounts as unknown as (readonly [string, number])[]
  );
  const customTotal = Object.values(projectCounts).reduce((sum, n) => sum + n, 0);

  const written: SheetsTabRows[] = [
    tabRows(tabs.builtIn.Africa, projectAccounts.Africa, projectAccounts.extras?.Africa),
    tabRows(tabs.builtIn.Europe, projectAccounts.Europe, projectAccounts.extras?.Europe),
    tabRows(tabs.builtIn.Asia, projectAccounts.Asia, projectAccounts.extras?.Asia),
    // An empty Main list leaves its tab untouched, so its rows are unknown.
    ...(alphaaAccounts.length
      ? [
          tabRows(
            alphaaTarget.sheetTab,
            alphaaAccounts,
            alphaaExtras && Object.keys(alphaaExtras).length ? alphaaExtras : undefined
          ),
        ]
      : []),
    ...custom.flatMap(([name, accounts]) => {
      const wanted = tabs.custom.get(name.toLowerCase()) ?? name;
      const sheetTab = tabNames.find((title) => title.trim().toLowerCase() === wanted.toLowerCase());
      return sheetTab ? [tabRows(sheetTab, accounts, projectAccounts.extras?.[name])] : [];
    }),
  ];

  return {
    africaCount: africaCount as number,
    europeCount: europeCount as number,
    balkanCount: europeCount as number,
    asiaCount: asiaCount as number,
    alphaaCount: alphaaCount as number,
    projectCounts,
    missingTabs,
    tabRows: written,
    total:
      (africaCount as number) +
      (europeCount as number) +
      (asiaCount as number) +
      (alphaaCount as number) +
      customTotal,
  };
}
