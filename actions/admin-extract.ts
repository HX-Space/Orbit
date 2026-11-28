"use server";

import { requirePagePermission, type AdminViewer } from "@/lib/admin-access";
import { baseCountryFromDisplay } from "@/lib/overview-country-display";
import {
  fetchAdminExtract,
  mergeAdminExtractResults,
} from "@/lib/admin-extract-data";
import { fetchEmployeeCreateProjectOptions } from "@/lib/employee-create-projects-data";
import { isBuiltInSetupRegion } from "@/lib/setup-options";
import { isExtractPlatform } from "@/lib/admin-extract-platform";
import {
  isExtractCountryFilter,
  isExtractRoleFilter,
} from "@/lib/admin-extract-filters";
import type { AccountScope } from "@/types/db";
import type {
  AdminExtractFilters,
  AdminExtractResult,
  AdminExtractRoleFilter,
  AdminExtractSpareFilter,
  AdminExtractStatusFilter,
  AdminExtractRegionFilter,
} from "@/types/admin";

function normalizeFilters(
  input: AdminExtractFilters,
  projectRegions: string[],
  /** Countries of projects created in Strategy (not in the built-in lists). */
  projectCountries: Set<string>
): AdminExtractFilters {
  const region: AdminExtractRegionFilter =
    input.region === "Africa" ||
    input.region === "Europe" ||
    input.region === "Alphaa" ||
    input.region === "Asia" ||
    projectRegions.includes(input.region)
      ? input.region
      : "all";
  const platforms = (input.platforms ?? []).filter((platform) =>
    isExtractPlatform(platform)
  );
  const scopes = (input.scopes ?? []).filter((scope): scope is AccountScope =>
    scope === "personal" || scope === "umbrella"
  );
  const countries = (input.countries ?? []).filter(
    (country) => isExtractCountryFilter(country) || projectCountries.has(country)
  );
  const roles = (input.roles ?? []).filter((role): role is AdminExtractRoleFilter =>
    isExtractRoleFilter(role)
  );
  const status: AdminExtractStatusFilter =
    input.status === "all" ||
    input.status === "archived" ||
    input.status === "suspended"
      ? input.status
      : "active";
  const spare: AdminExtractSpareFilter =
    input.spare === "include" || input.spare === "only"
      ? input.spare
      : "exclude";

  return {
    region,
    countries,
    platforms,
    scopes,
    roles,
    status,
    spare,
  };
}

/**
 * Operation Managers only ever get their own project and countries, whatever the
 * filters ask for (the page hides other countries; this enforces it on the server).
 * Returns null when they have no countries at all.
 */
function scopeFiltersForViewer(
  filters: AdminExtractFilters,
  viewer: AdminViewer
): AdminExtractFilters[] | null {
  if (viewer.role !== "op") return [filters];
  const scope = viewer.scope;
  if (!scope || scope.countries.length === 0) return null;
  // One pass per project the OP can access (all of them, or the one picked).
  const projects = scope.projects.filter(
    (project) =>
      project.countries.length > 0 &&
      (filters.region === "all" || project.region === filters.region)
  );
  const passes = projects.map((project) => {
    const allowed = new Set(project.countries);
    const picked = filters.countries.filter((country) =>
      allowed.has(baseCountryFromDisplay(country))
    );
    return {
      ...filters,
      region: project.region as AdminExtractRegionFilter,
      countries: picked.length > 0 ? picked : [...project.countries],
    };
  });
  return passes.length > 0 ? passes : null;
}

export async function runAdminExtract(
  input: AdminExtractFilters
): Promise<AdminExtractResult | { error: string }> {
  try {
    const viewer = await requirePagePermission("extract", "canRead");
    const customProjects = (await fetchEmployeeCreateProjectOptions()).filter(
      (project) => !isBuiltInSetupRegion(project.region)
    );
    const projectRegions = customProjects.map((project) => project.region);
    const projectCountries = new Set(customProjects.flatMap((project) => project.countries));
    const filters = scopeFiltersForViewer(
      normalizeFilters(input, projectRegions, projectCountries),
      viewer
    );
    if (!filters) {
      return {
        rows: [],
        summary: {
          total: 0,
          byRegion: [],
          byCountry: [],
          byPlatform: [],
          byScope: [],
          byRole: [],
        },
      };
    }
    if (filters.length === 1) return await fetchAdminExtract(filters[0]!);
    const results = await Promise.all(filters.map((item) => fetchAdminExtract(item)));
    return mergeAdminExtractResults(results);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Extract failed.",
    };
  }
}
