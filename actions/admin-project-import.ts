"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import * as XLSX from "xlsx";
import { requirePagePermission } from "@/lib/admin-access";
import { publicAdminMutationError } from "@/lib/admin-action-error";
import {
  bulkImportRowIssues,
  bulkImportRowScope,
  isMainOnlyPlatform,
  parseAfricaTemplateSheet,
  sanitizeBulkImportRow,
} from "@/lib/bulk-import-parse";
import { fetchEmployeeCreateProjectOptions } from "@/lib/employee-create-projects-data";
import { extractPlatformLabel } from "@/lib/admin-extract-platform";
import { accountUrlKey } from "@/lib/setup-validation";
import { pool, query } from "@/lib/db";
import { logOrbitAction } from "@/lib/orbit-log";
import { fetchStrategyProjects, fillProjectRegionForNewAccounts } from "@/lib/strategy-projects-data";
import { isBuiltInSetupRegion, isSetupLanguage } from "@/lib/setup-options";
import type { Platform } from "@/lib/platform-config";
import type {
  BulkImportAccountDraft,
  ProjectImportHolder,
  ProjectImportMode,
  ProjectImportPreview,
  ProjectImportResult,
} from "@/types/admin";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const INSERT_CHUNK = 1000;
/** Kept accounts updated per statement (14 values each, under the 65,535 limit). */
const UPDATE_CHUNK = 500;

/** Admins only (not HODs or Operation Managers). */
async function requireAdmin() {
  const viewer = await requirePagePermission("employees", "canCreate");
  if (viewer.role !== "admin") {
    throw new Error("Only Admins can import a whole project.");
  }
  return viewer;
}

function sheetRow(row: BulkImportAccountDraft) {
  return Number(row.id.replace("import-", "")) + 1;
}

function holderKey(name: string, country: string) {
  return `${name.trim().toLowerCase()}|${country.toLowerCase()}`;
}

/**
 * Checks every row against the project and finds who each handler is.
 * Shared by the preview and the import (the import never trusts the client).
 */
