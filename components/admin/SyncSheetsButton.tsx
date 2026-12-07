"use client";

import { useTransition } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Sheet } from "lucide-react";
import toast from "react-hot-toast";
import { useSyncSheets } from "@/hooks/useSyncSheets";
import { MAIN_PROJECT_LABEL } from "@/lib/project-labels";
import type { SyncSheetsButtonProps } from "@/types/admin";

export function SyncSheetsButton({
  variant = "icon",
  ariaLabel = "Sync accounts to Google Sheets",
  title = "Sync accounts to Google Sheets",
  label = "Sync to Sheets",
  refreshAfterSync = false,
}: SyncSheetsButtonProps) {
  const router = useRouter();
  const { syncSheets } = useSyncSheets();
  const [pending, startTransition] = useTransition();

  function handleSync() {
    startTransition(async () => {
      const result = await syncSheets();

      if (!result.success) {
        toast.error(result.message);
        return;
      }

      const parts: string[] = [];
      if (result.africaCount != null) {
        parts.push(`${result.africaCount} Africa`);
      }
      if (result.europeCount != null || result.balkanCount != null) {
        parts.push(`${result.europeCount ?? result.balkanCount} Europe`);
      }
      if (result.asiaCount != null) {
        parts.push(`${result.asiaCount} Asia`);
      }
      if (result.alphaaCount != null) {
        parts.push(`${result.alphaaCount} ${MAIN_PROJECT_LABEL}`);
      }
      for (const [name, count] of Object.entries(result.projectCounts ?? {})) {
        parts.push(`${count} ${name}`);
      }
      if (result.skippedCount) {
        parts.push(
          result.missingTabs?.length
            ? `${result.skippedCount} skipped (no "${result.missingTabs.join('", "')}" tab in the sheet)`
            : `${result.skippedCount} skipped (project has no tab)`
        );
      }
      toast.success(
        parts.length > 0
          ? `${result.message} (${parts.join(", ")} accounts)`
          : result.message
      );
      if (refreshAfterSync) router.refresh();
    });
  }

  const isPending = pending;

  return (
    <motion.div layout whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
      {variant === "button" ? (
        <button
          type="button"
          aria-label={ariaLabel}
          disabled={isPending}
          onClick={handleSync}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-hairline)] px-3 py-2 text-[13px] font-semibold text-[var(--color-ink)] outline-none hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sheet className="h-4 w-4" aria-hidden="true" />
          {isPending ? "Syncing…" : label}
        </button>
      ) : (
        <button
          type="button"
          aria-label={ariaLabel}
          title={title}
          disabled={isPending}
          onClick={handleSync}
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] outline-none hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sheet className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </motion.div>
  );
}
