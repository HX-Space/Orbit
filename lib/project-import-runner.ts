"use client";

import toast from "react-hot-toast";
import type { BulkImportAccountDraft, ProjectImportMode, ProjectImportResult } from "@/types/admin";

/** Project whose import is running (one at a time), kept outside any page. */
let running: string | null = null;

function warnBeforeLeaving(event: BeforeUnloadEvent) {
  event.preventDefault();
}

function doneMessage(projectName: string, mode: ProjectImportMode, result: ProjectImportResult) {
  return mode === "replace"
    ? `${projectName} replaced: ${result.imported} added, ${result.updated ?? 0} kept, ${result.deleted ?? 0} deleted` +
        (result.created ? `, ${result.created} new employees` : "") +
        (result.employeesRemoved ? `, ${result.employeesRemoved} employees not in the sheet deleted` : "") +
        (result.employeesMoved ? `, ${result.employeesMoved} employees moved to the sheet's country` : "") +
        (result.sharedPlaces ? `, ${result.sharedPlaces} shared places added` : "") +
        (result.skipped ? `, ${result.skipped} saved in another project skipped` : "") +
        "."
    : `Imported ${result.imported} accounts into ${projectName}` +
        (result.created ? `, ${result.created} new employees` : "") +
        (result.employeesMoved ? `, ${result.employeesMoved} employees moved to the sheet's country` : "") +
        (result.sharedPlaces ? `, ${result.sharedPlaces} shared places added` : "") +
        (result.skipped ? `, ${result.skipped} already saved skipped` : "") +
        ".";
}

/**
 * Runs a Strategy project import in the background: the window closes and the
 * admin can move between Orbit pages; a toast says when it is done. Only a full
 * reload or closing the tab loses the toast (the browser warns first); the
 * import itself still finishes on the server.
 */
export function startProjectImport(input: {
  projectSlug: string;
  projectName: string;
  rows: BulkImportAccountDraft[];
  mode: ProjectImportMode;
  /** Called after it finishes, e.g. router.refresh. */
  onDone?: () => void;
}): boolean {
  if (running) {
    toast.error(`${running} accounts are still importing. Wait for it to finish.`);
    return false;
  }
  const { projectSlug, projectName, rows, mode, onDone } = input;
  running = projectName;
  window.addEventListener("beforeunload", warnBeforeLeaving);
  const toastId = toast.loading(
    `Importing ${rows.length} ${projectName} accounts… You can keep working; you'll see a message when it's done.`,
    { duration: Infinity }
  );

  void (async () => {
    try {
      const response = await fetch("/api/admin/project-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectSlug, rows, mode }),
      });
      const result = (await response.json().catch(() => ({
        error: "The import didn't answer. Check the project before trying again.",
      }))) as ProjectImportResult | { error: string };
      if ("error" in result) {
        toast.error(`${projectName} import failed: ${result.error}`, { id: toastId, duration: 10000 });
      } else {
        toast.success(doneMessage(projectName, mode, result), { id: toastId, duration: 10000 });
      }
    } catch {
      toast.error(
        `${projectName} import lost its connection. It may still finish; check the project before trying again.`,
        { id: toastId, duration: 10000 }
      );
    } finally {
      running = null;
      window.removeEventListener("beforeunload", warnBeforeLeaving);
      onDone?.();
    }
  })();
  return true;
}
