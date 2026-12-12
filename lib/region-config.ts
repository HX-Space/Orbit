import { ADMIN_COUNTRY_PLANS } from "@/lib/admin-country-targets";
import { baseCountryFromDisplay } from "@/lib/overview-country-display";
import type { AdminRegion, AdminRegionSlug } from "@/types/admin";

export {
  baseCountryFromDisplay,
  DUAL_REGION_COUNTRIES,
  isDualRegionCountry,
  overviewDisplayCountry,
} from "@/lib/overview-country-display";
export type { OverviewCountrySource } from "@/lib/overview-country-display";

export const EUROPE_COUNTRIES = [
  "Slovakia",
  "Moldova",
  "Slovenia",
  "Macedonia",
  "Bulgaria",
  "Bosnia",
  "Moldova 2",
  "Slovakia 2",
] as const;

/** @deprecated Use EUROPE_COUNTRIES */
export const BALKAN_COUNTRIES = EUROPE_COUNTRIES;

/** ALPHAA (Main) coverage + sheet export (temp_users region Alphaa). */
export const ALPHAA_COUNTRIES = [
  "Sudan",
  "Somalia",
  "Palestine",
  "Turkey",
  "Iran",
] as const;

export const AFRICA_PLAN_COUNTRIES = [
  ...ADMIN_COUNTRY_PLANS.map((plan) => plan.country),
  // Sudan's second team, kept apart after Africa 2 was merged into Africa
  // (like Moldova 2 / Slovakia 2 in EUROPE_COUNTRIES).
  "Sudan 2",
];

export const ASIA_COUNTRIES = [
  "North Korea",
  "South Korea",
  "Japan",
  "Mongolia",
  "Azerbaijan",
  "Armenia",
  "Iraq",
  "Bahrain",
  "Kuwait",
  "Oman",
  "Georgia",
] as const;

export type CountryRegion = "Africa" | "Europe" | "Alphaa" | "Asia";

export function isLegacyAdminRegion(
  region: string
): region is "Overview" | "Africa" | "Europe" | "Alphaa" {
  return (
    region === "Overview" ||
    region === "Africa" ||
    region === "Europe" ||
    region === "Alphaa"
  );
}

export function adminRegionFromSlug(value: string | undefined): AdminRegion {
  const slug = value?.trim().toLowerCase();
  if (!slug || slug === "overview") return "Overview";
  if (slug === "europe" || slug === "balkan") return "Europe";
  if (slug === "africa") return "Africa";
  if (slug === "alphaa") return "Alphaa";
  return slug;
}

export function adminRegionSlug(region: AdminRegion): AdminRegionSlug {
  if (region === "Europe") return "europe";
  if (region === "Africa") return "africa";
  if (region === "Alphaa") return "alphaa";
  if (region === "Overview") return "overview";
  return region;
}

/** Strategy book slug → Overview region key used in coverage filters. */
export function adminRegionFromStrategySlug(slug: string): AdminRegion {
  return adminRegionFromSlug(slug);
}

/** Countries tracked via temp_users + temp_social_media_accounts (Africa/Europe tabs). */
export function isTempPlanCountry(value: string) {
  const base = baseCountryFromDisplay(value);
  return (
    (AFRICA_PLAN_COUNTRIES as readonly string[]).includes(base) ||
    (EUROPE_COUNTRIES as readonly string[]).includes(base)
  );
}

export function regionForCountry(country: string): CountryRegion | null {
  if (isTempPlanCountry(country) || isAfricaSetupCountry(country)) {
    return (EUROPE_COUNTRIES as readonly string[]).includes(country)
      ? "Europe"
      : "Africa";
  }

  if ((ALPHAA_COUNTRIES as readonly string[]).includes(country)) {
    return "Alphaa";
  }

  if ((ASIA_COUNTRIES as readonly string[]).includes(country)) {
    return "Asia";
  }

  return null;
}

export function isAsiaCountry(value: string) {
  return (ASIA_COUNTRIES as readonly string[]).includes(value);
}

function isAfricaSetupCountry(country: string) {
  // Non-plan Africa setup countries (e.g. Congo) still resolve to Africa.
  const africaOnly = new Set([
    "Congo",
    "Central African Republic",
    "Ghana",
    "Guinea",
    "Mauritius",
    "South Sudan",
    "Niger",
    "Djibouti",
    "Comoros",
    "Ivory Coast",
    "Gabon",
    "Uganda",
    "Libya",
    "Rwanda",
    "Mauritania",
    "Senegal",
    "Cameroon",
    "Somalia",
    "Borkina",
    "Angola",
    "Tanzania",
    "Mozambique",
    "Madagascar",
    "Zambia",
    "Nigeria",
    "Mali",
    "Chad",
    "Sudan",
  ]);
  return africaOnly.has(country);
}

export function isEuropeCountry(value: string) {
  return (EUROPE_COUNTRIES as readonly string[]).includes(value);
}

/** @deprecated Use isEuropeCountry */
export const isBalkanCountry = isEuropeCountry;

export function isAlphaaCountry(value: string) {
  const base = baseCountryFromDisplay(value);
  return (ALPHAA_COUNTRIES as readonly string[]).includes(base);
}

/** Map Overview display labels (e.g. Sudan (Africa)) back to DB country names. */
export function baseCountriesFromDisplayFilter(
  displayCountries: string[] | null,
  baseCountries: readonly string[]
): string[] {
  if (!displayCountries) return [...baseCountries];
  const allowed = new Set(displayCountries.map(baseCountryFromDisplay));
  return baseCountries.filter((country) => allowed.has(country));
}
