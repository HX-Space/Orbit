"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import {
  checkBulkImportSavedLinks,
  fetchBulkImportProjects,
  importBulkEmployeeAccounts,
  parseBulkImportWorkbook,
} from "@/actions/admin-bulk-import";
import {
  bulkImportBlockingIssues,
  bulkImportHolderCountry,
  bulkImportHolderKey,
} from "@/lib/bulk-import-parse";
import { sheetLanguage1 } from "@/lib/sheets-country-config";
import {
  isBuiltInSetupRegion,
  isCountryInEmployeeListRegion,
  setupRegionForCountry,
  type SetupRegion,
} from "@/lib/setup-options";
import { normalizeProjectRegion } from "@/lib/admin-view";
import { BulkImportHolderStep } from "@/components/admin/BulkImportHolderStep";
import { BulkImportSelectedEmployee } from "@/components/admin/BulkImportSelectedEmployee";
import { BulkImportUploadStep } from "@/components/admin/BulkImportUploadStep";
import { BulkImportReviewTable } from "@/components/admin/BulkImportReviewTable";
import type {
  BulkImportAccountDraft,
  BulkImportHolderOption,
  BulkImportModalProps,
  BulkImportProject,
} from "@/types/admin";

function fieldsFromHolder(holder: BulkImportHolderOption | null | undefined) {
  if (!holder) {
    return { country: "", region: "" as const, language: "" };
  }
  const country = bulkImportHolderCountry(holder.country);
  // Shared countries (Somalia, Sudan: Africa + Main) keep the holder's saved project.
  const saved = normalizeProjectRegion(holder.region);
  const region =
    holder.source === "alphaa"
      ? ("Alphaa" as const)
      : saved &&
          (!isBuiltInSetupRegion(saved) ||
            !country ||
            isCountryInEmployeeListRegion(country, saved))
        ? saved
        : country
          ? setupRegionForCountry(country)
          : ("" as const);
  const language =
    sheetLanguage1(country, holder.language || "") || holder.language || "";
  return { country, region, language };
}

export function BulkImportModal({
  open,
  holders,
  initialHolderId,
  initialHolderSource,
  allowedCountries,
  onClose,
}: BulkImportModalProps) {
  return (
    <AnimatePresence>
      {open ? (
        <BulkImportModalDialog
          holders={holders}
          initialHolderId={initialHolderId}
          initialHolderSource={initialHolderSource}
          allowedCountries={allowedCountries}
          onClose={onClose}
        />
      ) : null}
    </AnimatePresence>
  );
}