async function analyzeProjectRows(
  slug: string,
  inputRows: BulkImportAccountDraft[],
  mode: ProjectImportMode = "add"
) {
  const project = (await fetchEmployeeCreateProjectOptions()).find(
    (item) => item.slug === slug
  );
  if (!project) return { error: "Project not found." as const };
  if (project.region === "Alphaa") {
    return {
      error:
        "Main accounts can't be imported per project yet. Use Bulk import on the Employees page." as const,
    };
  }
  if (mode === "replace" && isBuiltInSetupRegion(project.region)) {
    return {
      error:
        "Replace is only for projects created in Strategy (like US), never Africa, Europe or Asia." as const,
    };
  }

  // Replace: every account saved in this project now (its people's own accounts,
  // and shared people's accounts assigned to it). Nothing outside the project.
  const projectAccounts =
    mode === "replace"
      ? await query<{ id: number; platform: string; url: string | null }>(
          `SELECT a.id, a.platform, a.account_url AS url
             FROM temp_social_media_accounts a
             JOIN temp_users u ON u.id = a.user_id
            WHERE (a.assigned_region IS NULL AND LOWER(TRIM(u.region)) = LOWER($1))
               OR LOWER(TRIM(a.assigned_region)) = LOWER($1)`,
          [project.region]
        )
      : [];
  const projectIdByKey = new Map(
    projectAccounts
      .filter((account) => account.url)
      .map((account) => [
        accountUrlKey(account.platform as Platform, account.url ?? ""),
        account.id,
      ])
  );

  const countryByLower = new Map(
    project.countries.map((country) => [country.toLowerCase(), country])
  );
  // Nothing blocks the import: each note lists the sheet rows it applies to.
  const notes = new Map<string, number[]>();
  // Rows that won't be imported, and why (shown on that row in the table).
  const skipped: Record<string, string> = {};
  const note = (message: string, row: BulkImportAccountDraft) => {
    notes.set(message, [...(notes.get(message) ?? []), sheetRow(row)]);
    if (message.endsWith("skipped")) {
      skipped[row.id] = message.replace(/ — (later row )?skipped$/, "");
    }
  };
  const rows: (BulkImportAccountDraft & { country: string })[] = [];

  for (const raw of inputRows) {
    const name = raw.accountHolder.trim();
    const sheetCountry = (raw.country ?? "").trim();
    const country = countryByLower.get(sheetCountry.toLowerCase());
    const issues = bulkImportRowIssues(raw);
    if (!name) {
      note("No handler name — skipped", raw);
      continue;
    }
    if (!sheetCountry) {
      note("No country — skipped", raw);
      continue;
    }
    if (!country) {
      note(`"${sheetCountry}" is not a country in ${project.name} — skipped`, raw);
      continue;
    }
    if (raw.platform && isMainOnlyPlatform(raw.platform)) {
      note(`${extractPlatformLabel(raw.platform)} is for Main only — skipped`, raw);
      continue;
    }
    if (issues.platform) {
      note("No platform recognised — skipped", raw);
      continue;
    }
    if (issues.url) note("Link is invalid — saved without the link", raw);
    if (issues.category) note("Category not recognised — saved without it", raw);
    if (issues.email) note("Email is invalid — saved without the email", raw);
    else if (!raw.email.trim()) note("No email", raw);
    rows.push({ ...sanitizeBulkImportRow(raw, name), country });
  }

  // Links already saved (for anyone): skipped, so nothing is added twice.
  // Replace: this project's own accounts don't count (they are being replaced).
  // Compared by the clean link, so a saved link with ?igsh=… or a trailing "/"
  // still matches the same account in the sheet.
  const projectIds = new Set(projectAccounts.map((account) => account.id));
  const saved = rows.some((row) => row.url)
    ? await query<{ id: number; platform: string; url: string }>(
        `SELECT id, platform, account_url AS url
           FROM temp_social_media_accounts
          WHERE COALESCE(TRIM(account_url), '') <> ''`
      )
    : [];
  const savedKeys = new Set(
    saved
      .filter((item) => !projectIds.has(item.id))
      .map((item) => accountUrlKey(item.platform as Platform, item.url))
  );
  const isDuplicate = (row: BulkImportAccountDraft) =>
    Boolean(row.url) && savedKeys.has(accountUrlKey(row.platform as Platform, row.url));
  /** Replace: the saved account this row is (same link), kept and updated. */
  const matchOf = (row: BulkImportAccountDraft) =>
    row.url ? projectIdByKey.get(accountUrlKey(row.platform as Platform, row.url)) : undefined;

  // Employees already in this project, matched by name.
  const people = await query<{ id: number; full_name: string; country: string | null }>(
    `SELECT id, full_name, country
       FROM temp_users
      WHERE LOWER(TRIM(region)) = LOWER($1)
        AND role IN ('employee', 'team_lead')
      ORDER BY is_active DESC, id ASC`,
    [project.region]
  );
  const lower = (value: string | null | undefined) => (value ?? "").trim().toLowerCase();
  const sameName = (name: string) => people.filter((person) => lower(person.full_name) === lower(name));

  // The sheet is the truth for where a handler works. Each handler's home is a
  // sheet country where an employee of that name already is, else the sheet
  // country with most of their rows (an employee found elsewhere is moved there).
  // A handler's other sheet countries become shared places of the same person.
  const sheetCountries = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const counts = sheetCountries.get(lower(row.accountHolder)) ?? new Map<string, number>();
    counts.set(row.country, (counts.get(row.country) ?? 0) + 1);
    sheetCountries.set(lower(row.accountHolder), counts);
  }
  const homeOf = (name: string) => {
    const ranked = [...(sheetCountries.get(lower(name)) ?? new Map<string, number>())]
      .sort((a, b) => b[1] - a[1])
      .map(([country]) => country);
    const same = sameName(name);
    return (
      ranked.find((country) => same.some((person) => lower(person.country) === lower(country))) ??
      ranked[0]!
    );
  };
  const placeOf = (name: string, country: string) => {
    const same = sameName(name);
    const home = homeOf(name);
    const local = same.find((person) => lower(person.country) === lower(country));
    if (local) return { person: local, home: country, shared: false, moveFrom: null };
    if (lower(country) === lower(home)) {
      const person = same[0] ?? null;
      return { person, home, shared: false, moveFrom: person ? person.country ?? "" : null };
    }
    const person = same.find((item) => lower(item.country) === lower(home)) ?? same[0] ?? null;
    return { person, home, shared: true, moveFrom: null };
  };

  const holders = new Map<
    string,
    ProjectImportHolder & {
      id: number | null;
      rows: BulkImportAccountDraft[];
      /** The person's home country after the import. */
      home: string;
      /** This country is a shared place of a person whose home is elsewhere. */
      shared: boolean;
      /** An existing employee moved from this country to `home`. */
      moveFrom: string | null;
    }
  >();
  let duplicates = 0;
  const inSheet = new Set<string>();
  for (const row of rows) {
    if (row.url) {
      const key = accountUrlKey(row.platform as Platform, row.url);
      if (inSheet.has(key)) {
        note("Same link twice in the sheet — later row skipped", row);
        continue;
      }
      inSheet.add(key);
    }
    const key = holderKey(row.accountHolder, row.country);
    let holder = holders.get(key);
    if (!holder) {
      const { person, home, shared, moveFrom } = placeOf(row.accountHolder, row.country);
      holder = {
        name: person?.full_name ?? row.accountHolder,
        country: row.country,
        accounts: 0,
        existing: Boolean(person),
        id: person?.id ?? null,
        rows: [],
        home,
        shared,
        moveFrom: moveFrom !== null && lower(moveFrom) !== lower(home) ? moveFrom : null,
      };
      holders.set(key, holder);
    }
    if (isDuplicate(row)) {
      duplicates += 1;
      skipped[row.id] = mode === "replace" ? "Saved in another project" : "Already saved";
      continue;
    }
    holder.accounts += 1;
    holder.rows.push({ ...row, matchId: matchOf(row) } as BulkImportAccountDraft);
  }

  // Replace: saved accounts of this project not in the sheet get deleted.
  const keptIds = new Set(
    [...holders.values()].flatMap((holder) =>
      holder.rows.map((row) => (row as { matchId?: number }).matchId).filter(Boolean)
    )
  );
  const deleteIds = projectAccounts
    .map((account) => account.id)
    .filter((id) => !keptIds.has(id));

  // Replace on US only: US employees who aren't handlers in this sheet are deleted,
  // if nothing else holds them (no account outside US, no place in another project).
  const sheetPeople = new Set(
    [...holders.values()].map((holder) => holder.id).filter((id): id is number => id !== null)
  );
  const removeEmployees =
    mode === "replace" && removesLeftoverEmployees(project.region)
      ? await query<{ id: number; full_name: string }>(
          `SELECT u.id, u.full_name
             FROM temp_users u
            WHERE u.id = ANY($1::int[])
              AND ${LEFTOVER_EMPLOYEE_SQL}`,
          [
            people.map((person) => person.id).filter((id) => !sheetPeople.has(id)),
            project.region,
            projectAccounts.map((account) => account.id),
          ]
        )
      : [];

  const noteList = [...notes].map(([message, at]) => ({
    message,
    rows: at,
  }));
  const holderList = [...holders.values()];
  // Shown before importing: who moves country, and who gets a shared place.
  const placeChanges = [
    ...holderList
      .filter((holder) => holder.moveFrom && holder.accounts > 0)
      .map((holder) => ({
        name: holder.name,
        from: holder.moveFrom!,
        to: holder.home,
        shared: false,
      })),
    ...holderList
      .filter((holder) => holder.shared && holder.accounts > 0)
      .map((holder) => ({ name: holder.name, from: holder.home, to: holder.country, shared: true })),
  ];
  return {
    project,
    notes: noteList,
    placeChanges,
    skipped,
    duplicates,
    holders: holderList,
    replace:
      mode === "replace"
        ? {
            kept: keptIds.size,
            deleted: deleteIds.length,
            deleteIds,
            employeesRemoved: removeEmployees.length,
            removeEmployeeIds: removeEmployees.map((person) => person.id),
          }
        : null,
  };
}

