"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Trash2, X } from "lucide-react";
import { startProjectImport } from "@/lib/project-import-runner";
import { useRouter } from "next/navigation";
import {
  checkProjectImportRows,
  parseProjectImportWorkbook,
} from "@/actions/admin-project-import";
import { BulkImportUploadStep } from "@/components/admin/BulkImportUploadStep";
import {
  bulkImportRowIssues,
  bulkImportRowScope,
  bulkImportScopePatch,
} from "@/lib/bulk-import-parse";
import { extractPlatformLabel } from "@/lib/admin-extract-platform";
import { SETUP_CATEGORIES } from "@/lib/setup-options";
import type {
  BulkImportAccountDraft,
  ProjectImportMode,
  ProjectImportPreview,
  StrategyProjectImportModalProps,
} from "@/types/admin";

const buttonClass =
  "cursor-pointer rounded-lg px-4 py-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:cursor-not-allowed disabled:opacity-50";
const cellInput =
  "h-8 w-full min-w-0 rounded-md border bg-[var(--color-surface)] px-2 text-[12px] text-[var(--color-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]";
const okBorder = "border-[var(--color-hairline)]";
const badBorder = "border-[var(--color-coral)] bg-[var(--color-coral-tint)]";

type Meta = Omit<ProjectImportPreview, "rows">;

function sheetRow(row: BulkImportAccountDraft) {
  return Number(row.id.replace("import-", "")) + 1;
}

export function StrategyProjectImportModal(props: StrategyProjectImportModalProps) {
  return (
    <AnimatePresence>
      {props.open ? <ImportDialog {...props} /> : null}
    </AnimatePresence>
  );
}

