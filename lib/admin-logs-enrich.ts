/*
 * Turns stored Activity entries into something a person can read: ids become
 * names and handles ("account #421" -> "X @handle"), codes become labels, and
 * each entry gets a subject line (which account / person it is about).
 * Works for old entries too, because it reads names at view time.
 */

import { query } from "@/lib/db";
import { employmentStatusLabel } from "@/lib/employment-status";
import { PLATFORM_LABELS } from "@/lib/platform-config";
import { regionDisplayLabel } from "@/lib/project-labels";
import { ROLE_LABELS } from "@/lib/role-hierarchy";
import type { LogChange } from "@/lib/orbit-log-snapshots";
import type { OrbitActionLogRow, OrbitLogEntry, OrbitLogFact } from "@/types/logs";

type Person = {
  id: number;
  full_name: string;
  role: string;
  region: string | null;
  country: string | null;
};

type Account = {
  id: number;
  user_id: number | null;
  platform: string;
  username: string | null;
  account_name: string | null;
  assigned_region: string | null;
  assigned_country: string | null;
};

type Growth = {
  id: number;
  social_media_account_id: number | null;
  user_id: number | null;
  submission_date: Date | string | null;
};

type Lookup = {
  people: Map<number, Person>;
  accounts: Map<number, Account>;
  growth: Map<number, Growth>;
};

const PLATFORM_CODES = Object.keys(PLATFORM_LABELS);

/** Keys that only hold ids or internals; their meaning is shown another way. */
const HIDDEN_KEYS = new Set([
  "userId",
  "employeeId",
  "viewedUserId",
  "accountId",
  "accountIds",
  "growthId",
  "table",
  "source",
  "changes",
]);

const KEY_LABELS: Record<string, string> = {
  is_active: "Dashboard access",
  isActive: "Dashboard access",
  isSpare: "Spare",
  isShared: "Shared",
  employment_status: "Status",
  employee_code: "Employee code",
  mustChangePassword: "Must change password at next sign-in",
  region: "Project",
  replacedAccounts: "Accounts replaced",
  createdEmployees: "New employees created",
  keptAndUpdated: "Kept and updated",
  skippedDuplicates: "Skipped duplicates",
  handlers: "Account holders",
  pages: "Pages allowed",
  inserted: "Accounts submitted",
  amount: "Deduction",
  tabRows: "Rows per tab",
};

