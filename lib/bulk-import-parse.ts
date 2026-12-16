import { PLATFORMS, type Platform } from "@/lib/platform-config";
import { baseCountryFromDisplay } from "@/lib/overview-country-display";
import { isSetupCategory, isSetupLanguage } from "@/lib/setup-options";
import { accountUrlKey } from "@/lib/setup-validation";
import {
  isPlatformAccountUrl,
  isValidAccountEmail,
  isValidAccountUrl,
  normalizeAccountUrl,
  platformUrlErrorMessage,
  setupAccountFieldsSchemaFor,
} from "@/lib/setup-schema";

/** Emails typed with spaces ("ali @ gmail.com") are kept without them. */
function cleanEmail(value: string) {
  return value.replace(/\s+/g, "");
}
import type {
  AlphaaExtraPlatformKey,
  BulkImportAccountDraft,
  BulkImportParseResult,
} from "@/types/admin";
import { ALPHAA_EXTRA_PLATFORM_KEYS } from "@/lib/alphaa-coverage-platforms";
import type { AccountScope } from "@/types/db";

/** The change to make when Personal / Umbrella is picked for a row. */
export function bulkImportScopePatch(
  row: BulkImportAccountDraft,
  scope: AccountScope
): Partial<BulkImportAccountDraft> {
  if (row.platform === "facebook_personal" || row.platform === "facebook_umbrella") {
    return {
      accountScope: scope,
      platform: scope === "umbrella" ? "facebook_umbrella" : "facebook_personal",
    };
  }
  return { accountScope: scope };
}

/** The row's Personal / Umbrella type (Facebook's is in its platform). */
export function bulkImportRowScope(row: BulkImportAccountDraft): AccountScope {
  if (row.platform === "facebook_umbrella") return "umbrella";
  if (row.platform === "facebook_personal") return "personal";
  return row.accountScope === "umbrella" ? "umbrella" : "personal";
}

/** Main-only platforms (YouTube, Threads, …): only Main holders may have them. */
export function isMainOnlyPlatform(value: string): value is AlphaaExtraPlatformKey {
  return (ALPHAA_EXTRA_PLATFORM_KEYS as string[]).includes(value);
}

const MAIN_PLATFORM_ALIASES: [AlphaaExtraPlatformKey, string[]][] = [
  ["youtube", ["youtube", "yt"]],
  ["threads", ["threads"]],
  ["reddit", ["reddit"]],
  ["blogspot", ["blogspot", "blogger"]],
  ["telegram", ["telegram"]],
  ["website", ["website", "site"]],
  ["pinterest", ["pinterest"]],
  ["turkkitap", ["1000kitap", "turkkitap"]],
  ["kizlarsoruyor", ["kizlarsoruyor", "kızlarsoruyor"]],
  ["balatarin", ["balatarin"]],
];

/** One of the five core platforms (their links are checked against the site). */
function isCorePlatform(value: string): value is Platform {
  return (PLATFORMS as string[]).includes(value);
}

/** "YouTube-Personal", "you tube", "Threads" → the Main platform key. */
function mainPlatformFromText(platformRaw: string): AlphaaExtraPlatformKey | null {
  const compact = platformRaw.trim().toLowerCase().replace(/[^a-z0-9ı]+/g, "");
  if (!compact) return null;
  for (const [key, aliases] of MAIN_PLATFORM_ALIASES) {
    if (aliases.some((alias) => compact === alias || compact.startsWith(alias))) return key;
  }
  return null;
}

export type BulkImportRowFieldErrors = Partial<
  Record<
    | "platform"
    | "accountHolder"
    | "url"
    | "category"
    | "username"
    | "email"
    | "accountPassword"
    | "emailPassword"
    | "mobileNumber",
    string
  >
>;

export type BulkImportStrictValidation = {
  languageError: string | null;
  rowFieldErrors: Record<string, BulkImportRowFieldErrors>;
  blockingMessages: string[];
  canImport: boolean;
};

function cellString(value: unknown) {
  if (value == null) return "";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "yes" : "";
  return String(value).trim();
}

function normalizeHeader(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function headerIndex(headers: string[], aliases: string[]) {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const i = normalized.indexOf(normalizeHeader(alias));
    if (i >= 0) return i;
  }
  return -1;
}