type Analysis = Exclude<Awaited<ReturnType<typeof analyzeProjectRows>>, { error: string }>;

function previewOf(result: Analysis): Omit<ProjectImportPreview, "rows"> {
  return {
    holders: result.holders
      .filter((holder) => holder.accounts > 0)
      .map(({ name, country, accounts, existing }) => ({ name, country, accounts, existing })),
    notes: result.notes,
    placeChanges: result.placeChanges,
    skipped: result.skipped,
    duplicates: result.duplicates,
    countries: result.project.countries,
    replace: result.replace
      ? {
          kept: result.replace.kept,
          deleted: result.replace.deleted,
          employeesRemoved: result.replace.employeesRemoved,
        }
      : null,
  };
}

/** Only US: Replace all also deletes employees who aren't in the sheet. */
function removesLeftoverEmployees(region: string) {
  return region.trim().toLowerCase() === "us";
}

/**
 * A left-over employee who may be deleted: an Employee / Team Leader of this
 * project ($2), holding no account other than this project's ($3, all deleted
 * or moved to the sheet's handlers by the replace), with no place in another
 * project. Deleting cascades to their accounts, so these guards keep every
 * other project untouched.
 */
const LEFTOVER_EMPLOYEE_SQL = `
  LOWER(TRIM(u.region)) = LOWER($2)
  AND u.role IN ('employee', 'team_lead')
  AND NOT EXISTS (
    SELECT 1 FROM temp_social_media_accounts a
     WHERE a.user_id = u.id AND NOT (a.id = ANY($3::int[]))
  )
  AND NOT EXISTS (SELECT 1 FROM temp_user_extra_assignments x WHERE x.user_id = u.id)
`;