function num(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** "Ayat Mostafa (#421)" -> 421 */
function idInLabel(value: unknown): number | null {
  const match = /\(#(\d+)\)\s*$/.exec(str(value));
  return match ? Number(match[1]) : null;
}

/** "Ayat Mostafa (#421)" -> "Ayat Mostafa" */
function stripId(value: string): string {
  return value.replace(/\s*\(#\d+\)\s*$/, "");
}

function platformLabel(code: string): string {
  return PLATFORM_LABELS[code as keyof typeof PLATFORM_LABELS] ?? code;
}

function roleLabel(role: string): string {
  return ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role;
}

function place(region: string | null | undefined, country: string | null | undefined): string {
  return [region ? regionDisplayLabel(region) : "", country ?? ""].filter(Boolean).join(" · ");
}

function handle(account: Account): string {
  const name = (account.username || account.account_name || "").trim();
  if (!name) return "";
  return name.startsWith("@") ? name : `@${name}`;
}

function accountLabel(account: Account): string {
  return [platformLabel(account.platform), handle(account)].filter(Boolean).join(" ");
}

function personIdOf(details: Record<string, unknown> | null): number | null {
  if (!details) return null;
  return (
    num(details.userId) ??
    num(details.employeeId) ??
    num(details.viewedUserId) ??
    idInLabel(details.holder) ??
    idInLabel(details.employee)
  );
}

async function loadLookup(rows: OrbitActionLogRow[]): Promise<Lookup> {
  const personIds = new Set<number>();
  const accountIds = new Set<number>();
  const growthIds = new Set<number>();

  for (const row of rows) {
    const d = row.details;
    if (!d) continue;
    const person = personIdOf(d);
    if (person) personIds.add(person);
    const account = num(d.accountId);
    if (account) accountIds.add(account);
    if (Array.isArray(d.accountIds)) {
      for (const id of d.accountIds.slice(0, 50)) {
        const n = num(id);
        if (n) accountIds.add(n);
      }
    }
    const growth = num(d.growthId);
    if (growth) growthIds.add(growth);
  }
  for (const id of extractIds(rows)) personIds.add(id);

  const lookup: Lookup = { people: new Map(), accounts: new Map(), growth: new Map() };
  try {
    if (growthIds.size) {
      const found = await query<Growth>(
        `SELECT id, social_media_account_id, user_id, submission_date
           FROM temp_growth WHERE id = ANY($1::int[])`,
        [[...growthIds]]
      );
      for (const g of found) {
        lookup.growth.set(g.id, g);
        if (g.social_media_account_id) accountIds.add(g.social_media_account_id);
        if (g.user_id) personIds.add(g.user_id);
      }
    }
    if (accountIds.size) {
      const found = await query<Account>(
        `SELECT id, user_id, platform, username, account_name, assigned_region, assigned_country
           FROM temp_social_media_accounts WHERE id = ANY($1::int[])`,
        [[...accountIds]]
      );
      for (const a of found) {
        lookup.accounts.set(a.id, a);
        if (a.user_id) personIds.add(a.user_id);
      }
    }
    if (personIds.size) {
      const found = await query<Person>(
        `SELECT id, full_name, role, region, country FROM temp_users WHERE id = ANY($1::int[])`,
        [[...personIds]]
      );
      for (const p of found) lookup.people.set(p.id, p);
    }
  } catch (error) {
    console.error("activity log lookup failed", error);
  }
  return lookup;
}

/** "#12" style ids written into summaries ("for #12", "user 12"). */
function extractIds(rows: OrbitActionLogRow[]): number[] {
  const ids: number[] = [];
  for (const row of rows) {
    for (const match of row.summary.matchAll(/(?:employee #|for #|user )(\d+)\b/gi)) {
      ids.push(Number(match[1]));
    }
  }
  return ids;
}

function personName(lookup: Lookup, id: number): string {
  return lookup.people.get(id)?.full_name ?? `#${id} (since removed)`;
}

function accountName(lookup: Lookup, id: number, details: Record<string, unknown> | null): string {
  const account = lookup.accounts.get(id);
  if (account) return accountLabel(account);
  return str(details?.account) || `#${id} (since deleted)`;
}

/** "facebook_personal account #12" (old entries): the handle already names the platform. */
const PLATFORM_ACCOUNT_ID = new RegExp(
  String.raw`\b(?:(?:${PLATFORM_CODES.join("|")}) )?(account) #(\d+)`,
  "gi"
);

/** Replace ids in the stored sentence with names and handles. */
function readableSummary(row: OrbitActionLogRow, lookup: Lookup): string {
  const d = row.details;
  let text = row.summary;

  text = text.replace(/\b(submission) #(\d+)/gi, (_, word: string, id: string) => {
    const growth = lookup.growth.get(Number(id));
    const account = growth?.social_media_account_id
      ? lookup.accounts.get(growth.social_media_account_id)
      : undefined;
    if (!account) return `${word}`;
    const holder = account.user_id ? lookup.people.get(account.user_id)?.full_name : "";
    return `${word} for ${accountLabel(account)}${holder ? ` (${holder})` : ""}`;
  });
  text = text.replace(PLATFORM_ACCOUNT_ID, (_, word: string, id: string) =>
    `${word} ${accountName(lookup, Number(id), d)}`
  );
  text = text.replace(
    /\bstatus to (active|on_hold|deactivated)\b/g,
    (_, status: string) => `status to ${employmentStatusLabel(status)}`
  );
  text = text.replace(/\b(employee) #(\d+)/gi, (_, word: string, id: string) =>
    `${word} ${personName(lookup, Number(id))}`
  );
  text = text.replace(/\bfor #(\d+)/gi, (_, id: string) => `for ${personName(lookup, Number(id))}`);
  text = text.replace(/\buser (\d+)\b/gi, (_, id: string) => personName(lookup, Number(id)));
  // "Created x account" -> "Created X account"
  text = text.replace(
    new RegExp(`\\b(${PLATFORM_CODES.join("|")})(?= account)`, "g"),
    (code: string) => platformLabel(code)
  );
  text = text.replace(/\bAlphaa\b/g, "Main");
  return text;
}

function subjectOf(row: OrbitActionLogRow, lookup: Lookup): OrbitLogEntry["subject"] {
  const d = row.details;
  const growth = num(d?.growthId) ? lookup.growth.get(num(d?.growthId)!) : undefined;
  const accountId = num(d?.accountId) ?? growth?.social_media_account_id ?? null;
  const account = accountId ? lookup.accounts.get(accountId) : undefined;
  if (account) {
    const holder = account.user_id ? lookup.people.get(account.user_id) : undefined;
    return {
      title: accountLabel(account),
      meta: [
        holder?.full_name,
        place(account.assigned_region ?? holder?.region, account.assigned_country ?? holder?.country),
      ]
        .filter(Boolean)
        .join(" · "),
    };
  }
  if (accountId && str(d?.account)) {
    return { title: str(d?.account), meta: [str(d?.holder), "Deleted"].filter(Boolean).join(" · ") };
  }
  const personId = personIdOf(d);
  const person = personId ? lookup.people.get(personId) : undefined;
  if (person) {
    return {
      title: person.full_name,
      meta: [roleLabel(person.role), place(person.region, person.country)].filter(Boolean).join(" · "),
    };
  }
  if (personId && str(d?.name)) {
    return { title: str(d?.name), meta: "Deleted" };
  }
  return null;
}

function factValue(key: string, value: unknown, lookup: Lookup): string {
  if (value === null || value === undefined || value === "") return "—";
  if (key === "is_active" || key === "isActive") return value ? "On" : "Off";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (key === "employment_status") return employmentStatusLabel(String(value));
  if (key === "role") return roleLabel(String(value));
  if (key === "platform") return platformLabel(String(value));
  if (key === "region" || key === "project") return regionDisplayLabel(String(value));
  if (key === "holder" || key === "employee") return stripId(String(value));
  if (key === "pages" && typeof value === "number") return `${value} ${value === 1 ? "page" : "pages"}`;
  if (key === "tabRows" && Array.isArray(value)) {
    return value
      .map((item) => {
        const t = item as { tab?: string; rows?: number };
        return `${t.tab ?? "?"} ${t.rows ?? 0}`;
      })
      .join(" · ");
  }
  if (key === "places" && Array.isArray(value)) {
    return (
      value
        .map((item) => {
          const p = item as { region?: string; country?: string };
          return place(p.region, p.country);
        })
        .filter(Boolean)
        .join(", ") || "—"
    );
  }
  if (Array.isArray(value)) return value.map((item) => factValue("", item, lookup)).join(", ");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${PLATFORM_CODES.includes(k) ? platformLabel(k) : k} ${factValue(k, v, lookup)}`)
      .join(" · ");
  }
  return String(value);
}

function factLabel(key: string): string {
  if (KEY_LABELS[key]) return KEY_LABELS[key];
  const words = key.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

function factsOf(
  row: OrbitActionLogRow,
  lookup: Lookup,
  subjectTitle: string | undefined
): OrbitLogFact[] {
  const d = row.details ?? {};
  const facts: OrbitLogFact[] = [];

  if (str(d.source) === "alphaa") facts.push({ label: "Project", value: "Main" });

  // Account targets saved as separate target_* keys.
  const targets: string[] = [];
  for (const code of PLATFORM_CODES) {
    const value = d[`target_${code}_count`];
    if (value !== undefined) targets.push(`${platformLabel(code)} ${value}`);
  }
  if (targets.length) facts.push({ label: "Account targets", value: targets.join(" · ") });

  if (Array.isArray(d.accountIds) && d.accountIds.length) {
    const names = d.accountIds
      .map((id) => num(id))
      .filter((id): id is number => id !== null)
      .map((id) => accountName(lookup, id, null));
    facts.push({
      label: names.length === 1 ? "Account" : "Accounts",
      value: names.slice(0, 20).join(", ") + (names.length > 20 ? ` and ${names.length - 20} more` : ""),
    });
  }

  for (const [key, value] of Object.entries(d)) {
    if (HIDDEN_KEYS.has(key) || key.startsWith("target_")) continue;
    // Already the entry's subject line.
    if ((key === "name" || key === "account") && str(value) === subjectTitle) continue;
    const tone =
      key === "result"
        ? value === "Failed" || value === "Problem"
          ? "bad"
          : "good"
        : undefined;
    facts.push({ label: factLabel(key), value: factValue(key, value, lookup), tone });
  }
  return facts;
}

function changesOf(row: OrbitActionLogRow): LogChange[] {
  const raw = row.details?.changes;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is LogChange =>
      !!item && typeof item === "object" && "field" in item && "from" in item && "to" in item
  );
}

/** Ready-to-read Activity entries for the table. */
export async function enrichLogs(rows: OrbitActionLogRow[]): Promise<OrbitLogEntry[]> {
  const lookup = await loadLookup(rows);
  return rows.map((row) => {
    const subject = subjectOf(row, lookup);
    const facts = factsOf(row, lookup, subject?.title);
    return {
      id: row.id,
      createdAt: row.createdAt,
      actorId: row.actorId,
      actorName: row.actorName,
      actorEmail: row.actorEmail,
      actorRole: row.actorRole ? roleLabel(row.actorRole) : "",
      action: row.action,
      resource: row.resource,
      summary: readableSummary(row, lookup),
      subject,
      facts,
      changes: changesOf(row),
      failed: row.details?.result === "Failed",
    };
  });
}