function compactToken(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^a-z0-9]+/g, "");
}

function isCheckmarkFlag(value: string) {
  return /[✓✔✅☑]/.test(value);
}

function isExplicitFalseFlag(value: string) {
  const token = compactToken(value);
  return !token || ["0", "no", "n", "false", "off", "none"].includes(token);
}

function isExplicitTrueFlag(value: string, extraTokens: string[]) {
  if (!value.trim()) return false;
  // Before the No check: a lone ✅ has no letters, so it would read as empty (No).
  if (isCheckmarkFlag(value)) return true;
  if (isExplicitFalseFlag(value)) return false;
  const token = compactToken(value);
  return ["yes", "y", "true", "1", "ok", ...extraTokens].includes(token);
}

/** Personal / Umbrella cells: Yes/No, checkmarks, P/U, any case. */
function parseColumnFlag(
  value: string,
  kind: "personal" | "umbrella"
): boolean {
  const extra = kind === "personal" ? ["p", "per", "personal"] : ["u", "umb", "umbrella"];
  const other = kind === "personal" ? ["u", "umb", "umbrella"] : ["p", "per", "personal"];
  const token = compactToken(value);
  if (other.includes(token)) return false;
  return isExplicitTrueFlag(value, extra);
}

/**
 * The platform, then its type (Personal / Umbrella), for every platform:
 * "FB UMB", "IG Umbrella", "TikTok-PER", "Instagram" + Umbrella column = Yes, …
 * A row with only "Personal" / "Umbrella" / "Page" (old sheets) is Facebook.
 */
function parsePlatformAndScope(
  platformRaw: string,
  personalRaw: string,
  umbrellaRaw: string
): { platform: Platform | AlphaaExtraPlatformKey | ""; scope: AccountScope } {
  const text = platformRaw.trim().toLowerCase();
  const words = text.split(/[^a-z]+/).filter(Boolean);
  const personalCol = parseColumnFlag(personalRaw, "personal");
  const umbrellaCol = parseColumnFlag(umbrellaRaw, "umbrella");
  const umbrellaText = text.includes("umbrella") || words.includes("umb") || text.includes("page");
  const personalText = text.includes("personal") || words.includes("per");
  const scope: AccountScope = umbrellaText
    ? "umbrella"
    : personalText
      ? "personal"
      : umbrellaCol && !personalCol
        ? "umbrella"
        : "personal";

  // Main platforms first: "YouTube-Personal" must not become Facebook Personal.
  const main = mainPlatformFromText(platformRaw);
  if (main) return { platform: main, scope };

  let base: "facebook" | Platform | "" = "";
  if (text.includes("facebook") || words.includes("fb")) base = "facebook";
  else if (words.includes("x") || text.includes("twitter")) base = "x";
  else if (text.includes("instagram") || words.includes("ig") || words.includes("insta")) {
    base = "instagram";
  } else if (text.includes("tiktok") || words.includes("tt")) base = "tiktok";
  else if (umbrellaText || personalText || (!text && (personalCol || umbrellaCol))) {
    base = "facebook";
  }

  if (base === "facebook") {
    return {
      platform: scope === "umbrella" ? "facebook_umbrella" : "facebook_personal",
      scope,
    };
  }
  return { platform: base, scope };
}

function parseStatus(value: string): BulkImportAccountDraft["status"] {
  const v = value.trim().toLowerCase();
  if (v.includes("suspend")) return "suspended";
  if (
    v.includes("temp") ||
    v.includes("lock") ||
    v.includes("archiv")
  ) {
    return "archived";
  }
  return "active";
}

function parseCategory(value: string) {
  const token = compactToken(value);
  if (!token) return "";
  if (["g", "green", "ghg"].includes(token)) return "GH-G";
  if (["r", "red", "ghr"].includes(token)) return "GH-R";
  const spaced = value.trim();
  return isSetupCategory(spaced) ? spaced : "";
}

function rowHasData(values: string[]) {
  return values.some((value) => value.trim().length > 0);
}