function importMode(value: unknown): ProjectImportMode {
  return value === "replace" ? "replace" : "add";
}

/** The sheet's rows; each keeps its own Handler and Country. */
async function readSheetRows(
  formData: FormData
): Promise<{ error: string } | { rows: BulkImportAccountDraft[] }> {
  const file = formData.get("file");
    if (!(file instanceof File)) return { error: "Choose an Excel file to upload." };
    if (file.size === 0) return { error: "The uploaded file is empty." };
    if (file.size > MAX_UPLOAD_BYTES) {
      return { error: "The file is too large. Use a spreadsheet under 10 MB." };
    }
    const name = file.name.toLowerCase();
    if (!name.endsWith(".xlsx") && !name.endsWith(".xls")) {
      return { error: "Upload an Excel file (.xlsx)." };
    }

    const workbook = XLSX.read(Buffer.from(await file.arrayBuffer()), {
      type: "buffer",
      raw: false,
    });
    const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
    if (!sheet) return { error: "The spreadsheet has no sheets." };
    const aoa = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: "",
      raw: false,
      blankrows: false,
    }) as unknown[][];

    const parsed = parseAfricaTemplateSheet(aoa, "", { perRowHolder: true });
    if (!parsed.rows.length) {
      return { error: parsed.warnings[0] ?? "No account rows were found." };
    }
    return { rows: parsed.rows };
}

