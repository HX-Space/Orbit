/*
 * Before / after snapshots for the Activity log, so an edit can say what changed
 * ("Status: active → suspended") and a delete still names what was removed.
 * Passwords are never read here.
 */

import { queryOne } from "@/lib/db";
import { employmentStatusLabel } from "@/lib/employment-status";
import { PLATFORM_LABELS } from "@/lib/platform-config";
import { regionDisplayLabel } from "@/lib/project-labels";
import { ROLE_LABELS } from "@/lib/role-hierarchy";

export type LogSnapshot = Record<string, string>;
export type LogChange = { field: string; from: string; to: string };

/** Column alias -> label shown in the log. */
const ACCOUNT_FIELDS: Record<string, string> = {
  holder: "Holder",
  platform: "Platform",
  username: "Username",
  account_name: "Account name",
  account_handle: "Account holder name",
  account_url: "Link",
  category: "Category",
  account_email: "Account email",
  mobile_number: "Mobile number",
  status: "Status",
  account_scope: "Scope",
  is_spare: "Spare",
  counts_for: "Counts for",
  bio: "Bio",
};

const PERSON_FIELDS: Record<string, string> = {
  full_name: "Name",
  email: "Email",
  phone: "Phone",
  role: "Role",
  project: "Project",
  country: "Country",
  employment_status: "Status",
  is_active: "Dashboard access",
  team_lead: "Team Leader",
  manager: "Country Manager",
  employee_code: "Employee code",
  hire_date: "Hire date",
  current_level: "Level",
  language: "Language",
  is_shared: "Shared",
  targets: "Account targets",
};

function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

/** Stored codes -> the words the app shows (x -> X, deactivated -> Suspended). */
function readable(key: string, value: string): string {
  if (!value) return value;
  if (key === "platform") return PLATFORM_LABELS[value as keyof typeof PLATFORM_LABELS] ?? value;
  if (key === "role") return ROLE_LABELS[value as keyof typeof ROLE_LABELS] ?? value;
  if (key === "employment_status") return employmentStatusLabel(value);
  if (key === "is_active") return value === "Yes" ? "On" : "Off";
  if (key === "project") return regionDisplayLabel(value);
  if (key === "counts_for") return value.replace(/^Alphaa/, "Main");
  return value;
}

function snapshot(row: Record<string, unknown> | null, fields: Record<string, string>) {
  if (!row) return null;
  const out: LogSnapshot = {};
  for (const key of Object.keys(fields)) out[key] = readable(key, text(row[key]));
  return out;
}

/** One account as the log should describe it (no passwords). */
export async function accountLogSnapshot(accountId: number): Promise<LogSnapshot | null> {
  try {
    const row = await queryOne<Record<string, unknown>>(
      `SELECT u.full_name AS holder, a.platform, a.username, a.account_name,
              a.account_handle, a.account_url, a.category, a.account_email,
              a.mobile_number, a.status, a.account_scope, a.is_spare, a.bio,
              NULLIF(CONCAT_WS(' · ', a.assigned_region, a.assigned_country), '') AS counts_for
         FROM temp_social_media_accounts a
         LEFT JOIN temp_users u ON u.id = a.user_id
        WHERE a.id = $1`,
      [accountId]
    );
    return snapshot(row, ACCOUNT_FIELDS);
  } catch {
    return null;
  }
}

/** One person as the log should describe them (no password). */
export async function personLogSnapshot(userId: number): Promise<LogSnapshot | null> {
  try {
    const row = await queryOne<Record<string, unknown>>(
      `SELECT u.full_name, u.email, u.phone, u.role, u.region AS project, u.country,
              u.employment_status, u.is_active, tl.full_name AS team_lead,
              m.full_name AS manager, u.employee_code, u.hire_date, u.current_level,
              u.language, u.is_shared,
              CONCAT_WS(' · ',
                'X ' || COALESCE(u.target_x_count, 0),
                'Facebook ' || COALESCE(u.target_facebook_personal_count, 0),
                'Facebook umbrella ' || COALESCE(u.target_facebook_umbrella_count, 0),
                'Instagram ' || COALESCE(u.target_instagram_count, 0),
                'TikTok ' || COALESCE(u.target_tiktok_count, 0)) AS targets
         FROM temp_users u
         LEFT JOIN temp_users tl ON tl.id = u.team_lead_id
         LEFT JOIN temp_users m ON m.id = u.manager_id
        WHERE u.id = $1`,
      [userId]
    );
    return snapshot(row, PERSON_FIELDS);
  } catch {
    return null;
  }
}

/** Fields that differ between two snapshots, with readable labels. */
export function logChanges(
  before: LogSnapshot | null,
  after: LogSnapshot | null,
  kind: "account" | "person"
): LogChange[] {
  if (!before || !after) return [];
  const fields = kind === "account" ? ACCOUNT_FIELDS : PERSON_FIELDS;
  const changes: LogChange[] = [];
  for (const [key, label] of Object.entries(fields)) {
    if ((before[key] ?? "") !== (after[key] ?? "")) {
      changes.push({ field: label, from: before[key] || "—", to: after[key] || "—" });
    }
  }
  return changes;
}

/** "X @handle" for an account snapshot. */
export function accountLogLabel(account: LogSnapshot | null): string {
  if (!account) return "";
  const handle = account.username || account.account_name;
  return [account.platform, handle ? (handle.startsWith("@") ? handle : `@${handle}`) : ""]
    .filter(Boolean)
    .join(" ");
}