export function parseAfricaTemplateSheet(
  aoa: unknown[][],
  holderName: string,
  /** Project import: each row keeps its own Handler and Country cells. */
  options: { perRowHolder?: boolean } = {}
): BulkImportParseResult {
  const perRow = options.perRowHolder === true;
  const warnings: string[] = [];
  if (!aoa.length) {
    return { language: "", warnings: ["The spreadsheet is empty."], rows: [] };
  }

  const headerRow = (aoa[0] ?? []).map((cell) => cellString(cell));
  const handlerIdx = headerIndex(headerRow, ["handler name", "handler", "account holder"]);
  const countryIdx = headerIndex(headerRow, ["country"]);
  const platformIdx = headerIndex(headerRow, ["platforms", "platform"]);
  const categoryIdx = (() => {
    const found = headerIndex(headerRow, ["categories", "category"]);
    if (found >= 0) return found;
    // Official template puts category in column D even when the header is blank.
    return headerRow.length > 3 ? 3 : -1;
  })();
  const directionIdx = headerIndex(headerRow, ["direction"]);
  const accountNameIdx = headerIndex(headerRow, [
    "acount name",
    "account name",
    "name",
  ]);
  const urlIdx = headerIndex(headerRow, ["url", "profile url", "link"]);
  const personalIdx = headerIndex(headerRow, ["personal"]);
  const umbrellaIdx = headerIndex(headerRow, [
    "umbrella",
    "umberlla",
    "umbrellla",
  ]);
  const statusIdx = headerIndex(headerRow, ["status"]);
  const languageIdx = headerIndex(headerRow, ["language1", "language"]);
  const usernameIdx = headerIndex(headerRow, ["username"]);
  const emailIdx = headerIndex(headerRow, ["email"]);
  const passwordIdx = headerIndex(headerRow, ["password", "account password"]);
  const mobileIdx = headerIndex(headerRow, [
    "mobile no",
    "mobile no.",
    "mobile",
    "mobile number",
  ]);

  if (urlIdx < 0 && usernameIdx < 0) {
    return {
      language: "",
      warnings: [
        "Could not find URL or Username columns. Use the Africa or Europe template spreadsheet.",
      ],
      rows: [],
    };
  }

  const rows: BulkImportAccountDraft[] = [];
  const languages: string[] = [];
  const otherHandlers = new Set<string>();
  const otherCountries = new Set<string>();

  for (let i = 1; i < aoa.length; i += 1) {
    const raw = aoa[i] ?? [];
    const values = raw.map((cell) => cellString(cell));
    if (!rowHasData(values)) continue;

    const take = (idx: number) => (idx >= 0 ? values[idx] ?? "" : "");
    const handler = take(handlerIdx);
    const country = take(countryIdx);
    const username = take(usernameIdx) || take(accountNameIdx);
    const url = take(urlIdx);
    const password = take(passwordIdx);
    if (!username && !url) continue;

    if (handler && handler.toLowerCase() !== holderName.trim().toLowerCase()) {
      otherHandlers.add(handler);
    }
    if (country) otherCountries.add(country);

    const language = take(languageIdx);
    if (language) languages.push(language);

    const rawCategory = take(categoryIdx) || take(directionIdx);
    const parsedCategory =
      parseCategory(take(categoryIdx)) || parseCategory(take(directionIdx));

    const { platform, scope } = parsePlatformAndScope(
      take(platformIdx),
      take(personalIdx),
      take(umbrellaIdx)
    );
    rows.push({
      id: `import-${i}`,
      platform,
      accountScope: scope,
      accountHolder: perRow ? handler.trim() : holderName,
      ...(perRow ? { country: country.trim() } : {}),
      url: normalizeAccountUrl(platform, url),
      category: parsedCategory || rawCategory,
      username,
      email: cleanEmail(take(emailIdx)),
      accountPassword: password,
      emailPassword: password,
      mobileNumber: take(mobileIdx),
      status: parseStatus(take(statusIdx)),
    });
  }

  if (otherHandlers.size > 0 && !perRow) {
    warnings.push(
      `Some rows list a different handler (${[...otherHandlers].join(", ")}). They will still be imported for ${holderName}.`
    );
  }
  if (otherCountries.size > 1 && !perRow) {
    warnings.push(
      `The sheet lists more than one country (${[...otherCountries].join(", ")}). The country you selected will be used.`
    );
  }

  const language = languages.find((value) => isSetupLanguage(value)) ?? "";
  const unrecognizedLanguage = languages.find((value) => value && !isSetupLanguage(value));
  if (unrecognizedLanguage) {
    warnings.push(
      `Language "${unrecognizedLanguage}" is not recognized and will be left empty.`
    );
  }

  if (!rows.length) {
    warnings.push("No account rows were found in the spreadsheet.");
  }

  return { language, warnings, rows };
}