export async function parseProjectImportWorkbook(
  formData: FormData
): Promise<{ error: string } | ProjectImportPreview> {
  try {
    await requireAdmin();
    const sheet = await readSheetRows(formData);
    if ("error" in sheet) return sheet;
    const result = await analyzeProjectRows(
      String(formData.get("projectSlug") ?? ""),
      sheet.rows,
      importMode(formData.get("mode"))
    );
    if ("error" in result) return { error: result.error ?? "Project not found." };
    return { ...previewOf(result), rows: sheet.rows };
  } catch (error) {
    return { error: publicAdminMutationError(error) };
  }
}

/** Re-check the rows after they were edited in the review table. */
export async function checkProjectImportRows(input: {
  projectSlug: string;
  rows: BulkImportAccountDraft[];
  mode?: ProjectImportMode;
}): Promise<{ error: string } | Omit<ProjectImportPreview, "rows">> {
  try {
    await requireAdmin();
    const result = await analyzeProjectRows(input.projectSlug, input.rows, importMode(input.mode));
    if ("error" in result) return { error: result.error ?? "Project not found." };
    return previewOf(result);
  } catch (error) {
    return { error: publicAdminMutationError(error) };
  }
}

function placeholderEmail(name: string) {
  const local =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, ".")
      .replace(/^\.+|\.+$/g, "")
      .slice(0, 40) || "employee";
  return `${local}.${randomBytes(3).toString("hex")}@import.invalid`;
}

/**
 * Puts the sheet's accounts on their handlers in this project. Handlers who
 * aren't employees yet are created.
 * - add: saved accounts are kept; the sheet's accounts are added.
 * - replace (Strategy projects only): afterwards the project holds exactly the
 *   sheet's accounts. A saved account with the same link is kept and updated
 *   (its follower history and checks stay); the project's other saved accounts
 *   are deleted. Accounts of every other project are never touched.
 */
