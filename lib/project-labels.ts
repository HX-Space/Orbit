/** User-facing name for the legacy Alphaa / ALPHAA book and roster. */
export const MAIN_PROJECT_LABEL = "Main";

/** Display name for a region key; the "Alphaa" key shows as the main project. */
export function regionDisplayLabel(region: string): string {
  return region === "Alphaa" ? MAIN_PROJECT_LABEL : region;
}

/**
 * The Google Sheet "Region" an account is sent with: Main accounts carry their own
 * saved region (e.g. Africa); every other project's tab shows the project.
 */
export function accountSheetRegion(
  projectRegion: string | null | undefined,
  savedRegion: string | null | undefined
): string {
  const project = projectRegion?.trim() ?? "";
  if (project.toLowerCase() === "alphaa") {
    return (savedRegion ?? "").trim().toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return regionDisplayLabel(project);
}

export function mainProjectDisplayCountry(country: string): string {
  return `${country} (${MAIN_PROJECT_LABEL})`;
}
