import {
  ACCOUNT_HEALTH_LABELS,
  AUTO_FIXED_ISSUES,
  MUST_FIX_ISSUES,
} from "@/lib/account-health-rules";
import { query } from "@/lib/db";
import { accountLinkKey, cleanAccountUrl } from "@/lib/account-link-clean";
import { isPlatformAccountUrl, isValidAccountUrl } from "@/lib/setup-schema";
import { opScopeIncludes } from "@/lib/op-scope";
import { sameProjectSql } from "@/lib/project-region-sql";
import { TEMP_USER_SLICES, accountInSliceSql } from "@/lib/shared-employee-sql";
import { extractPlatformLabel } from "@/lib/admin-extract-platform";
import type { OpAccessScope } from "@/types/admin";
import type { Platform } from "@/types/db";
import type {
  AccountHealthData,
  AccountHealthDismissal,
  AccountHealthFilters,
  AccountHealthIssue,
  AccountHealthIssueKey,
  AccountHealthRow,
} from "@/types/account-health";

/**
 * Data health: every account (projects and Main) checked for wrong or missing
 * data and for duplicates across all projects. Worked out live, so a fixed
 * account drops off at once. Only "not a problem" marks are stored
 * (temp_account_health_dismissals).
 */

export { ACCOUNT_HEALTH_LABELS, AUTO_FIXED_ISSUES, MUST_FIX_ISSUES };

const ISSUE_ORDER = Object.keys(ACCOUNT_HEALTH_LABELS) as AccountHealthIssueKey[];

export function isAccountHealthIssueKey(value: string): value is AccountHealthIssueKey {
  return (ISSUE_ORDER as string[]).includes(value);
}

type SourceRow = {
  account_id: number;
  platform: Platform;
  account_name: string;
  username: string | null;
  account_url: string | null;
  account_email: string | null;
  mobile_number: string | null;
  category: string | null;
  no_password: boolean;
  no_email_password: boolean;
  status: string;
  holder_id: number;
  holder_name: string;
  holder_active: boolean;
  country: string | null;
  region: string | null;
  manager_id: number | null;
  manager_name: string | null;
};

/**
 * Every account with its holder's place and Country Manager (the holder's
 * manager, else their team lead's, else the CM covering that country in the
 * same project). Passwords are never read, only whether they are empty.
 */
async function fetchSourceRows(): Promise<SourceRow[]> {
  return query<SourceRow>(
    `SELECT a.id AS account_id,
            a.platform,
            a.account_name,
            a.username,
            a.account_url,
            a.account_email,
            a.mobile_number,
            a.category,
            COALESCE(a.account_password, '') = '' AS no_password,
            COALESCE(a.email_password, '') = '' AS no_email_password,
            a.status,
            u.id AS holder_id,
            u.full_name AS holder_name,
            (u.is_active = TRUE AND COALESCE(u.employment_status, 'active') <> 'deactivated') AS holder_active,
            u.country,
            u.region,
            cm.id AS manager_id,
            cm.full_name AS manager_name
       FROM temp_social_media_accounts a
       JOIN ${TEMP_USER_SLICES} u
         ON u.id = a.user_id AND ${accountInSliceSql("a", "u")}
       LEFT JOIN temp_users tl ON tl.id = u.team_lead_id AND tl.role = 'team_lead'
       LEFT JOIN LATERAL (
         SELECT m.id
           FROM temp_manager_countries mc
           JOIN temp_users m ON m.id = mc.user_id
          WHERE m.role = 'manager'
            AND m.is_active = TRUE
            AND mc.country = u.country
            AND ${sameProjectSql("m.region", "u.region")}
          ORDER BY m.id ASC
          LIMIT 1
       ) covering ON u.manager_id IS NULL AND tl.manager_id IS NULL
       LEFT JOIN temp_users cm ON cm.id = COALESCE(u.manager_id, tl.manager_id, covering.id)
      ORDER BY u.country ASC NULLS LAST, u.full_name ASC, a.platform ASC, a.id ASC`
  );
}