export async function importProjectAccounts(input: {
  projectSlug: string;
  /** The rows as reviewed (and fixed) in the import window. */
  rows: BulkImportAccountDraft[];
  mode?: ProjectImportMode;
}): Promise<{ error: string } | ProjectImportResult> {
  try {
    await requireAdmin();
    const mode = importMode(input.mode);
    const result = await analyzeProjectRows(input.projectSlug, input.rows, mode);
    if ("error" in result) return { error: result.error ?? "Project not found." };
    const { project, duplicates } = result;
    // Handlers whose rows were all skipped get nothing (and aren't created).
    const holders = result.holders.filter((holder) => holder.rows.length > 0);
    if (holders.length === 0) return { error: "There are no new accounts to import." };

    // Each country's language as set in Strategy (e.g. Guatemala: Spanish).
    const strategyProject = (await fetchStrategyProjects()).find(
      (item) => item.slug === project.slug
    );
    const languageByCountry = new Map(
      (strategyProject?.subProjects ?? [])
        .map((country) => [country.name.trim().toLowerCase(), country.language.trim()] as const)
        .filter(([, language]) => isSetupLanguage(language))
    );
    const languageOf = (country: string) =>
      languageByCountry.get(country.trim().toLowerCase()) ?? null;

    const client = await pool.connect();
    let created = 0;
    let imported = 0;
    let updated = 0;
    let deleted = 0;
    let removedEmployees: string[] = [];
    const movedEmployees: string[] = [];
    const sharedPlaces: string[] = [];
    try {
      await client.query("BEGIN");
      if (result.replace && result.replace.deleteIds.length > 0) {
        const removed = await client.query(
          `DELETE FROM temp_social_media_accounts WHERE id = ANY($1::int[])`,
          [result.replace.deleteIds]
        );
        deleted = removed.rowCount ?? 0;
      }
      // New handlers: Employees in this project, to finish (email, login) later.
      // One person per name, created in their home country (a second sheet
      // country becomes a shared place below).
      const createdByName = new Map<string, number>();
      for (const holder of holders) {
        if (holder.id !== null) continue;
        const nameKey = holder.name.trim().toLowerCase();
        const existingId = createdByName.get(nameKey);
        if (existingId !== undefined) {
          holder.id = existingId;
          continue;
        }
        const password = await bcrypt.hash(randomBytes(24).toString("hex"), 10);
        const insert = await client.query<{ id: number }>(
          `INSERT INTO temp_users
             (full_name, email, password_hash, role, is_active, region, country,
              language, setup_needs_review)
           VALUES ($1, $2, $3, 'employee', TRUE, $4, $5, $6, TRUE)
           RETURNING id`,
          [
            holder.name,
            placeholderEmail(holder.name),
            password,
            project.region,
            holder.home,
            languageOf(holder.home),
          ]
        );
        holder.id = insert.rows[0]!.id;
        createdByName.set(nameKey, holder.id);
        created += 1;
      }

      // Employees whose country in the sheet differs from Orbit move to the sheet's.
      // Only this project's people (the analysis only matches them).
      for (const holder of holders.filter((item) => item.moveFrom && item.id !== null)) {
        const done = await client.query(
          `UPDATE temp_users SET country = $2
            WHERE id = $1 AND LOWER(TRIM(region)) = LOWER($3)`,
          [holder.id, holder.home, project.region]
        );
        if (done.rowCount) movedEmployees.push(`${holder.name} (${holder.moveFrom} → ${holder.home})`);
      }
      // Employees with no language get their home country's Strategy language.
      for (const holder of holders.filter((item) => !item.shared && item.id !== null)) {
        const language = languageOf(holder.home);
        if (!language) continue;
        await client.query(
          `UPDATE temp_users SET language = $2
            WHERE id = $1 AND COALESCE(TRIM(language), '') = ''`,
          [holder.id, language]
        );
      }
      // A handler's second sheet country: a shared place of the same person; its
      // accounts count there (assigned_region / assigned_country below).
      for (const holder of holders.filter((item) => item.shared && item.id !== null)) {
        await client.query(`UPDATE temp_users SET is_shared = TRUE WHERE id = $1`, [holder.id]);
        await client.query(
          `INSERT INTO temp_user_extra_assignments (user_id, region, country)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, region, country) DO NOTHING`,
          [holder.id, project.region, holder.country]
        );
        sharedPlaces.push(`${holder.name} (${holder.country})`);
      }

      const all = holders.flatMap((holder) =>
        holder.rows.map((row) => ({
          ...row,
          userId: holder.id!,
          matchId: (row as { matchId?: number }).matchId,
          assignedRegion: holder.shared ? project.region : null,
          assignedCountry: holder.shared ? holder.country : null,
        }))
      );
      // Replace: same link as a saved account of this project → update it in place,
      // UPDATE_CHUNK rows per statement (one by one took minutes on a big project).
      const matched = all.filter((item) => item.matchId);
      for (let start = 0; start < matched.length; start += UPDATE_CHUNK) {
        const chunk = matched.slice(start, start + UPDATE_CHUNK);
        const values: unknown[] = [];
        const sqlRows = chunk.map((row, idx) => {
          const base = idx * 16;
          values.push(
            row.matchId,
            row.userId,
            row.platform,
            row.username.replace(/^@/, "") || row.accountHolder || "Pending",
            row.accountHolder || null,
            row.url || null,
            row.category || null,
            row.username || null,
            row.email || null,
            row.accountPassword || null,
            row.emailPassword || null,
            row.mobileNumber || null,
            row.status,
            bulkImportRowScope(row),
            row.assignedRegion,
            row.assignedCountry
          );
          const cells = Array.from({ length: 16 }, (_, i) =>
            i === 0 || i === 1 ? `$${base + i + 1}::int` : `$${base + i + 1}::text`
          );
          return `(${cells.join(", ")})`;
        });
        const done = await client.query(
          `UPDATE temp_social_media_accounts AS a SET
             user_id = v.user_id, platform = v.platform, account_name = v.account_name,
             account_handle = v.account_handle, account_url = v.account_url,
             category = v.category, username = v.username, account_email = v.account_email,
             account_password = v.account_password, email_password = v.email_password,
             mobile_number = v.mobile_number, status = v.status, account_scope = v.account_scope,
             assigned_region = v.assigned_region, assigned_country = v.assigned_country
           FROM (VALUES ${sqlRows.join(", ")}) AS v(
             id, user_id, platform, account_name, account_handle, account_url, category,
             username, account_email, account_password, email_password, mobile_number,
             status, account_scope, assigned_region, assigned_country)
           WHERE a.id = v.id`,
          values
        );
        updated += done.rowCount ?? 0;
      }
      const rows = all.filter((item) => !item.matchId);
      for (let start = 0; start < rows.length; start += INSERT_CHUNK) {
        const chunk = rows.slice(start, start + INSERT_CHUNK);
        const values: unknown[] = [];
        const sqlRows = chunk.map((row, idx) => {
          const base = idx * 15;
          values.push(
            row.userId,
            row.platform,
            row.username.replace(/^@/, "") || row.accountHolder || "Pending",
            row.accountHolder || null,
            row.url || null,
            row.category || null,
            row.username || null,
            row.email || null,
            row.accountPassword || null,
            row.emailPassword || null,
            row.mobileNumber || null,
            row.status,
            bulkImportRowScope(row),
            row.assignedRegion,
            row.assignedCountry
          );
          return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, 0, 0, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12}, $${base + 13}, $${base + 14}, $${base + 15})`;
        });
        await client.query(
          `INSERT INTO temp_social_media_accounts
             (user_id, platform, account_name, account_handle, account_url,
              starting_followers, current_followers, category, username,
              account_email, account_password, email_password, mobile_number,
              status, account_scope, assigned_region, assigned_country)
           VALUES ${sqlRows.join(", ")}`,
          values
        );
        imported += chunk.length;
      }
      // Replace on US: delete the left-over employees, re-checking every guard
      // now that their accounts are gone (none left anywhere, US only).
      if (result.replace && result.replace.removeEmployeeIds.length > 0) {
        const gone = await client.query<{ full_name: string }>(
          `DELETE FROM temp_users u
            WHERE u.id = ANY($1::int[])
              AND ${LEFTOVER_EMPLOYEE_SQL.replace("NOT (a.id = ANY($3::int[]))", "TRUE")}
            RETURNING u.full_name`,
          [result.replace.removeEmployeeIds, project.region]
        );
        removedEmployees = gone.rows.map((row) => row.full_name);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }

    await fillProjectRegionForNewAccounts();
    await logOrbitAction({
      action: "import",
      resource: "account",
      summary:
        mode === "replace"
          ? `Replaced ${project.name} accounts: ${imported} added, ${updated} kept, ${deleted} deleted (${created} new employees, ${removedEmployees.length} employees not in the sheet deleted)`
          : `Imported ${imported} accounts into ${project.name} (${holders.length} handlers, ${created} new)`,
      details: {
        project: project.name,
        mode,
        handlers: holders.length,
        createdEmployees: created,
        movedEmployees,
        sharedPlaces,
        imported,
        ...(mode === "replace"
          ? { keptAndUpdated: updated, deleted, deletedEmployees: removedEmployees }
          : {}),
        skippedDuplicates: duplicates,
        table: "temp_social_media_accounts",
      },
    });
    revalidatePath("/admin/employees");
    revalidatePath("/admin/strategy");
    revalidatePath("/admin");
    if (removedEmployees.length > 0) revalidatePath("/manager");
    return {
      imported,
      skipped: duplicates,
      created,
      updated,
      deleted,
      employeesRemoved: removedEmployees.length,
      employeesMoved: movedEmployees.length,
      sharedPlaces: sharedPlaces.length,
    };
  } catch (error) {
    return { error: publicAdminMutationError(error) };
  }
}
