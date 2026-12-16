import type { Metadata } from "next";
import { requireAdminPageAccess, viewerAllows } from "@/lib/admin-access";
import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { adminViewStrategy } from "@/lib/admin-view";
import {
  fetchStrategyProjectRegionOptions,
  fetchStrategyProjects,
} from "@/lib/strategy-projects-data";
import { strategySelectedSlug } from "@/lib/strategy-tabs";
import { strategyTemplateTabNames } from "@/lib/strategy-template-export";
import { resolveSheetTabs } from "@/lib/strategy-sheet-tabs";
import { fetchStrategyLastSync } from "@/lib/strategy-last-sync";
import { StrategyTool } from "./components/StrategyTool";
import type { StrategyPageSearchParams, StrategySheetTabInfo } from "@/types/strategy";

type StrategyPageProps = {
  searchParams: Promise<StrategyPageSearchParams>;
};

export async function generateMetadata({
  searchParams,
}: StrategyPageProps): Promise<Metadata> {
  const params = await searchParams;
  const projects = await fetchStrategyProjects();
  const selectedSlug = strategySelectedSlug(params, projects);
  const project = projects.find((item) => item.slug === selectedSlug);
  return {
    title: `Strategy · ${project?.name ?? "Projects"}`,
  };
}

export default async function AdminStrategyPage({ searchParams }: StrategyPageProps) {
  const viewer = await requireAdminPageAccess("strategy");

  const params = await searchParams;
  const [allProjects, regionOptions] = await Promise.all([
    fetchStrategyProjects(),
    fetchStrategyProjectRegionOptions(),
  ]);

  const projects =
    viewer.role === "op" && viewer.scope
      ? allProjects.filter((project) =>
          viewer.scope!.projects.some((item) => item.projectSlug === project.slug)
        )
      : allProjects;

  const selectedSlug = strategySelectedSlug(params, projects);
  const activeProject =
    projects.find((item) => item.slug === selectedSlug) ?? null;
  const downloadTabs = await strategyTemplateTabNames(
    viewer.role === "op" && viewer.scope
      ? viewer.scope.projects.map((item) => item.projectSlug)
      : undefined
  );
  const sheetTabInfo = activeProject
    ? (await resolveSheetTabs()).byProject.get(activeProject.slug)
    : undefined;
  const sheetTab: StrategySheetTabInfo | undefined =
    sheetTabInfo?.kind === "joins"
      ? { kind: "joins", tab: sheetTabInfo.tab }
      : sheetTabInfo;
  const lastSync = await fetchStrategyLastSync(sheetTab?.tab);

  return (
    <AdminWorkspace view={adminViewStrategy()}>
      <StrategyTool
        key={selectedSlug ?? "empty"}
        selectedSlug={selectedSlug}
        projects={projects}
        activeProject={activeProject}
        regionOptions={regionOptions}
        canEdit={viewer.canEditStrategy}
        canImport={viewer.role === "admin"}
        canSyncSheets={viewerAllows(viewer, "sync_sheets", "canUpdate")}
        downloadTabs={downloadTabs}
        canDownloadAccounts={viewerAllows(viewer, "extract", "canRead")}
        sheetTab={sheetTab}
        lastSync={lastSync}
      />
    </AdminWorkspace>
  );
}