function BulkImportModalDialog({
  holders,
  initialHolderId,
  initialHolderSource = "temp",
  allowedCountries,
  onClose,
}: Omit<BulkImportModalProps, "open">) {
  const router = useRouter();
  const scopedHolders = useMemo(() => {
    if (!allowedCountries?.length) return holders;
    const allowed = new Set(allowedCountries);
    return holders.filter(
      (holder) =>
        holder.source === "temp" &&
        (!holder.country || allowed.has(holder.country))
    );
  }, [allowedCountries, holders]);
  // The first entry for this person (a row's own place comes first).
  const initialHolder = initialHolderId
    ? scopedHolders.find(
        (holder) => holder.source === initialHolderSource && holder.id === initialHolderId
      ) ?? null
    : null;
  const initialHolderKey = initialHolder
    ? bulkImportHolderKey(initialHolder.source, initialHolder.id, initialHolder.country)
    : "";
  const initialFields = fieldsFromHolder(initialHolder);

  const [step, setStep] = useState<"holder" | "upload" | "review">("holder");
  const [holderId, setHolderId] = useState(initialHolderKey);
  const [region, setRegion] = useState<"" | SetupRegion>(initialFields.region);
  const [country, setCountry] = useState(initialFields.country);
  const [language, setLanguage] = useState(initialFields.language);
  const [fileName, setFileName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rows, setRows] = useState<BulkImportAccountDraft[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Projects created in Strategy (e.g. US): their countries and languages.
  const [projects, setProjects] = useState<BulkImportProject[]>([]);
  useEffect(() => {
    let live = true;
    void fetchBulkImportProjects().then((list) => {
      if (!live) return;
      setProjects(list);
      // The pre-selected holder's empty language takes their country's Strategy language.
      const plan = list.find((project) => project.languages[initialFields.country])
        ?.languages[initialFields.country];
      if (plan) setLanguage((prev) => prev || plan);
    });
    return () => {
      live = false;
    };
    // Loaded once when the window opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** The country's language as set in Strategy (e.g. Guatemala: Spanish). */
  const planLanguage = (forCountry: string) =>
    projects.find((project) => project.languages[forCountry])?.languages[forCountry] ?? "";


  const selectedHolder = useMemo(
    () =>
      scopedHolders.find(
        (holder) => bulkImportHolderKey(holder.source, holder.id, holder.country) === holderId
      ) ?? null,
    [holderId, scopedHolders]
  );

  // Links already saved in Orbit on another account (checked on the server).
  // Kept with the link that was checked, so an edited link isn't flagged.
  const [savedLinks, setSavedLinks] = useState<
    Record<string, { url: string; message: string }>
  >({});
  const linkSignature = rows
    .map((row) => `${row.id}|${row.platform}|${row.url.trim()}`)
    .join("\n");
  useEffect(() => {
    if (step !== "review" || !selectedHolder || !country) return;
    const checked = rows
      .filter((row) => row.platform && row.url.trim())
      .map((row) => ({ id: row.id, platform: row.platform, url: row.url.trim() }));
    let live = true;
    const timer = window.setTimeout(() => {
      void checkBulkImportSavedLinks({
        holderId: selectedHolder.id,
        source: selectedHolder.source,
        country,
        rows: checked,
      }).then((issues) => {
        if (!live) return;
        const next: Record<string, { url: string; message: string }> = {};
        for (const row of checked) {
          if (issues[row.id]) next[row.id] = { url: row.url, message: issues[row.id] };
        }
        setSavedLinks(next);
      });
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // Re-check only when a link, the holder or the country changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, linkSignature, selectedHolder?.id, selectedHolder?.source, country]);

  // Rows with a wrong email / link / category, or a link already in Orbit:
  // the import stays blocked until fixed.
  const rowIssues = useMemo(() => {
    const issues = bulkImportBlockingIssues(rows);
    for (const row of rows) {
      const saved = savedLinks[row.id];
      if (!saved || saved.url !== row.url.trim() || issues[row.id]?.url) continue;
      issues[row.id] = { ...(issues[row.id] ?? {}), url: saved.message };
    }
    return issues;
  }, [rows, savedLinks]);
  const badRowCount = Object.keys(rowIssues).length;

  // A project created in Strategy keeps its own name (server keeps it too).
  const assignedRegion =
    selectedHolder?.source === "alphaa"
      ? "Alphaa"
      : region && !isBuiltInSetupRegion(region)
        ? region
        : country
        ? setupRegionForCountry(country)
        : region;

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

  function goToUpload() {
    setFormError(null);
    if (!selectedHolder) {
      setFormError("Select an account holder.");
      return;
    }
    if (!region) {
      setFormError("Select a region for this account holder.");
      return;
    }
    if (!country) {
      setFormError("Select the country for this account holder.");
      return;
    }
    if (
      allowedCountries?.length &&
      (!allowedCountries.includes(country) || selectedHolder.source !== "temp")
    ) {
      setFormError("You can only import accounts for your team members.");
      return;
    }
    setStep("upload");
  }

  function handleFile(file: File) {
    setUploadError(null);
    setFileName(file.name);
    const data = new FormData();
    data.set("file", file);
    data.set("holderName", selectedHolder?.full_name ?? "");
    startTransition(async () => {
      const result = await parseBulkImportWorkbook(data);
      if ("error" in result) {
        setUploadError(result.error);
        return;
      }
      setRows(
        result.rows.map((row) => ({
          ...row,
          accountHolder: selectedHolder?.full_name ?? row.accountHolder,
        }))
      );
      if (result.language) setLanguage(result.language);
      setWarnings(result.warnings);
      setStep("review");
    });
  }

  function acceptImport() {
    setFormError(null);
    if (!selectedHolder) {
      setFormError("Select an account holder.");
      return;
    }
    if (!country) {
      setFormError("Select the country for this account holder.");
      return;
    }
    if (!rows.some((row) => row.platform)) {
      setFormError("Add at least one row with a platform.");
      return;
    }
    if (badRowCount > 0) {
      setFormError(
        `Fix the problems highlighted in red in ${badRowCount} row${badRowCount === 1 ? "" : "s"} before importing.`
      );
      return;
    }

    startTransition(async () => {
      const result = await importBulkEmployeeAccounts({
        holderId: selectedHolder.id,
        source: selectedHolder.source,
        country,
        language,
        rows,
      });
      if (result.error) {
        setFormError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(
        `Imported ${result.imported ?? rows.length} accounts for ${selectedHolder.full_name}.`
      );
      onClose();
      router.refresh();
    });
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto p-4 sm:p-8"
      role="presentation"
    >
      <motion.button
        type="button"
        aria-label="Close bulk import"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/50"
        onClick={onClose}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-import-title"
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        className="relative z-10 my-4 w-full max-w-6xl rounded-[20px] bg-[var(--color-surface)] p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="bulk-import-title"
              className="text-[22px] font-extrabold text-[var(--color-ink)] sm:text-[26px]"
            >
              Bulk import accounts
            </h2>
            <p className="mt-1 text-[14px] text-[var(--color-muted)]">
              {step === "holder"
                ? "Choose the account holder and country first."
                : step === "upload"
                  ? "Upload the Excel template."
                  : "Review the extracted accounts, then accept to import. Wrong emails, links or categories (in red) must be fixed or cleared first; empty cells are fine. This replaces any accounts already saved for this person."}
            </p>
          </div>
          <motion.button
            type="button"
            aria-label="Close bulk import"
            layout
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onClose}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--color-muted)] outline-none hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </motion.button>
        </div>

        {formError ? (
          <p className="mt-4 rounded-lg bg-[var(--color-coral-tint)] px-4 py-3 text-[14px] text-[var(--color-coral)]">
            {formError}
          </p>
        ) : null}

        {warnings.length > 0 && step === "review" ? (
          <ul className="mt-4 list-disc space-y-1 rounded-lg bg-[var(--color-amber)]/15 px-5 py-3 text-[13px] text-[var(--color-amber)]">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}

        <div className="mt-5 flex flex-col gap-4">
          {selectedHolder ? (
            <BulkImportSelectedEmployee
              holder={{
                ...selectedHolder,
                language: selectedHolder.language || planLanguage(country) || null,
              }}
            />
          ) : null}
          {step === "holder" ? (
            <BulkImportHolderStep
              holders={scopedHolders}
              projects={projects}
              holderId={holderId}
              region={region}
              country={country}
              allowedCountries={allowedCountries}
              onHolderIdChange={(next) => {
                setHolderId(next);
                const holder = scopedHolders.find(
                  (item) => bulkImportHolderKey(item.source, item.id, item.country) === next
                );
                const fields = fieldsFromHolder(holder);
                setCountry(fields.country);
                setRegion(fields.region);
                setLanguage(planLanguage(fields.country) || fields.language);
              }}
              onRegionChange={setRegion}
              onCountryChange={(next) => {
                setCountry(next);
                if (next) {
                  setRegion((prev) =>
                    selectedHolder?.source === "alphaa"
                      ? "Alphaa"
                      : prev &&
                          (!isBuiltInSetupRegion(prev) ||
                            isCountryInEmployeeListRegion(next, prev))
                        ? prev
                        : setupRegionForCountry(next)
                  );
                  setLanguage((prev) => sheetLanguage1(next, prev, planLanguage(next)) || prev);
                }
              }}
            />
          ) : null}
          {step === "upload" ? (
            <BulkImportUploadStep
              fileName={fileName}
              error={uploadError}
              pending={pending}
              onFile={handleFile}
            />
          ) : null}
          {step === "review" ? (
            <BulkImportReviewTable
              holderName={selectedHolder?.full_name ?? "this holder"}
              country={country}
              region={assignedRegion}
              language={language}
              rows={rows}
              rowFieldErrors={rowIssues}
              onLanguageChange={setLanguage}
              onRowChange={(id, patch) =>
                setRows((prev) =>
                  prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
                )
              }
              onRemoveRow={(id) =>
                setRows((prev) => prev.filter((row) => row.id !== id))
              }
              onAddRow={() =>
                setRows((prev) => [
                  ...prev,
                  {
                    id: crypto.randomUUID(),
                    platform: "",
                    accountHolder: selectedHolder?.full_name ?? "",
                    url: "",
                    category: "",
                    username: "",
                    email: "",
                    accountPassword: "",
                    emailPassword: "",
                    mobileNumber: "",
                    status: "active",
                  },
                ])
              }
            />
          ) : null}
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          {step !== "holder" ? (
            <motion.button
              type="button"
              layout
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              disabled={pending}
              onClick={() => {
                setFormError(null);
                setStep(step === "review" ? "upload" : "holder");
              }}
              aria-label="Go back to the previous import step"
              className="cursor-pointer rounded-lg border border-[var(--color-hairline)] px-4 py-2 text-[13px] font-semibold text-[var(--color-ink)] outline-none hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:opacity-50"
            >
              Back
            </motion.button>
          ) : (
            <motion.button
              type="button"
              layout
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onClose}
              aria-label="Cancel bulk import"
              className="cursor-pointer rounded-lg border border-[var(--color-hairline)] px-4 py-2 text-[13px] font-semibold text-[var(--color-ink)] outline-none hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
            >
              Cancel
            </motion.button>
          )}
          {step === "holder" ? (
            <motion.button
              type="button"
              layout
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={goToUpload}
              aria-label="Continue to spreadsheet upload"
              className="cursor-pointer rounded-lg bg-[var(--color-emerald)] px-4 py-2 text-[13px] font-semibold text-white outline-none hover:bg-[var(--color-emerald-hover)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
            >
              Continue
            </motion.button>
          ) : null}
          {step === "review" ? (
            <motion.button
              type="button"
              layout
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              disabled={pending || badRowCount > 0}
              onClick={acceptImport}
              aria-label="Accept reviewed accounts and import"
              className="cursor-pointer rounded-lg bg-[var(--color-emerald)] px-4 py-2 text-[13px] font-semibold text-white outline-none hover:bg-[var(--color-emerald-hover)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:opacity-50"
            >
              {pending
                ? "Importing…"
                : badRowCount > 0
                  ? `Fix ${badRowCount} row${badRowCount === 1 ? "" : "s"} first`
                  : "Accept and import"}
            </motion.button>
          ) : null}
        </div>
      </motion.div>
    </div>
  );
}
