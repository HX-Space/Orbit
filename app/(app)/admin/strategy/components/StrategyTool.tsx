"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useCreateStrategyProject } from "@/hooks/useCreateStrategyProject";
import { useDeleteStrategyProject } from "@/hooks/useDeleteStrategyProject";
import { useSaveStrategyProject } from "@/hooks/useSaveStrategyProject";
import { strategyHrefForProject } from "@/lib/strategy-tabs";
import { StrategyBookTabs } from "./StrategyBookTabs";
import { StrategyDeleteProjectModal } from "./StrategyDeleteProjectModal";
import { StrategyEmptyState } from "./StrategyEmptyState";
import { StrategyTemplateDownloadButton } from "./StrategyTemplateDownloadButton";
import { SyncSheetsButton } from "@/components/admin/SyncSheetsButton";
import { StrategyNewProjectButton } from "./StrategyNewProjectButton";
import { StrategyNewProjectModal } from "./StrategyNewProjectModal";
import { StrategyProjectPanel } from "./StrategyProjectPanel";
import { StrategyProjectImportModal } from "./StrategyProjectImportModal";
import { projectRegionValue } from "@/lib/employee-create-projects";
import { isBuiltInSetupRegion } from "@/lib/setup-options";
import type {
  StrategyCreateProjectInput,
  StrategySaveProjectInput,
  StrategyToolProps,
} from "@/types/strategy";

export function StrategyTool({
  selectedSlug,
  projects,
  activeProject,
  regionOptions,
  canEdit = false,
  canImport = false,
  canSyncSheets = false,
  downloadTabs,
  canDownloadAccounts = false,
  sheetTab,
  lastSync = null,
}: StrategyToolProps) {
  const [importOpen, setImportOpen] = useState(false);
  const router = useRouter();
  const { createProject, pending: creating } = useCreateStrategyProject();
  const { saveProject, pending: savingProject } = useSaveStrategyProject();
  const { deleteProject, pending: deleting } = useDeleteStrategyProject();
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleCreateProject(input: StrategyCreateProjectInput) {
    setCreateError(null);
    const result = await createProject(input);
    if (!result.ok) {
      setCreateError(result.error);
      return;
    }
    toast.success(`${result.project.name} created.`);
    setCreateOpen(false);
    router.push(strategyHrefForProject(result.project.slug));
    router.refresh();
  }

  async function handleSaveProject(input: StrategySaveProjectInput) {
    const result = await saveProject(input);
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    toast.success(`${activeProject?.name ?? "Project"} saved.`);
    router.refresh();
    return true;
  }

  async function handleDeleteProject() {
    if (!activeProject) return;
    setDeleteError(null);
    const result = await deleteProject(activeProject.slug);
    if (!result.ok) {
      setDeleteError(result.error);
      return;
    }
    const remaining = projects.filter((item) => item.slug !== activeProject.slug);
    toast.success(`${activeProject.name} deleted.`);
    setDeleteOpen(false);
    if (remaining[0]) {
      router.push(strategyHrefForProject(remaining[0].slug));
    } else {
      router.push("/admin/strategy");
    }
    router.refresh();
  }

  function openCreate() {
    if (!canEdit) return;
    setCreateError(null);
    setCreateOpen(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <StrategyBookTabs selectedSlug={selectedSlug} projects={projects} />
          {activeProject ? (
            <p className="text-[13px] text-[var(--color-muted)]">
              <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                {activeProject.totalAccounts}
              </span>
              {" "}
              accounts
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StrategyTemplateDownloadButton
            tabs={downloadTabs}
            canIncludeAccounts={canDownloadAccounts}
          />
          {canImport && activeProject ? (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              aria-label={`Import all accounts for ${activeProject.name}`}
              className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 text-[13px] font-semibold text-[var(--color-ink)] outline-none hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
            >
              Import accounts
            </button>
          ) : null}
          {canSyncSheets ? (
            <SyncSheetsButton variant="button" label="Sync sheets" refreshAfterSync />
          ) : null}
          {canEdit ? <StrategyNewProjectButton onClick={openCreate} /> : null}
        </div>
      </div>

      {projects.length === 0 ? (
        <StrategyEmptyState onCreate={canEdit ? openCreate : undefined} />
      ) : activeProject ? (
        <div className="min-w-0 rounded-[20px] border border-[var(--color-hairline)] bg-[var(--color-surface)] p-4 sm:p-5">
          <StrategyProjectPanel
            key={activeProject.slug}
            project={activeProject}
            saving={savingProject}
            regionOptions={regionOptions}
            canEdit={canEdit}
            sheetTab={sheetTab}
            lastSync={lastSync}
            onSave={handleSaveProject}
            onDelete={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          />
        </div>
      ) : (
        <p className="rounded-[20px] border border-[var(--color-hairline)] bg-[var(--color-surface)] px-5 py-12 text-center text-[14px] text-[var(--color-muted)]">
          That project was not found.
        </p>
      )}

      {canImport && activeProject ? (
        <StrategyProjectImportModal
          open={importOpen}
          projectSlug={activeProject.slug}
          projectName={activeProject.name}
          canReplace={
            !isBuiltInSetupRegion(projectRegionValue(activeProject.slug, activeProject.name)) &&
            projectRegionValue(activeProject.slug, activeProject.name) !== "Alphaa"
          }
          onClose={() => setImportOpen(false)}
        />
      ) : null}

      {canEdit ? (
        <>
          <StrategyNewProjectModal
            open={createOpen}
            pending={creating}
            error={createError}
            regionOptions={regionOptions}
            onClose={() => setCreateOpen(false)}
            onCreate={handleCreateProject}
          />
          <StrategyDeleteProjectModal
            open={deleteOpen}
            pending={deleting}
            error={deleteError}
            name={activeProject?.name ?? "this project"}
            onClose={() => setDeleteOpen(false)}
            onConfirm={handleDeleteProject}
          />
        </>
      ) : null}
    </div>
  );
}
