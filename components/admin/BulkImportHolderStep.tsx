"use client";

import { useMemo } from "react";
import { AdminCountrySelect } from "@/components/admin/AdminCountrySelect";
import { CountryFlag } from "@/lib/country-icons";
import { bulkImportHolderKey } from "@/lib/bulk-import-parse";
import { MAIN_PROJECT_LABEL, regionDisplayLabel } from "@/lib/project-labels";
import {
  ALPHAA_EXCLUSIVE_SETUP_COUNTRIES,
  EUROPE_SETUP_COUNTRIES,
  SETUP_COUNTRIES,
  isCountryInEmployeeListRegion,
  setupCountriesForRegion,
  setupRegionForCountry,
  type SetupRegion,
} from "@/lib/setup-options";
import type { BulkImportHolderStepProps, BulkImportProject } from "@/types/admin";

const ALL_REGIONS: SetupRegion[] = ["Africa", "Europe", "Alphaa", "Asia"];

const fieldClass =
  "cursor-pointer rounded-lg outline-none border border-[var(--color-hairline)] bg-[var(--color-cream-tint)] px-3 py-2.5 text-[15px] font-medium text-[var(--color-ink)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]";

function regionsForAllowedCountries(
  allowedCountries: string[] | undefined,
  projects: BulkImportProject[]
): SetupRegion[] {
  // Projects created in Strategy (e.g. US) can be picked too.
  const custom = projects
    .filter(
      (project) =>
        !allowedCountries?.length ||
        project.countries.some((country) => allowedCountries.includes(country))
    )
    .map((project) => project.region);
  if (!allowedCountries?.length) return [...ALL_REGIONS, ...custom];
  const allowed = new Set(allowedCountries);
  const regions: SetupRegion[] = [];
  if (SETUP_COUNTRIES.some((country) => allowed.has(country))) {
    regions.push("Africa");
  }
  if (EUROPE_SETUP_COUNTRIES.some((country) => allowed.has(country))) {
    regions.push("Europe");
  }
  if (ALPHAA_EXCLUSIVE_SETUP_COUNTRIES.some((country) => allowed.has(country))) {
    regions.push("Alphaa");
  }
  return [...regions, ...custom];
}

export function BulkImportHolderStep({
  holders,
  projects,
  holderId,
  region,
  country,
  allowedCountries,
  onHolderIdChange,
  onRegionChange,
  onCountryChange,
}: BulkImportHolderStepProps) {
  const regionOptions = useMemo(() => {
    const options = regionsForAllowedCountries(allowedCountries, projects);
    // The holder's own project must stay pickable (e.g. Main for Somalia).
    return region && !options.includes(region) ? [...options, region] : options;
  }, [allowedCountries, projects, region]);
  const allowedSet = useMemo(
    () => (allowedCountries?.length ? new Set(allowedCountries) : null),
    [allowedCountries]
  );
  const countryOptions = useMemo(() => {
    const base = region
      ? [...setupCountriesForRegion(region, projects)]
      : allowedCountries?.length
        ? [...allowedCountries]
        : [];
    const filtered = allowedSet
      ? base.filter((item) => allowedSet.has(item))
      : base;
    return [...new Set(filtered)].sort((a, b) => a.localeCompare(b));
  }, [allowedCountries, allowedSet, projects, region]);

  const assignedRegion = region || (country ? setupRegionForCountry(country) : "");

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="flex min-w-0 flex-col gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
        Account holder
        <select
          value={holderId}
          aria-label="Select account holder"
          onChange={(event) => onHolderIdChange(event.target.value)}
          className={fieldClass}
        >
          <option value="">Select an account holder</option>
          {holders.map((holder) => (
            <option
              key={bulkImportHolderKey(holder.source, holder.id, holder.country)}
              value={bulkImportHolderKey(holder.source, holder.id, holder.country)}
            >
              {holder.full_name}
              {holder.country ? ` — ${holder.country}` : ""}
              {holder.source === "alphaa" ? ` · ${MAIN_PROJECT_LABEL}` : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
        Region
        <select
          value={region}
          aria-label="Select region"
          onChange={(event) => {
            const nextRegion = event.target.value as "" | SetupRegion;
            onRegionChange(nextRegion);
            if (
              country &&
              nextRegion &&
              !isCountryInEmployeeListRegion(
                country,
                nextRegion,
                projects.map((project) => ({ ...project, slug: "", name: project.region }))
              )
            ) {
              onCountryChange("");
            }
          }}
          className={fieldClass}
        >
          <option value="">Select a region</option>
          {regionOptions.map((option) => (
            <option key={option} value={option}>
              {regionDisplayLabel(option)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)] sm:col-span-2">
        Country
        <AdminCountrySelect
          value={country}
          countries={allowedSet || region ? countryOptions : undefined}
          disabled={!region}
          ariaLabel="Select country for bulk import"
          onChange={onCountryChange}
        />
      </label>
      {country ? (
        <p className="sm:col-span-2 inline-flex items-center gap-2 text-[13px] text-[var(--color-muted)]">
          <CountryFlag country={country} title={country} className="h-4 w-6" />
          Accounts in this file will be assigned to this holder in {country}
          {assignedRegion ? ` (${regionDisplayLabel(assignedRegion)})` : ""}.
        </p>
      ) : null}
    </div>
  );
}
