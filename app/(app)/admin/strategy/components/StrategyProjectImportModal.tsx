"use client";

import { useEffect, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import {
  importProjectAccounts,
  parseProjectImportWorkbook,
} from "@/actions/admin-project-import";
import { BulkImportUploadStep } from "@/components/admin/BulkImportUploadStep";
import type {
  ProjectImportPreview,
  StrategyProjectImportModalProps,
} from "@/types/admin";

const buttonClass =
  "cursor-pointer rounded-lg px-4 py-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:cursor-not-allowed disabled:opacity-50";

export function StrategyProjectImportModal(props: StrategyProjectImportModalProps) {
  return (
    <AnimatePresence>
      {props.open ? <ImportDialog {...props} /> : null}
    </AnimatePresence>
  );
}

function ImportDialog({ projectSlug, projectName, onClose }: StrategyProjectImportModalProps) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ProjectImportPreview | null>(null);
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

  function formFor(next: File) {
    const data = new FormData();
    data.set("file", next);
    data.set("projectSlug", projectSlug);
    return data;
  }

  function handleFile(next: File) {
    setError(null);
    setFile(next);
    setPreview(null);
    startTransition(async () => {
      const result = await parseProjectImportWorkbook(formFor(next));
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setPreview(result);
    });
  }

  function handleImport() {
    if (!file) return;
    setError(null);
    startTransition(async () => {
      const result = await importProjectAccounts(formFor(file));
      if ("error" in result) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(
        `Imported ${result.imported} accounts into ${projectName}` +
          (result.created ? `, ${result.created} new employees` : "") +
          (result.skipped ? `, ${result.skipped} already saved skipped` : "") +
          "."
      );
      onClose();
      router.refresh();
    });
  }

  const newCount = preview?.holders.filter((holder) => !holder.existing).length ?? 0;
  const accountCount =
    preview?.holders.reduce((sum, holder) => sum + holder.accounts, 0) ?? 0;
  const blocked = !preview || accountCount === 0;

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
        className="relative z-10 my-4 w-full max-w-4xl rounded-[20px] bg-[var(--color-surface)] p-5 shadow-xl sm:p-6"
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
              One sheet for the whole project, using the Strategy template. Each row
              needs its Handler name and Country. Accounts are added to what&apos;s
              already saved; links already saved are skipped. Handlers who aren&apos;t
              employees yet are created.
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
          <BulkImportUploadStep
            fileName={file?.name ?? null}
            error={null}
            pending={pending}
            onFile={handleFile}
          />

          {preview ? (
            <>
              <p className="text-[14px] text-[var(--color-ink)]">
                <span className="font-semibold tabular-nums">{accountCount}</span>{" "}
                accounts for{" "}
                <span className="font-semibold tabular-nums">
                  {preview.holders.length}
                </span>{" "}
                handlers
                {newCount ? (
                  <>
                    {" "}
                    (<span className="font-semibold tabular-nums">{newCount}</span>{" "}
                    new employees)
                  </>
                ) : null}
                {preview.duplicates ? (
                  <>
                    {" "}
                    ·{" "}
                    <span className="font-semibold tabular-nums">
                      {preview.duplicates}
                    </span>{" "}
                    already saved, skipped
                  </>
                ) : null}
              </p>

              {preview.notes.length > 0 ? (
                <div className="rounded-lg bg-[var(--color-amber)]/15 px-4 py-3 text-[13px] text-[var(--color-ink)]">
                  <p className="font-semibold">
                    Good to know (you can still import):
                  </p>
                  <ul className="mt-1 max-h-48 list-disc space-y-1 overflow-y-auto pl-5">
                    {preview.notes.map((item) => (
                      <li key={item.message}>
                        <span className="font-medium">{item.message}</span>
                        {" · "}
                        <span className="tabular-nums">{item.rows.length}</span>{" "}
                        row{item.rows.length === 1 ? "" : "s"}:{" "}
                        <span className="tabular-nums text-[var(--color-muted)]">
                          {item.rows.join(", ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="max-h-[50vh] overflow-auto rounded-lg border border-[var(--color-hairline)]">
                <table className="w-full text-left text-[13px]">
                  <thead className="sticky top-0 bg-[var(--color-cream-tint)] text-[12px] text-[var(--color-muted)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Handler</th>
                      <th className="px-3 py-2 font-semibold">Country</th>
                      <th className="px-3 py-2 text-right font-semibold">Accounts</th>
                      <th className="px-3 py-2 font-semibold">Employee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.holders.map((holder) => (
                      <tr
                        key={`${holder.name}|${holder.country}`}
                        className="border-t border-[var(--color-hairline)]"
                      >
                        <td className="px-3 py-2 font-medium text-[var(--color-ink)]">
                          {holder.name}
                        </td>
                        <td className="px-3 py-2">{holder.country}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {holder.accounts}
                        </td>
                        <td className="px-3 py-2">
                          {holder.existing ? (
                            "Existing"
                          ) : (
                            <span className="font-semibold text-[var(--color-emerald)]">
                              New
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
            disabled={pending || blocked}
            onClick={handleImport}
            className={`${buttonClass} bg-[var(--color-emerald)] text-white hover:bg-[var(--color-emerald-hover)]`}
          >
            {pending && preview ? "Importing…" : `Import ${accountCount || ""} accounts`}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