async function fetchDismissals(): Promise<Map<string, AccountHealthDismissal>> {
  const map = new Map<string, AccountHealthDismissal>();
  try {
    const rows = await query<{
      account_id: number;
      issue: string;
      note: string;
      by_name: string | null;
      dismissed_at: Date | string;
    }>(
      `SELECT d.account_id, d.issue, d.note, u.full_name AS by_name, d.dismissed_at
         FROM temp_account_health_dismissals d
         LEFT JOIN temp_users u ON u.id = d.dismissed_by`
    );
    for (const row of rows) {
      map.set(`${row.account_id}:${row.issue}`, {
        note: row.note,
        byName: row.by_name,
        at: new Date(row.dismissed_at).toISOString(),
      });
    }
  } catch {
    // Table not there yet (migration 0034): nothing marked.
  }
  return map;
}

const CORE_PLATFORMS = ["x", "facebook_personal", "facebook_umbrella", "instagram", "tiktok"];
const isCorePlatform = (platform: string): platform is Platform => CORE_PLATFORMS.includes(platform);

const blank = (value: string | null | undefined) => !(value ?? "").trim();

/** Wrong email: spaces, no @, or not name@domain.tld. */
function emailIsWrong(value: string) {
  return /\s/.test(value) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function mobileKey(value: string | null) {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length >= 6 ? digits : "";
}

function linkKey(row: SourceRow) {
  if (blank(row.account_url)) return "";
  return isCorePlatform(row.platform)
    ? accountLinkKey(row.platform, row.account_url)
    : (row.account_url ?? "").trim().toLowerCase().replace(/\/+$/, "");
}

function placeLabel(row: SourceRow) {
  return [row.holder_name, row.country].filter(Boolean).join(", ");
}

/** "Same link is on: Ali, Kenya · X; Sara, Chad · Instagram" — up to 3 others. */
function othersDetail(self: SourceRow, others: SourceRow[], withPlatform: boolean, prefix: string) {
  const list = others.filter((other) => other.account_id !== self.account_id);
  if (!list.length) return null;
  const shown = list.slice(0, 3).map((other) =>
    withPlatform ? `${placeLabel(other)} · ${extractPlatformLabel(other.platform)}` : placeLabel(other)
  );
  const more = list.length > 3 ? ` +${list.length - 3} more` : "";
  return `${prefix}: ${shown.join("; ")}${more}`;
}

function groupBy(rows: SourceRow[], keyOf: (row: SourceRow) => string) {
  const groups = new Map<string, SourceRow[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return groups;
}

/** Problems on every account (dismissed ones included, marked). */
export async function computeAccountHealth(): Promise<AccountHealthRow[]> {
  const [rows, dismissals] = await Promise.all([fetchSourceRows(), fetchDismissals()]);

  const byLink = groupBy(rows, linkKey);
  const byName = groupBy(rows, (row) => {
    const name = (row.account_name ?? "").trim().toLowerCase().replace(/^@/, "");
    return name ? `${row.platform}:${name}` : "";
  });
  const byUsername = groupBy(rows, (row) => {
    const name = (row.username ?? "").trim().toLowerCase().replace(/^@/, "");
    return name ? `${row.platform}:${name}` : "";
  });
  const byEmail = groupBy(rows, (row) => (row.account_email ?? "").trim().toLowerCase());
  const byMobile = groupBy(rows, (row) => mobileKey(row.mobile_number));

  const otherPeople = (row: SourceRow, group: SourceRow[] | undefined) =>
    (group ?? []).filter((other) => other.holder_id !== row.holder_id);

  return rows.map((row) => {
    const found: { key: AccountHealthIssueKey; detail: string | null }[] = [];
    const add = (key: AccountHealthIssueKey, detail: string | null = null) =>
      found.push({ key, detail });

    // Link
    const url = (row.account_url ?? "").trim();
    if (!url) {
      add("link_missing");
    } else if (isCorePlatform(row.platform)) {
      const clean = cleanAccountUrl(row.platform, url);
      let path = "";
      try {
        path = new URL(clean).pathname.replace(/\/+$/, "");
      } catch {
        path = "";
      }
      if (isValidAccountUrl(clean) && !path) add("link_homepage");
      else if (!isPlatformAccountUrl(row.platform, clean))
        add("link_wrong_site", `This is a ${extractPlatformLabel(row.platform)} account, but the link is not a ${extractPlatformLabel(row.platform)} link`);
      else if (clean !== url) add("link_extra", `It will be saved as ${clean}`);
    }
    const sameLink = byLink.get(linkKey(row)) ?? [];
    if (sameLink.length > 1) add("link_duplicate", othersDetail(row, sameLink, true, "Same link is on"));

    // Same account name / username on the same platform (any person).
    const nameKey = (row.account_name ?? "").trim().toLowerCase().replace(/^@/, "");
    const userKey = (row.username ?? "").trim().toLowerCase().replace(/^@/, "");
    const sameName = [
      ...(nameKey ? byName.get(`${row.platform}:${nameKey}`) ?? [] : []),
      ...(userKey ? byUsername.get(`${row.platform}:${userKey}`) ?? [] : []),
    ];
    const sameNameOthers = [...new Map(sameName.map((other) => [other.account_id, other])).values()];
    // Same link already says it: don't flag the same pair twice.
    const linkIds = new Set(sameLink.map((other) => other.account_id));
    if (sameNameOthers.some((other) => other.account_id !== row.account_id && !linkIds.has(other.account_id))) {
      add("name_duplicate", othersDetail(row, sameNameOthers.filter((other) => !linkIds.has(other.account_id)), false, "Same name is on"));
    }

    // Email: one person may use it on several accounts; another person may not.
    const email = row.account_email ?? "";
    if (blank(email)) add("email_missing");
    else if (emailIsWrong(email))
      add("email_invalid", /\s/.test(email) ? "It has a space in it" : "It needs a name, an @ and a domain, like name@gmail.com");
    else {
      const others = otherPeople(row, byEmail.get(email.trim().toLowerCase()));
      if (others.length) add("email_other_person", othersDetail(row, others, true, "Also used by"));
    }

    const mobile = mobileKey(row.mobile_number);
    const mobileText = row.mobile_number ?? "";
    if (blank(mobileText)) add("mobile_missing");
    else if (/[a-z]/i.test(mobileText)) add("mobile_invalid", "It has letters in it");
    else if (mobileText.replace(/\D/g, "").length < 7) add("mobile_invalid", "It is too short to be a phone number");
    else if (mobile) {
      const others = otherPeople(row, byMobile.get(mobile));
      if (others.length) add("mobile_other_person", othersDetail(row, others, true, "Also used by"));
    }

    if (row.no_password) add("password_missing");
    if (row.no_email_password) add("email_password_missing");
    if (blank(row.category)) add("category_missing");
    if (!row.holder_active && row.status === "active") add("holder_suspended");

    const issues: AccountHealthIssue[] = found.map(({ key, detail }) => ({
      key,
      label: ACCOUNT_HEALTH_LABELS[key],
      detail,
      dismissed: dismissals.get(`${row.account_id}:${key}`) ?? null,
    }));

    return {
      accountId: row.account_id,
      platform: row.platform,
      accountName: row.account_name,
      username: row.username,
      accountUrl: row.account_url,
      holderId: row.holder_id,
      holderName: row.holder_name,
      country: row.country,
      region: row.region,
      managerId: row.manager_id,
      managerName: row.manager_name,
      issues,
    };
  });
}

export const openIssues = (row: AccountHealthRow) =>
  row.issues.filter((issue) => !issue.dismissed);

/** Accounts in an Operation Manager's projects and countries (all for admin / HOO). */
export function healthRowsInScope(rows: AccountHealthRow[], scope: OpAccessScope | null) {
  return scope ? rows.filter((row) => opScopeIncludes(scope, row.region, row.country)) : rows;
}

export function parseAccountHealthFilters(
  params: Record<string, string | undefined>
): AccountHealthFilters {
  const issue = params.issue ?? "";
  return {
    issue: isAccountHealthIssueKey(issue) ? issue : "",
    country: params.country ?? "",
    q: params.q ?? "",
    dismissed: params.dismissed === "1",
    managerId: Number(params.manager) || null,
  };
}

const ROW_LIMIT = 500;

async function fetchLastRun(): Promise<AccountHealthData["lastRun"]> {
  try {
    const rows = await query<{ created_at: Date | string; cleaned: string | null }>(
      `SELECT created_at, details->>'cleaned' AS cleaned
         FROM temp_action_logs
        WHERE action = 'check' AND resource = 'data_health' AND details ? 'cleaned'
        ORDER BY created_at DESC
        LIMIT 1`
    );
    const row = rows[0];
    return row
      ? { at: new Date(row.created_at).toISOString(), cleaned: Number(row.cleaned ?? 0) }
      : null;
  } catch {
    return null;
  }
}

/** The admin Data health page, limited to an OP's projects and countries. */
export async function fetchAccountHealthPage(
  filters: AccountHealthFilters,
  scope: OpAccessScope | null
): Promise<AccountHealthData> {
  const [all, lastRun] = await Promise.all([computeAccountHealth(), fetchLastRun()]);
  let rows = healthRowsInScope(all, scope);

  let manager: AccountHealthData["manager"] = null;
  if (filters.managerId) {
    rows = rows.filter((row) => row.managerId === filters.managerId);
    manager = {
      id: filters.managerId,
      name: rows[0]?.managerName ?? "Country Manager",
    };
  }

  const countries = [...new Set(rows.map((row) => row.country).filter(Boolean) as string[])].sort(
    (a, b) => a.localeCompare(b)
  );
  const totalAccounts = rows.length;
  const flagged = rows.filter((row) => row.issues.length > 0);

  const issueCounts = new Map<AccountHealthIssueKey, number>();
  const managers = new Map<string, AccountHealthData["byManager"][number]>();
  let openProblems = 0;
  let dismissedProblems = 0;
  for (const row of flagged) {
    const open = openIssues(row);
    openProblems += open.length;
    dismissedProblems += row.issues.length - open.length;
    for (const issue of open) issueCounts.set(issue.key, (issueCounts.get(issue.key) ?? 0) + 1);
    if (!open.length) continue;
    const key = String(row.managerId ?? "none");
    const item = managers.get(key) ?? {
      managerId: row.managerId,
      managerName: row.managerName ?? "No Country Manager",
      accounts: 0,
      problems: 0,
    };
    item.accounts += 1;
    item.problems += open.length;
    managers.set(key, item);
  }

  const q = filters.q.trim().toLowerCase();
  const matching = flagged.filter((row) => {
    const shown = filters.dismissed ? row.issues : openIssues(row);
    if (!shown.length) return false;
    if (filters.issue && !shown.some((issue) => issue.key === filters.issue)) return false;
    if (filters.country && row.country !== filters.country) return false;
    if (q) {
      const hay = [row.holderName, row.username, row.accountName, row.accountUrl, row.managerName]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return {
    totalAccounts,
    accountsWithProblems: flagged.filter((row) => openIssues(row).length > 0).length,
    openProblems,
    dismissedProblems,
    byIssue: ISSUE_ORDER.filter((key) => issueCounts.get(key)).map((key) => ({
      key,
      label: ACCOUNT_HEALTH_LABELS[key],
      count: issueCounts.get(key) ?? 0,
    })),
    byManager: [...managers.values()].sort((a, b) => b.problems - a.problems),
    rows: matching.slice(0, ROW_LIMIT),
    matching: matching.length,
    countries,
    manager,
    lastRun,
  };
}

/** A Country Manager's own accounts that have problems (dismissed ones too). */
export async function fetchManagerAccountHealth(accountIds: number[]): Promise<AccountHealthRow[]> {
  if (!accountIds.length) return [];
  const ids = new Set(accountIds);
  try {
    return (await computeAccountHealth()).filter(
      (row) => ids.has(row.accountId) && row.issues.length > 0
    );
  } catch (error) {
    console.error("data health failed", error);
    return [];
  }
}
