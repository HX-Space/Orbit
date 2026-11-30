"use client";

import { createElement } from "react";
import type { ComponentType, SVGProps } from "react";
import * as Flags from "country-flag-icons/react/3x2";
import { baseCountryFromDisplay } from "@/lib/overview-country-display";
import { ALL_SETUP_COUNTRIES } from "@/lib/setup-options";
import type { CountryFlagProps } from "@/types/setup";

type FlagComponent = ComponentType<SVGProps<SVGSVGElement>>;

/** ISO 3166-1 alpha-2 codes for setup countries. */
const SETUP_COUNTRY_ISO: Record<(typeof ALL_SETUP_COUNTRIES)[number], string> = {
  Angola: "AO",
  Borkina: "BF",
  Cameroon: "CM",
  "Central African Republic": "CF",
  Chad: "TD",
  Comoros: "KM",
  Congo: "CG",
  Djibouti: "DJ",
  Gabon: "GA",
  Ghana: "GH",
  Guinea: "GN",
  "Ivory Coast": "CI",
  Libya: "LY",
  Madagascar: "MG",
  Mali: "ML",
  Mauritania: "MR",
  Mauritius: "MU",
  Mozambique: "MZ",
  Niger: "NE",
  Nigeria: "NG",
  Rwanda: "RW",
  Senegal: "SN",
  Somalia: "SO",
  "South Sudan": "SS",
  Sudan: "SD",
  "Sudan 2": "SD",
  Tanzania: "TZ",
  Uganda: "UG",
  Zambia: "ZM",
  Slovakia: "SK",
  "Slovakia 2": "SK",
  Moldova: "MD",
  "Moldova 2": "MD",
  Slovenia: "SI",
  Macedonia: "MK",
  Bulgaria: "BG",
  Bosnia: "BA",
  Palestine: "PS",
  Turkey: "TR",
  Iran: "IR",
  "North Korea": "KP",
  "South Korea": "KR",
  Japan: "JP",
  Mongolia: "MN",
  Azerbaijan: "AZ",
  Armenia: "AM",
  Iraq: "IQ",
  Bahrain: "BH",
  Kuwait: "KW",
  Oman: "OM",
  Georgia: "GE",
};

/** Legacy Main roster countries that are not in Strategy setup lists. */
const LEGACY_COUNTRY_ISO: Record<string, string> = {
  Egypt: "EG",
};

const COUNTRY_ISO: Record<string, string> = {
  ...SETUP_COUNTRY_ISO,
  ...LEGACY_COUNTRY_ISO,
};

const FLAGS_BY_ISO = Flags as Record<string, FlagComponent | undefined>;

/** Stable flag components, resolved once at module load. */
const FLAG_BY_COUNTRY: Partial<Record<string, FlagComponent>> = {};
for (const [name, iso] of Object.entries(COUNTRY_ISO)) {
  const flag = FLAGS_BY_ISO[iso];
  if (flag) FLAG_BY_COUNTRY[name] = flag;
}

/**
 * Any other country (e.g. ones added in Strategy, like Peru or El Salvador):
 * English country name → ISO code, from the built-in Intl region names.
 */
const ISO_BY_ENGLISH_NAME: Record<string, string> = (() => {
  const byName: Record<string, string> = {};
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (const a of letters) {
      for (const b of letters) {
        const code = `${a}${b}`;
        const name = names.of(code);
        if (name && name !== code && FLAGS_BY_ISO[code]) byName[name.toLowerCase()] = code;
      }
    }
  } catch {
    // No Intl region names: only the fixed list above has flags.
  }
  // Common short names that differ from the official English name.
  Object.assign(byName, {
    usa: "US",
    "united states of america": "US",
    us: "US",
    uk: "GB",
    "north korea": "KP",
    "south korea": "KR",
    "ivory coast": "CI",
    "czech republic": "CZ",
    russia: "RU",
    "bosnia and herzegovina": "BA",
  });
  return byName;
})();

/**
 * A short or loose name ("Salvador", "Congo Republic", "Moldova 2"): the one
 * country whose English name contains it as whole words. Several matches = none.
 */
function looseIsoForCountry(country: string): string | null {
  const key = country
    .toLowerCase()
    .replace(/\s+\d+$/, "")
    .replace(/^the\s+/, "")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!key) return null;
  if (ISO_BY_ENGLISH_NAME[key]) return ISO_BY_ENGLISH_NAME[key];
  if (key.length < 4) return null;
  const words = key.split(" ");
  const found = new Set<string>();
  for (const [name, iso] of Object.entries(ISO_BY_ENGLISH_NAME)) {
    const nameWords = name.replace(/[^\p{L}\s]/gu, " ").split(/\s+/);
    if (words.every((word) => nameWords.includes(word))) found.add(iso);
  }
  return found.size === 1 ? [...found][0]! : null;
}

function isoForCountry(country: string): string | null {
  const base = baseCountryFromDisplay(country).trim();
  return (
    COUNTRY_ISO[base] ??
    ISO_BY_ENGLISH_NAME[base.toLowerCase()] ??
    looseIsoForCountry(base)
  );
}

export function countryIsoCode(country: string): string | null {
  return isoForCountry(country);
}

export function CountryFlag({ country, title, className }: CountryFlagProps) {
  const flagCountry = baseCountryFromDisplay(country);
  const iso = FLAG_BY_COUNTRY[flagCountry] ? null : isoForCountry(flagCountry);
  const flag = FLAG_BY_COUNTRY[flagCountry] ?? (iso ? FLAGS_BY_ISO[iso] : undefined);
  if (!flag) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex h-4 w-6 items-center justify-center rounded-[2px] bg-[var(--color-hairline)] text-[10px] ${className ?? ""}`}
      >
        ?
      </span>
    );
  }

  return createElement(flag, {
    "aria-label": title ?? flagCountry,
    "aria-hidden": title ? undefined : true,
    className: `inline-block h-4 w-6 shrink-0 rounded-[2px] object-cover shadow-sm ${className ?? ""}`,
  });
}
