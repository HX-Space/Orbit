import type {
  AdminEmployeePanel,
  AdminEmployeeProjectLabel,
  AdminEmployeeSource,
  AdminView,
} from "@/types/admin";
import { ROLE_LABELS } from "@/lib/role-hierarchy";
import { MAIN_PROJECT_LABEL } from "@/lib/project-labels";
import { setupRegionForCountry } from "@/lib/setup-options";

export function normalizeAdminEmployeePanel(
  raw: string | undefined
): AdminEmployeePanel {
  if (raw === "targets" || raw === "activity") {
    return raw;
  }
  return "profile";
}

/** Prefer `panel`; accept legacy `tab` as an alias. */
export function resolveAdminEmployeePanel(params: {
  panel?: string;
  tab?: string;
}): AdminEmployeePanel {
  return normalizeAdminEmployeePanel(params.panel ?? params.tab);
}

export function adminRoleBadge(role: string) {
  if (role in ROLE_LABELS) {
    return ROLE_LABELS[role as keyof typeof ROLE_LABELS];
  }
  return "Employee";
}

export function adminViewOverview(): AdminView {
  return { kind: "overview", title: "Overview" };
}

export function adminViewEmployees(): AdminView {
  return { kind: "employees", title: "Employees" };
}

export function adminViewEmployeeNew(): AdminView {
  return { kind: "employee_new", title: "New employee" };
}

export function adminEmployeeHref(
  id: number,
  source: "temp" | "alphaa" = "temp"
) {
  return source === "alphaa"
    ? `/admin/employees/alphaa/${id}`
    : `/admin/employees/${id}`;
}

export function adminViewEmployee(input: {
  employeeId: number;
  employeeName: string;
  role: string;
  panel: AdminEmployeePanel;
}): AdminView {
  return {
    kind: "employee",
    title: input.employeeName,
    employeeId: input.employeeId,
    employeeName: input.employeeName,
    roleBadge: adminRoleBadge(input.role),
    panel: input.panel,
  };
}

export function adminViewExtract(): AdminView {
  return { kind: "extract", title: "Data extract" };
}

export function adminViewStrategy(): AdminView {
  return { kind: "strategy", title: "Strategy" };
}

export function adminViewChecks(): AdminView {
  return { kind: "checks", title: "Daily checks" };
}

export function adminViewDataHealth(): AdminView {
  return { kind: "checks", title: "Data health" };
}

export function adminViewLogs(): AdminView {
  return { kind: "logs", title: "Activity log" };
}

export function adminViewAlphaaEmployee(input: {
  employeeName: string;
  role: string;
}): AdminView {
  return {
    kind: "alphaa_employee",
    title: input.employeeName,
    roleBadge: adminRoleBadge(input.role),
  };
}

export function adminWorkspaceBackHref(view: AdminView): string | null {
  switch (view.kind) {
    case "overview":
      return null;
    case "employees":
    case "extract":
    case "strategy":
    case "checks":
    case "logs":
      return "/admin";
    case "employee_new":
    case "employee":
    case "alphaa_employee":
      return "/admin/employees";
  }
}

export const ADMIN_EMPLOYEE_PANELS: {
  id: AdminEmployeePanel;
  label: string;
}[] = [
  { id: "profile", label: "Profile" },
  { id: "targets", label: "Targets" },
  { id: "activity", label: "Activity" },
];

/**
 * Saved temp_users.region → project region, or null when blank. Built-in
 * projects get their canonical value; Strategy-created projects keep their name.
 */
export function normalizeProjectRegion(
  region: string | null | undefined
): string | null {
  const trimmed = region?.trim() ?? "";
  const value = trimmed.toLowerCase();
  if (!value) return null;
  if (value === "alphaa" || value === "main") return "Alphaa";
  if (value === "africa") return "Africa";
  if (value === "europe" || value === "balkan") return "Europe";
  if (value === "asia") return "Asia";
  return trimmed;
}

/**
 * Country Managers that fit a person's project, then country. Falls back to the
 * project's other managers only — never to another project's.
 */
export function managersForProjectAndCountry<
  T extends { countries: string[]; region: string | null; home_country: string | null }
>(managers: T[], region: string | undefined, country: string | undefined): T[] {
  const wanted = normalizeProjectRegion(region);
  const sameProject = managers.filter((manager) => {
    const own = normalizeProjectRegion(manager.region);
    return !wanted || !own || wanted === own;
  });
  const matching = sameProject.filter((manager) => {
    if (!country) return true;
    if (manager.countries.length > 0) return manager.countries.includes(country);
    return !manager.home_country || manager.home_country === country;
  });
  // Never fall back to other projects' managers.
  return matching.length > 0 ? matching : sameProject;
}

export function adminEmployeeProjectLabel(
  source: AdminEmployeeSource,
  country?: string | null,
  region?: string | null
): AdminEmployeeProjectLabel {
  if (source === "alphaa") return MAIN_PROJECT_LABEL;
  const saved = normalizeProjectRegion(region);
  if (saved) return saved === "Alphaa" ? MAIN_PROJECT_LABEL : saved;
  return setupRegionForCountry(country ?? "") === "Europe" ? "Europe" : "Africa";
}

export function adminEmployeePanelsForSource(source: AdminEmployeeSource) {
  const panels =
    source === "alphaa"
      ? ADMIN_EMPLOYEE_PANELS.filter((panel) => panel.id === "profile")
      : ADMIN_EMPLOYEE_PANELS;
  return panels.filter((panel) => panel.id !== "activity");
}