export function validateBulkImportDraftRow(
  row: BulkImportAccountDraft
): string | null {
  const warnings = bulkImportRowWarnings(row);
  return warnings[0] ?? null;
}

export function bulkImportRowFieldErrors(
  row: BulkImportAccountDraft
): BulkImportRowFieldErrors {
  const errors: BulkImportRowFieldErrors = {};
  if (
    !row.platform ||
    !(PLATFORMS.includes(row.platform as Platform) || isMainOnlyPlatform(row.platform))
  ) {
    errors.platform = "Select a platform.";
    return errors;
  }

  const parsed = setupAccountFieldsSchemaFor(row.platform).safeParse({
    accountHolder: row.accountHolder,
    url: row.url,
    category: row.category,
    username: row.username,
    email: row.email,
    accountPassword: row.accountPassword,
    emailPassword: row.emailPassword,
    mobileNumber: row.mobileNumber,
  });

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key !== "string") continue;
      if (errors[key as keyof BulkImportRowFieldErrors]) continue;
      errors[key as keyof BulkImportRowFieldErrors] = issue.message;
    }
  }

  return errors;
}

export function getBulkImportStrictValidation(
  rows: BulkImportAccountDraft[],
  language: string
): BulkImportStrictValidation {
  const languageError = isSetupLanguage(language)
    ? null
    : "Select a valid language.";
  const rowFieldErrors: Record<string, BulkImportRowFieldErrors> = {};
  const blockingMessages: string[] = [];
  const seenUrls = new Map<string, string>();

  const platformRows = rows.filter((row) => row.platform);
  if (!platformRows.length) {
    blockingMessages.push("Add at least one row with a platform.");
  }

  for (const row of rows) {
    if (!row.platform) continue;

    const fieldErrors = bulkImportRowFieldErrors(row);
    const url = row.url.trim();
    if (
      url &&
      isValidAccountUrl(url) &&
      (!isCorePlatform(row.platform) || isPlatformAccountUrl(row.platform, url))
    ) {
      const key = accountUrlKey(row.platform as Platform, url);
      const firstRowId = seenUrls.get(key);
      if (firstRowId) {
        fieldErrors.url = "Same URL used twice.";
        rowFieldErrors[firstRowId] = {
          ...(rowFieldErrors[firstRowId] ?? {}),
          url: "Same URL used twice.",
        };
      } else {
        seenUrls.set(key, row.id);
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      rowFieldErrors[row.id] = {
        ...(rowFieldErrors[row.id] ?? {}),
        ...fieldErrors,
      };
    }
  }

  const invalidRowCount = Object.keys(rowFieldErrors).length;
  if (invalidRowCount > 0) {
    blockingMessages.push(
      `Fix all highlighted issues in ${invalidRowCount} row${
        invalidRowCount === 1 ? "" : "s"
      } before importing.`
    );
  }
  if (languageError) {
    blockingMessages.push(languageError);
  }

  return {
    languageError,
    rowFieldErrors,
    blockingMessages,
    canImport:
      blockingMessages.length === 0 &&
      platformRows.length > 0 &&
      invalidRowCount === 0,
  };
}

/**
 * Problems in what was entered on one row. Empty cells are fine (they can be
 * finished later); a wrong value is not: the import is blocked until it is fixed.
 */
export function bulkImportRowIssues(
  row: BulkImportAccountDraft
): BulkImportRowFieldErrors {
  const issues: BulkImportRowFieldErrors = {};
  if (!row.platform || !(isCorePlatform(row.platform) || isMainOnlyPlatform(row.platform))) {
    issues.platform = "Select a platform or remove this row.";
  }
  const url = normalizeAccountUrl(row.platform, row.url);
  if (url) {
    if (!isValidAccountUrl(url)) {
      issues.url = "URL is invalid. Fix it or clear it.";
    } else if (
      row.platform &&
      isCorePlatform(row.platform) &&
      !isPlatformAccountUrl(row.platform, url)
    ) {
      issues.url = `${platformUrlErrorMessage(row.platform)} Fix it or clear it.`;
    }
  }
  if (row.category.trim() && !isSetupCategory(row.category.trim())) {
    issues.category = "Category is invalid. Pick one from the list.";
  }
  if (row.email.trim() && !isValidAccountEmail(cleanEmail(row.email))) {
    issues.email = "Email is invalid. Fix it or clear it.";
  }
  return issues;
}

export function bulkImportRowWarnings(row: BulkImportAccountDraft): string[] {
  return Object.values(bulkImportRowIssues(row)).filter(Boolean) as string[];
}

/** Every row that must be fixed before importing (incl. the same URL twice). */
export function bulkImportBlockingIssues(
  rows: BulkImportAccountDraft[]
): Record<string, BulkImportRowFieldErrors> {
  const byRow: Record<string, BulkImportRowFieldErrors> = {};
  const seenUrls = new Map<string, string>();
  for (const row of rows) {
    const issues = bulkImportRowIssues(row);
    const url = normalizeAccountUrl(row.platform, row.url);
    if (url && row.platform && !issues.url && !issues.platform) {
      const key = accountUrlKey(row.platform as Platform, url);
      const firstId = seenUrls.get(key);
      if (firstId) {
        issues.url = "Same URL used twice.";
        byRow[firstId] = { ...(byRow[firstId] ?? {}), url: "Same URL used twice." };
      } else {
        seenUrls.set(key, row.id);
      }
    }
    if (Object.keys(issues).length > 0) {
      byRow[row.id] = { ...(byRow[row.id] ?? {}), ...issues };
    }
  }
  return byRow;
}

export function sanitizeBulkImportRow(
  row: BulkImportAccountDraft,
  holderName: string
): BulkImportAccountDraft {
  const platform =
    row.platform && (isCorePlatform(row.platform) || isMainOnlyPlatform(row.platform))
      ? row.platform
      : "";
  let url = normalizeAccountUrl(platform, row.url);
  if (
    url &&
    (!isValidAccountUrl(url) ||
      (platform && isCorePlatform(platform) && !isPlatformAccountUrl(platform, url)))
  ) {
    url = "";
  }
  const category = isSetupCategory(row.category.trim())
    ? row.category.trim()
    : "";
  const email = isValidAccountEmail(cleanEmail(row.email)) ? cleanEmail(row.email) : "";

  return {
    ...row,
    platform,
    accountHolder: row.accountHolder.trim() || holderName,
    url,
    category,
    username: row.username.trim(),
    email,
    accountPassword: row.accountPassword,
    emailPassword: row.emailPassword,
    mobileNumber: row.mobileNumber.trim(),
  };
}

/**
 * Holder option value. The country is part of it: a shared employee is listed
 * once per country, and each entry must stay its own choice.
 */
export function bulkImportHolderKey(
  source: "temp" | "alphaa",
  id: number,
  country?: string | null
) {
  return `${source}:${id}:${country?.trim() ?? ""}`;
}

export function parseBulkImportHolderKey(value: string): {
  source: "temp" | "alphaa";
  id: number;
} | null {
  const match = value.match(/^(temp|alphaa):(\d+)$/);
  if (!match) return null;
  return { source: match[1] as "temp" | "alphaa", id: Number(match[2]) };
}

export function bulkImportHolderCountry(country: string | null | undefined) {
  return baseCountryFromDisplay(country?.trim() || "");
}

export function alphaaLegacyPlatformFields(platform: Platform) {
  if (platform === "facebook_umbrella") {
    return { platform: "facebook", personal: false, umberlla: true };
  }
  if (platform === "facebook_personal") {
    return { platform: "facebook", personal: true, umberlla: false };
  }
  if (platform === "x") {
    return { platform: "twitter", personal: true, umberlla: false };
  }
  return { platform, personal: true, umberlla: false };
}

export function countBulkImportTargets(rows: BulkImportAccountDraft[]) {
  const counts: Record<Platform, number> = {
    x: 0,
    facebook_personal: 0,
    facebook_umbrella: 0,
    instagram: 0,
    tiktok: 0,
  };
  for (const row of rows) {
    if (row.platform && isCorePlatform(row.platform)) {
      counts[row.platform] += 1;
    }
  }
  return counts;
}