function ImportDialog({
  projectSlug,
  projectName,
  canReplace,
  onClose,
}: StrategyProjectImportModalProps) {
  const router = useRouter();
  const [mode, setMode] = useState<ProjectImportMode>(canReplace ? "replace" : "add");
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<BulkImportAccountDraft[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [edited, setEdited] = useState(false);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  // Live problems per row: red cells update as you type.
  const issuesById = useMemo(
    () => Object.fromEntries(rows.map((row) => [row.id, bulkImportRowIssues(row)])),
    [rows]
  );
  const countrySet = useMemo(
    () => new Set((meta?.countries ?? []).map((country) => country.toLowerCase())),
    [meta]
  );
  const rowProblems = (row: BulkImportAccountDraft) => {
    const issues = issuesById[row.id] ?? {};
    return {
      handler: !row.accountHolder.trim(),
      country: !countrySet.has((row.country ?? "").trim().toLowerCase()),
      url: Boolean(issues.url),
      email: Boolean(issues.email) || !row.email.trim(),
      category: Boolean(issues.category),
      platform: Boolean(issues.platform),
    };
  };
  const problemRows = rows.filter((row) => {
    const p = rowProblems(row);
    return Object.values(p).some(Boolean) || Boolean(meta?.skipped[row.id]);
  });
  const visibleRows = onlyProblems ? problemRows : rows;

  function handleFile(next: File) {
    setError(null);
    setFileName(next.name);
    setMeta(null);
    setRows([]);
    const data = new FormData();
    data.set("file", next);
    data.set("projectSlug", projectSlug);
    data.set("mode", mode);
    startTransition(async () => {
      const result = await parseProjectImportWorkbook(data);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      const { rows: parsed, ...rest } = result;
      setRows(parsed);
      setMeta(rest);
      setEdited(false);
    });
  }

  function patchRow(id: string, patch: Partial<BulkImportAccountDraft>) {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    setEdited(true);
  }

  function removeRow(id: string) {
    setRows((prev) => prev.filter((row) => row.id !== id));
    setEdited(true);
  }

  function recheck(nextMode: ProjectImportMode = mode) {
    setError(null);
    startTransition(async () => {
      const result = await checkProjectImportRows({ projectSlug, rows, mode: nextMode });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setMeta(result);
      setEdited(false);
    });
  }

  function changeMode(next: ProjectImportMode) {
    setMode(next);
    if (rows.length > 0) recheck(next);
  }

  function handleImport() {
    if (
      mode === "replace" &&
      !window.confirm(
        `Replace all ${projectName} accounts?\n\n` +
          `${meta?.replace?.deleted ?? 0} saved ${projectName} accounts that aren't in this sheet will be deleted, ` +
          "with their follower history and daily checks. " +
          (meta?.replace?.employeesRemoved
            ? `${meta.replace.employeesRemoved} ${projectName} employees who aren't in this sheet will be deleted too. `
            : "") +
          "This can't be undone. " +
          "Accounts in other projects are not touched."
      )
    ) {
      return;
    }
    setError(null);
    // Runs in the background: the window closes now, a toast says when it's done.
    const started = startProjectImport({
      projectSlug,
      projectName,
      rows,
      mode,
      onDone: () => router.refresh(),
    });
    if (started) onClose();
  }

  const newCount = meta?.holders.filter((holder) => !holder.existing).length ?? 0;
  const accountCount = meta?.holders.reduce((sum, holder) => sum + holder.accounts, 0) ?? 0;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto p-4 sm:p-8"
      role="presentation"
    >
      <motion.button
        type="button"
        aria-label="Close project import"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/50"
        onClick={onClose}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-import-title"
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        className="relative z-10 my-4 w-full max-w-[1400px] rounded-[20px] bg-[var(--color-surface)] p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="project-import-title"
              className="text-[22px] font-extrabold text-[var(--color-ink)] sm:text-[26px]"
            >
              Import accounts · {projectName}
            </h2>
            <p className="mt-1 text-[14px] text-[var(--color-muted)]">
              One sheet for the whole project. Every account is listed below: fix
              anything in red right here, then import. Accounts are added to what&apos;s
              already saved; handlers who aren&apos;t employees yet are created.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close project import"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--color-muted)] outline-none hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {error ? (
          <p className="mt-4 rounded-lg bg-[var(--color-coral-tint)] px-4 py-3 text-[14px] text-[var(--color-coral)]">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col gap-4">
          {canReplace ? (
            <fieldset className="flex flex-wrap gap-3" aria-label="Import mode">
              {(
                [
                  ["replace", `Replace all ${projectName} accounts`, "The project ends with exactly this sheet's accounts."],
                  ["add", "Add to saved accounts", "Saved accounts stay; links already saved are skipped."],
                ] as const
              ).map(([value, label, hint]) => (
                <label
                  key={value}
                  className={`flex min-w-[240px] flex-1 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-[13px] ${
                    mode === value
                      ? "border-[var(--color-emerald)] bg-[var(--color-emerald-tint)]"
                      : "border-[var(--color-hairline)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="project-import-mode"
                    checked={mode === value}
                    disabled={pending}
                    onChange={() => changeMode(value)}
                    className="mt-0.5 h-4 w-4 cursor-pointer accent-[var(--color-emerald)]"
                  />
                  <span>
                    <span className="font-semibold text-[var(--color-ink)]">{label}</span>
                    <span className="block text-[12px] text-[var(--color-muted)]">{hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}

          {meta?.replace ? (
            <p className="rounded-lg bg-[var(--color-coral-tint)] px-4 py-3 text-[13px] text-[var(--color-coral)]">
              Replace: <span className="font-semibold tabular-nums">{meta.replace.deleted}</span> saved{" "}
              {projectName} accounts that aren&apos;t in this sheet will be deleted (with their
              follower history and daily checks).{" "}
              <span className="font-semibold tabular-nums">{meta.replace.kept}</span> with the
              same link are kept and updated from the sheet.
              {meta.replace.employeesRemoved ? (
                <>
                  {" "}
                  <span className="font-semibold tabular-nums">{meta.replace.employeesRemoved}</span>{" "}
                  {projectName} employees who aren&apos;t in this sheet will be deleted.
                </>
              ) : null}{" "}
              Other projects are not touched.
            </p>
          ) : null}

          {meta && meta.placeChanges.length > 0 ? (
            <div className="rounded-lg bg-[var(--color-cream-tint)] px-4 py-3 text-[13px] text-[var(--color-ink)]">
              <p className="font-semibold">Country changes from this sheet</p>
              <ul className="mt-1 space-y-0.5">
                {meta.placeChanges.map((change) => (
                  <li key={`${change.name}|${change.from}|${change.to}|${change.shared}`}>
                    {change.shared
                      ? `${change.name}: stays in ${change.from} and also works in ${change.to} (shared employee)`
                      : `${change.name}: moves from ${change.from || "no country"} to ${change.to}`}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <BulkImportUploadStep
            fileName={fileName}
            error={null}
            pending={pending && !meta}
            onFile={handleFile}
          />

          {meta ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[14px] text-[var(--color-ink)]">
                  <span className="font-semibold tabular-nums">{rows.length}</span> rows ·{" "}
                  <span className="font-semibold tabular-nums">{accountCount}</span> will be
                  imported for{" "}
                  <span className="font-semibold tabular-nums">{meta.holders.length}</span>{" "}
                  handlers
                  {newCount ? ` (${newCount} new employees)` : ""}
                  {meta.duplicates ? ` · ${meta.duplicates} already saved, skipped` : ""}
                  {edited ? " · counts update when you click Check again" : ""}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[var(--color-ink)]">
                    <input
                      type="checkbox"
                      checked={onlyProblems}
                      onChange={(event) => setOnlyProblems(event.target.checked)}
                      className="h-4 w-4 cursor-pointer accent-[var(--color-emerald)]"
                    />
                    Only rows to fix ({problemRows.length})
                  </label>
                  <button
                    type="button"
                    disabled={pending || !edited}
                    onClick={() => recheck()}
                    className={`${buttonClass} border border-[var(--color-hairline)] text-[var(--color-ink)] hover:bg-[var(--color-cream-tint)]`}
                  >
                    Check again
                  </button>
                </div>
              </div>

              <div className="max-h-[60vh] overflow-auto rounded-lg border border-[var(--color-hairline)]">
                <table className="w-full min-w-[1100px] text-left text-[12px]">
                  <thead className="sticky top-0 z-10 bg-[var(--color-cream-tint)] text-[12px] text-[var(--color-muted)]">
                    <tr>
                      <th className="px-2 py-2 font-semibold">Row</th>
                      <th className="px-2 py-2 font-semibold">Handler</th>
                      <th className="px-2 py-2 font-semibold">Country</th>
                      <th className="px-2 py-2 font-semibold">Platform</th>
                      <th className="px-2 py-2 font-semibold">Type</th>
                      <th className="px-2 py-2 font-semibold">Link</th>
                      <th className="px-2 py-2 font-semibold">Username</th>
                      <th className="px-2 py-2 font-semibold">Email</th>
                      <th className="px-2 py-2 font-semibold">Category</th>
                      <th className="px-2 py-2 font-semibold">Status</th>
                      <th className="px-2 py-2" aria-label="Remove" />
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => {
                      const p = rowProblems(row);
                      const skip = meta.skipped[row.id];
                      const at = sheetRow(row);
                      return (
                        <tr key={row.id} className="border-t border-[var(--color-hairline)] align-middle">
                          <td className="px-2 py-1.5 tabular-nums text-[var(--color-muted)]">{at}</td>
                          <td className="px-2 py-1.5">
                            <input
                              value={row.accountHolder}
                              aria-label={`Row ${at} handler`}
                              onChange={(event) => patchRow(row.id, { accountHolder: event.target.value })}
                              className={`${cellInput} min-w-[140px] ${p.handler ? badBorder : okBorder}`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              value={row.country ?? ""}
                              list="project-import-countries"
                              aria-label={`Row ${at} country`}
                              onChange={(event) => patchRow(row.id, { country: event.target.value })}
                              className={`${cellInput} min-w-[110px] ${p.country ? badBorder : okBorder}`}
                            />
                          </td>
                          <td
                            className={`px-2 py-1.5 whitespace-nowrap ${p.platform ? "font-semibold text-[var(--color-coral)]" : ""}`}
                          >
                            {row.platform ? extractPlatformLabel(row.platform) : "Unknown"}
                          </td>
                          <td className="px-2 py-1.5">
                            <select
                              value={bulkImportRowScope(row)}
                              aria-label={`Row ${at} account type`}
                              onChange={(event) =>
                                patchRow(
                                  row.id,
                                  bulkImportScopePatch(row, event.target.value as "personal" | "umbrella")
                                )
                              }
                              className={`${cellInput} min-w-[100px] cursor-pointer ${okBorder}`}
                            >
                              <option value="personal">Personal</option>
                              <option value="umbrella">Umbrella</option>
                            </select>
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              value={row.url}
                              aria-label={`Row ${at} link`}
                              onChange={(event) => patchRow(row.id, { url: event.target.value })}
                              className={`${cellInput} min-w-[220px] ${p.url ? badBorder : okBorder}`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              value={row.username}
                              aria-label={`Row ${at} username`}
                              onChange={(event) => patchRow(row.id, { username: event.target.value })}
                              className={`${cellInput} min-w-[110px] ${okBorder}`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              value={row.email}
                              placeholder="No email"
                              aria-label={`Row ${at} email`}
                              onChange={(event) => patchRow(row.id, { email: event.target.value })}
                              className={`${cellInput} min-w-[200px] ${p.email ? badBorder : okBorder}`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              value={row.category}
                              list="project-import-categories"
                              aria-label={`Row ${at} category`}
                              onChange={(event) => patchRow(row.id, { category: event.target.value })}
                              className={`${cellInput} min-w-[90px] ${p.category ? badBorder : okBorder}`}
                            />
                          </td>
                          <td className="px-2 py-1.5 whitespace-nowrap">
                            {skip ? (
                              <span className="font-semibold text-[var(--color-coral)]">
                                Skipped: {skip}
                              </span>
                            ) : (
                              <span className="text-[var(--color-emerald)]">Will import</span>
                            )}
                          </td>
                          <td className="px-2 py-1.5">
                            <button
                              type="button"
                              aria-label={`Remove row ${at}`}
                              onClick={() => removeRow(row.id)}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[var(--color-muted)] outline-none hover:bg-[var(--color-cream-tint)] hover:text-[var(--color-coral)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {visibleRows.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="px-3 py-6 text-center text-[var(--color-muted)]">
                          Nothing left to fix.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              <datalist id="project-import-countries">
                {meta.countries.map((country) => (
                  <option key={country} value={country} />
                ))}
              </datalist>
              <datalist id="project-import-categories">
                {SETUP_CATEGORIES.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
              <p className="text-[12px] text-[var(--color-muted)]">
                Red cells: fix them, or import anyway. A wrong link, email or category is
                saved empty; rows marked Skipped aren&apos;t imported.
              </p>
            </>
          ) : null}
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className={`${buttonClass} border border-[var(--color-hairline)] text-[var(--color-ink)] hover:bg-[var(--color-cream-tint)]`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending || !meta || rows.length === 0}
            onClick={handleImport}
            className={`${buttonClass} bg-[var(--color-emerald)] text-white hover:bg-[var(--color-emerald-hover)]`}
          >
            {pending && meta ? "Working…" : "Import accounts"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
