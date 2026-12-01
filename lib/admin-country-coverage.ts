import { fetchSheetAccountCount } from "@/lib/overview-sheet-count";
import {
  fetchAlphaaCountryActuals,
  fetchAlphaaHolderActuals,
  fetchAlphaaScopeActuals,
  fetchAlphaaSpareCount,
} from "@/lib/alphaa-country-coverage-data";
import {
  addCreditedMainScopes,
  buildMainScopes,
  seatScopeTargets,
} from "@/lib/main-scope-coverage";
import { splitAlphaaCountryPlanSeats } from "@/lib/alphaa-country-targets";
import {
  ALPHAA_EXTRA_PLATFORM_KEYS,
  emptyAlphaaExtraPlatformCounts,
} from "@/lib/alphaa-coverage-platforms";
import {
  splitCountryPlanSeats,
  xPlanTarget,
} from "@/lib/admin-country-targets";
import {
  baseCountryFromDisplay,
  resolveOverviewActualKey,
} from "@/lib/overview-country-display";
import { MAIN_PROJECT_LABEL } from "@/lib/project-labels";
import {
  fetchEmployeeCreateProjectOptions,
  regionForProjectSlug,
} from "@/lib/employee-create-projects-data";
import {
  baseCountriesFromDisplayFilter,
  isDualRegionCountry,
  isLegacyAdminRegion,
} from "@/lib/region-config";
import {
  adminCountryPlansForRegion,
  adminPlanCountriesForRegion,
} from "@/lib/strategy-plans-data";
import { isAlphaaCountry, isEuropeCountry, isTempPlanCountry } from "@/lib/setup-options";
import {
  fetchTempCountryCoverage,
  type TempCountryActuals,
  type TempCoverageRegionScope,
  type TempHolderActuals,
} from "@/lib/temp-country-coverage-data";
import type {
  AdminCoverageCount,
  AdminCountryCoverage,
  AdminCountryCoverageFilter,
  AdminCountryCoverageHolder,
  AdminCountryCoverageRow,
  AdminCountryPlan,
  AdminCountrySeatQuota,
  AdminRegion,
  AlphaaExtraPlatformCounts,
  AlphaaExtraPlatformCoverage,
  AlphaaExtraPlatformKey,
  MainScopeCoverage,
} from "@/types/admin";
import type { MainScopeActuals } from "@/lib/main-scope-coverage";
import type { TempHolderTargets } from "@/lib/temp-country-coverage-data";
import { targetsGrandTotal } from "@/lib/strategy-platforms";
import type { StrategyScopeCounts } from "@/types/strategy";

type CountryActuals = TempCountryActuals & {
  extraPlatforms?: Record<AlphaaExtraPlatformKey, number>;
  /** Unique live accounts when known (ALPHAA). */
  accounts?: number;
};

type HolderActuals = TempHolderActuals & {
  extraPlatforms?: Record<AlphaaExtraPlatformKey, number>;
  accounts?: number;
};

const EMPTY_ACTUALS: CountryActuals = {
  employees: 0,
  x: 0,
  facebookPersonal: 0,
  facebookUmbrella: 0,
  instagram: 0,
  tiktok: 0,
  extraPlatforms: emptyAlphaaExtraPlatformCounts(),
};

const EMPTY_SEAT: AdminCountrySeatQuota = {
  x: 0,
  facebookPersonal: 0,
  facebookUmbrella: 0,
  instagram: 0,
  tiktok: 0,
  totalAccounts: 0,
  extraPlatforms: {},
};

function count(actual: number, target: number): AdminCoverageCount {
  return { actual, target };
}

/** Count toward plan totals: extras above a target never fill another gap. */
function credited(actual: number, target: number) {
  if (target <= 0) return 0;
  return Math.min(actual, target);
}

function creditedAccountsFrom(counts: {
  x: AdminCoverageCount;
  facebookPersonal: AdminCoverageCount;
  facebookUmbrella: AdminCoverageCount;
  instagram: AdminCoverageCount;
  tiktok: AdminCoverageCount;
  extraPlatforms?: AlphaaExtraPlatformCoverage;
}) {
  let total =
    credited(counts.x.actual, counts.x.target) +
    credited(counts.facebookPersonal.actual, counts.facebookPersonal.target) +
    credited(counts.facebookUmbrella.actual, counts.facebookUmbrella.target) +
    credited(counts.instagram.actual, counts.instagram.target) +
    credited(counts.tiktok.actual, counts.tiktok.target);

  if (counts.extraPlatforms) {
    for (const key of ALPHAA_EXTRA_PLATFORM_KEYS) {
      const platform = counts.extraPlatforms[key];
      if (platform) {
        total += credited(platform.actual, platform.target);
      }
    }
  }

  return total;
}

function buildExtraPlatformCoverage(
  actuals: Record<AlphaaExtraPlatformKey, number> | undefined,
  targets: AlphaaExtraPlatformCounts | undefined
): AlphaaExtraPlatformCoverage | undefined {
  if (!targets) return undefined;

  const coverage: AlphaaExtraPlatformCoverage = {};
  for (const key of ALPHAA_EXTRA_PLATFORM_KEYS) {
    const target = targets[key] ?? 0;
    if (target > 0) {
      coverage[key] = count(actuals?.[key] ?? 0, target);
    }
  }

  return Object.keys(coverage).length > 0 ? coverage : undefined;
}

function isAlphaaPlan(plan: AdminCountryPlan) {
  return plan.extraPlatforms !== undefined;
}

function emptyPlan(country: string): AdminCountryPlan {
  return {
    country,
    language: "—",
    resources: 0,
    xPersonal: 0,
    facebookPersonal: 0,
    xUmbrella: 0,
    facebookUmbrella: 0,
    instagram: 0,
    tiktok: 0,
    totalAccounts: 0,
  };
}

function seatQuotaFromTempUserTargets(
  targets: TempHolderActuals["targets"]
): AdminCountrySeatQuota {
  const x = targets.x;
  const facebookPersonal = targets.facebookPersonal;
  const facebookUmbrella = targets.facebookUmbrella;
  const instagram = targets.instagram;
  const tiktok = targets.tiktok;
  return {
    x,
    facebookPersonal,
    facebookUmbrella,
    instagram,
    tiktok,
    totalAccounts:
      x + facebookPersonal + facebookUmbrella + instagram + tiktok,
  };
}

function holderFromSeat(
  person: HolderActuals | null,
  seat: AdminCountrySeatQuota,
  vacantIndex: number,
  source: "temp" | "alphaa"
): AdminCountryCoverageHolder {
  const actuals = person ?? {
    x: 0,
    facebookPersonal: 0,
    facebookUmbrella: 0,
    instagram: 0,
    tiktok: 0,
    extraPlatforms: emptyAlphaaExtraPlatformCounts(),
  };
  const extraPlatforms = buildExtraPlatformCoverage(
    actuals.extraPlatforms,
    seat.extraPlatforms
  );
  const platformCounts = {
    x: count(actuals.x, seat.x),
    facebookPersonal: count(actuals.facebookPersonal, seat.facebookPersonal),
    facebookUmbrella: count(actuals.facebookUmbrella, seat.facebookUmbrella),
    instagram: count(actuals.instagram, seat.instagram),
    tiktok: count(actuals.tiktok, seat.tiktok),
    extraPlatforms,
  };

  return {
    id: person?.id ?? null,
    source,
    fullName: person?.fullName ?? `Unfilled resource ${vacantIndex}`,
    email: person?.email ?? null,
    vacant: !person,
    ...platformCounts,
    totalAccounts: count(
      person?.accounts ?? creditedAccountsFrom(platformCounts),
      seat.totalAccounts
    ),
  };
}

function seatsForPlan(plan: AdminCountryPlan, peopleCount: number) {
  if (isAlphaaPlan(plan) && plan.handlerSeat) {
    const count = Math.max(plan.resources, peopleCount, 1);
    return Array.from({ length: count }, () => plan.handlerSeat!);
  }
  if (isAlphaaPlan(plan)) return splitAlphaaCountryPlanSeats(plan);
  return splitCountryPlanSeats(plan);
}

function holdersForCountry(
  plan: AdminCountryPlan,
  people: HolderActuals[]
): AdminCountryCoverageHolder[] {
  const useEmployeeTargets = !isAlphaaPlan(plan);
  const seats = seatsForPlan(plan, people.length);
  const holders: AdminCountryCoverageHolder[] = [];
  const seatCount = Math.max(seats.length, people.length);
  let vacantIndex = 0;

  for (let index = 0; index < seatCount; index += 1) {
    const person = people[index] ?? null;
    let seat = seats[index] ?? EMPTY_SEAT;
    if (useEmployeeTargets && person?.targets) {
      seat = seatQuotaFromTempUserTargets(person.targets);
    }
    if (!person) vacantIndex += 1;
    holders.push(
      holderFromSeat(
        person,
        seat,
        vacantIndex,
        isAlphaaPlan(plan) ? "alphaa" : "temp"
      )
    );
  }

  return holders;
}

function toRow(
  plan: AdminCountryPlan,
  actuals: CountryActuals,
  people: HolderActuals[],
  onPlan: boolean
): AdminCountryCoverageRow {
  const x = count(actuals.x, xPlanTarget(plan));
  const facebookPersonal = count(actuals.facebookPersonal, plan.facebookPersonal);
  const facebookUmbrella = count(actuals.facebookUmbrella, plan.facebookUmbrella);
  const instagram = count(actuals.instagram, plan.instagram);
  const tiktok = count(actuals.tiktok, plan.tiktok);
  const extraPlatforms = buildExtraPlatformCoverage(
    actuals.extraPlatforms,
    plan.extraPlatforms
  );
  const platformCounts = {
    x,
    facebookPersonal,
    facebookUmbrella,
    instagram,
    tiktok,
    extraPlatforms,
  };

  return {
    country: plan.country,
    language: plan.language,
    onPlan,
    resources: count(actuals.employees, plan.resources),
    ...platformCounts,
    totalAccounts: count(
      actuals.accounts ?? creditedAccountsFrom(platformCounts),
      plan.totalAccounts
    ),
    holders: holdersForCountry(plan, people),
  };
}

/** Main tab: attach the personal / umbrella split to a country row and its holders. */
function withMainScopes(
  row: AdminCountryCoverageRow,
  plan: AdminCountryPlan,
  actuals: {
    byCountry: Map<string, MainScopeActuals>;
    byUser: Map<number, MainScopeActuals>;
  }
): AdminCountryCoverageRow {
  const countryActuals = actuals.byCountry.get(
    baseCountryFromDisplay(row.country).trim().toLowerCase()
  );
  const seats = row.holders.length;
  return {
    ...row,
    scopes: buildMainScopes(countryActuals, plan.projectTargets),
    holders: row.holders.map((holder, index) => ({
      ...holder,
      scopes: buildMainScopes(
        holder.id != null ? actuals.byUser.get(holder.id) : undefined,
        // Same seat targets as the plain cells: handler template, else an even share.
        plan.handlerTargets ??
          seatScopeTargets(plan.projectTargets, index, Math.min(plan.resources, seats))
      ),
    })),
  };
}

/** temp counts (Facebook by platform, X / Instagram / TikTok by type) → Main-style actuals. */
function tempScopeActuals(a: TempCountryActuals | TempHolderActuals): MainScopeActuals {
  const split = (total: number, umbrella = 0) => ({
    personal: Math.max(0, total - umbrella),
    umbrella,
  });
  return {
    twitter: split(a.x, a.xUmbrella),
    facebook: { personal: a.facebookPersonal, umbrella: a.facebookUmbrella },
    instagram: split(a.instagram, a.instagramUmbrella),
    tiktok: split(a.tiktok, a.tiktokUmbrella),
  };
}

/** Plan targets per scope: the Strategy numbers, else the plan's own columns. */
function tempPlanScopeTargets(plan: AdminCountryPlan): StrategyScopeCounts {
  if (plan.projectTargets && targetsGrandTotal(plan.projectTargets) > 0) {
    return plan.projectTargets;
  }
  return {
    twitter: { personal: plan.xPersonal, umbrella: plan.xUmbrella },
    facebook: { personal: plan.facebookPersonal, umbrella: plan.facebookUmbrella },
    instagram: { personal: plan.instagram },
    tiktok: { personal: plan.tiktok },
  };
}

/** An employee's own targets (one per platform; Instagram / TikTok / X count as Personal). */
function employeeScopeTargets(targets: TempHolderTargets): StrategyScopeCounts {
  return {
    twitter: { personal: targets.x },
    facebook: { personal: targets.facebookPersonal, umbrella: targets.facebookUmbrella },
    instagram: { personal: targets.instagram },
    tiktok: { personal: targets.tiktok },
  };
}

/**
 * A platform with one target (all on Personal, e.g. an employee's X target):
 * Umbrella accounts take their share of it, so Personal + Umbrella are measured
 * against the one target. 53 Personal + 6 Umbrella of 59 → 53 / 53 and 6 / 6.
 */
function shareSingleTargets(
  targets: StrategyScopeCounts,
  actuals: MainScopeActuals | undefined
): StrategyScopeCounts {
  const out: StrategyScopeCounts = { ...targets };
  for (const platform of ["twitter", "instagram", "tiktok"] as const) {
    const t = targets[platform];
    const personal = t?.personal ?? 0;
    if (!t || personal <= 0 || (t.umbrella ?? 0) > 0 || (t.native ?? 0) > 0) continue;
    const umbrella = Math.min(actuals?.[platform]?.umbrella ?? 0, personal);
    if (umbrella <= 0) continue;
    out[platform] = { personal: personal - umbrella, umbrella };
  }
  return out;
}

/**
 * Africa, Europe, Asia and Strategy projects: the same Personal / Umbrella
 * table as Main (one column group per platform).
 */
function withTempScopes(
  row: AdminCountryCoverageRow,
  plan: AdminCountryPlan,
  actuals: CountryActuals,
  people: HolderActuals[]
): AdminCountryCoverageRow {
  const planTargets = tempPlanScopeTargets(plan);
  const countryActuals = tempScopeActuals(actuals);
  const seats = row.holders.length;
  return {
    ...row,
    scopes: buildMainScopes(countryActuals, shareSingleTargets(planTargets, countryActuals)),
    holders: row.holders.map((holder, index) => {
      const person = people[index];
      const own = person?.targets;
      const ownTotal = own
        ? own.x + own.facebookPersonal + own.facebookUmbrella + own.instagram + own.tiktok
        : 0;
      const personActuals = person ? tempScopeActuals(person) : undefined;
      const targets =
        own && ownTotal > 0
          ? employeeScopeTargets(own)
          : (plan.handlerTargets ??
              seatScopeTargets(planTargets, index, Math.min(plan.resources, seats)));
      return {
        ...holder,
        scopes: buildMainScopes(personActuals, shareSingleTargets(targets, personActuals)),
      };
    }),
  };
}

function addCreditedExtraPlatforms(
  left: AlphaaExtraPlatformCoverage | undefined,
  right: AlphaaExtraPlatformCoverage | undefined
): AlphaaExtraPlatformCoverage | undefined {
  if (!right) return left;
  const merged: AlphaaExtraPlatformCoverage = { ...(left ?? {}) };

  for (const key of ALPHAA_EXTRA_PLATFORM_KEYS) {
    const next = right[key];
    if (!next) continue;
    const current = merged[key];
    merged[key] = current
      ? addCreditedCount(current, next)
      : { actual: credited(next.actual, next.target), target: next.target };
  }

  return Object.keys(merged).length > 0 ? merged : undefined;
}

function addCreditedCount(
  left: AdminCoverageCount,
  right: AdminCoverageCount
): AdminCoverageCount {
  return {
    actual: left.actual + credited(right.actual, right.target),
    target: left.target + right.target,
  };
}

/** Employee totals count every active handler — not capped at the plan seat count. */
function addResourceTotal(
  left: AdminCoverageCount,
  right: AdminCoverageCount
): AdminCoverageCount {
  return {
    actual: left.actual + right.actual,
    target: left.target + right.target,
  };
}

function uniqueBaseCountries(displayCountries: string[]): string[] {
  return [...new Set(displayCountries.map(baseCountryFromDisplay))];
}

async function splitCoverageCountries(
  countryFilter: string[] | null,
  region: AdminRegion | undefined
) {
  const [africaPlanCountries, europePlanCountries, alphaaPlanCountries] =
    await Promise.all([
      adminPlanCountriesForRegion("Africa"),
      adminPlanCountriesForRegion("Europe"),
      adminPlanCountriesForRegion("Alphaa"),
    ]);
  const allTempPlanCountries = [...africaPlanCountries, ...europePlanCountries];

  /** ALPHAA — temp_users in region Alphaa + temp_social_media_accounts. */
  if (region === "Alphaa") {
    return {
      tempCountries: [] as string[],
      alphaaCountries: baseCountriesFromDisplayFilter(
        countryFilter,
        alphaaPlanCountries
      ),
      tempRegionScope: undefined as TempCoverageRegionScope | undefined,
      projectRegion: undefined as string | undefined,
      fetchTemp: false,
      fetchAlphaa: true,
    };
  }

  /** Africa — temp_users + temp_social_media_accounts only. */
  if (region === "Africa") {
    return {
      tempCountries: baseCountriesFromDisplayFilter(
        countryFilter,
        africaPlanCountries
      ),
      alphaaCountries: [] as string[],
      tempRegionScope: "Africa" as const,
      projectRegion: undefined as string | undefined,
      fetchTemp: true,
      fetchAlphaa: false,
    };
  }

  /** Europe — temp_users + temp_social_media_accounts only. */
  if (region === "Europe") {
    return {
      tempCountries: baseCountriesFromDisplayFilter(
        countryFilter,
        europePlanCountries
      ),
      alphaaCountries: [] as string[],
      tempRegionScope: "Europe" as const,
      projectRegion: undefined as string | undefined,
      fetchTemp: true,
      fetchAlphaa: false,
    };
  }

  /** Overview — temp for Africa+Europe rows, legacy for ALPHAA rows (dual Sudan). */
  if (region === "Overview") {
    const tempFromFilter = countryFilter
      ? uniqueBaseCountries(countryFilter.filter(isTempPlanCountry))
      : allTempPlanCountries;
    const alphaaFromFilter = countryFilter
      ? uniqueBaseCountries(countryFilter.filter(isAlphaaCountry))
      : alphaaPlanCountries;

    return {
      tempCountries: tempFromFilter,
      alphaaCountries: alphaaFromFilter,
      tempRegionScope: "AfricaAndEurope" as const,
      projectRegion: undefined,
      fetchTemp: tempFromFilter.length > 0,
      fetchAlphaa: alphaaFromFilter.length > 0,
    };
  }

  /**
   * Custom strategy project tabs (e.g. Asia) — only that project's temp_users.
   * Never merge Main/Alphaa actuals into these rows.
   */
  if (region && !isLegacyAdminRegion(region)) {
    const projectCountries = countryFilter
      ? uniqueBaseCountries(countryFilter)
      : [];
    return {
      tempCountries: projectCountries,
      alphaaCountries: [] as string[],
      tempRegionScope: undefined,
      // Unknown project: use its slug, which matches nobody (never Africa).
      projectRegion: (await regionForProjectSlug(region)) || region,
      fetchTemp: projectCountries.length > 0,
      fetchAlphaa: false,
    };
  }

  /**
   * Country-only lookup (Strategy coverage modal, etc.) — no region tab selected.
   * Pull Africa/Europe temp users and ALPHAA legacy rows for the named countries.
   */
  if (countryFilter && countryFilter.length > 0) {
    const tempFromFilter = uniqueBaseCountries(
      countryFilter.filter(isTempPlanCountry)
    );
    const alphaaFromFilter = uniqueBaseCountries(
      countryFilter.filter(isAlphaaCountry)
    );
    return {
      tempCountries: tempFromFilter,
      alphaaCountries: alphaaFromFilter,
      tempRegionScope: "AfricaAndEurope" as const,
      projectRegion: undefined,
      fetchTemp: tempFromFilter.length > 0,
      fetchAlphaa: alphaaFromFilter.length > 0,
    };
  }

  return {
    tempCountries: [] as string[],
    alphaaCountries: [] as string[],
    tempRegionScope: undefined,
    projectRegion: undefined,
    fetchTemp: false,
    fetchAlphaa: false,
  };
}

export async function fetchAdminCountryCoverage(
  filter?: AdminCountryCoverageFilter
): Promise<AdminCountryCoverage> {
  const regionPlans =
    filter?.region === undefined
      ? null
      : await adminCountryPlansForRegion(filter.region);
  const countryFilter =
    filter?.countries ??
    (regionPlans === null ? null : regionPlans.map((plan) => plan.country));

  const {
    tempCountries,
    alphaaCountries,
    tempRegionScope,
    projectRegion,
    fetchTemp,
    fetchAlphaa,
  } = await splitCoverageCountries(countryFilter, filter?.region);

  // All regions tab: projects created in Strategy (Asia, Africa 2, ...) count
  // only the people saved in that project.
  const customProjects =
    filter?.region === "Overview"
      ? (await fetchEmployeeCreateProjectOptions()).filter(
          (project) =>
            !["africa", "europe", "alphaa"].includes(project.slug) &&
            project.countries.length > 0
        )
      : [];
  const customCoverage = await Promise.all(
    customProjects.map((project) =>
      fetchTempCountryCoverage(project.countries, {
        projectRegion: project.region,
      })
    )
  );

  // Personal / umbrella split per platform: Main's rows from the Main scope counts,
  // every other project's rows (Africa, Europe, Asia, US, …) from the temp counts.
  const wantScopes =
    (filter?.region === "Alphaa" || filter?.region === "Overview") && fetchAlphaa;
  const wantTempScopes = Boolean(filter?.region) && filter?.region !== "Alphaa";
  // All regions: which rows hold Main numbers (they use the Main split).
  const mainRowKeys = new Set<string>();
  const [
    tempCoverage,
    alphaaActualByCountry,
    alphaaHoldersByCountry,
    alphaaSpareCount,
    alphaaScopeActuals,
  ] =
    await Promise.all([
      fetchTemp
        ? fetchTempCountryCoverage(tempCountries, {
            regionScope: tempRegionScope,
            projectRegion,
          })
        : Promise.resolve({
            actualByCountry: new Map<string, CountryActuals>(),
            holdersByCountry: new Map<string, HolderActuals[]>(),
            onHoldCount: 0,
            spareCount: 0,
          }),
      fetchAlphaa
        ? fetchAlphaaCountryActuals(alphaaCountries)
        : Promise.resolve(new Map()),
      fetchAlphaa
        ? fetchAlphaaHolderActuals(alphaaCountries)
        : Promise.resolve(new Map()),
      fetchAlphaa
        ? fetchAlphaaSpareCount(alphaaCountries)
        : Promise.resolve(0),
      wantScopes ? fetchAlphaaScopeActuals(alphaaCountries) : Promise.resolve(null),
    ]);

  const actualByCountry = new Map<string, CountryActuals>();
  const holdersByCountry = new Map<string, HolderActuals[]>();

  if (filter?.region === "Alphaa") {
    for (const [country, actuals] of alphaaActualByCountry) {
      actualByCountry.set(country, actuals);
    }
    for (const [country, holders] of alphaaHoldersByCountry) {
      holdersByCountry.set(country, holders);
    }
  } else if (filter?.region === "Africa" || filter?.region === "Europe") {
    for (const [country, actuals] of tempCoverage.actualByCountry) {
      actualByCountry.set(country, actuals);
    }
    for (const [country, holders] of tempCoverage.holdersByCountry) {
      holdersByCountry.set(country, holders);
    }
  } else if (filter?.region === "Overview") {
    const overviewDisplayNames =
      regionPlans?.map((plan) => plan.country) ??
      countryFilter ??
      [];

    // Africa + Europe people: their own project's row when a country is listed twice.
    const tempLabel = (country: string) =>
      isEuropeCountry(country) ? "Europe" : "Africa";
    for (const [country, actuals] of tempCoverage.actualByCountry) {
      actualByCountry.set(
        resolveOverviewActualKey(overviewDisplayNames, country, tempLabel(country)),
        actuals
      );
    }
    for (const [country, holders] of tempCoverage.holdersByCountry) {
      holdersByCountry.set(
        resolveOverviewActualKey(overviewDisplayNames, country, tempLabel(country)),
        holders
      );
    }
    customProjects.forEach((project, index) => {
      const coverage = customCoverage[index]!;
      const keyFor = (country: string) =>
        resolveOverviewActualKey(overviewDisplayNames, country, project.name);
      for (const [country, actuals] of coverage.actualByCountry) {
        const key = keyFor(country);
        // Never overwrite another project's row with this project's numbers.
        if (actualByCountry.has(key) && !key.endsWith(`(${project.name})`)) continue;
        actualByCountry.set(key, actuals);
      }
      for (const [country, holders] of coverage.holdersByCountry) {
        const key = keyFor(country);
        if (holdersByCountry.has(key) && !key.endsWith(`(${project.name})`)) continue;
        holdersByCountry.set(key, holders);
      }
    });
    for (const [country, actuals] of alphaaActualByCountry) {
      const key = resolveOverviewActualKey(
        overviewDisplayNames,
        country,
        MAIN_PROJECT_LABEL
      );
      const isMainLabeled = key.endsWith(`(${MAIN_PROJECT_LABEL})`);
      const isUnlabeledExclusive =
        key === country && !isTempPlanCountry(country);
      if (
        isMainLabeled ||
        isUnlabeledExclusive ||
        isDualRegionCountry(country)
      ) {
        actualByCountry.set(key, actuals);
        mainRowKeys.add(key);
      }
    }
    for (const [country, holders] of alphaaHoldersByCountry) {
      const key = resolveOverviewActualKey(
        overviewDisplayNames,
        country,
        MAIN_PROJECT_LABEL
      );
      const isMainLabeled = key.endsWith(`(${MAIN_PROJECT_LABEL})`);
      const isUnlabeledExclusive =
        key === country && !isTempPlanCountry(country);
      if (
        isMainLabeled ||
        isUnlabeledExclusive ||
        isDualRegionCountry(country)
      ) {
        holdersByCountry.set(key, holders);
      }
    }
  } else if (filter?.region && !isLegacyAdminRegion(filter.region)) {
    // Custom strategy project tabs — temp actuals for that project region only.
    for (const [country, actuals] of tempCoverage.actualByCountry) {
      actualByCountry.set(country, actuals);
    }
    for (const [country, holders] of tempCoverage.holdersByCountry) {
      holdersByCountry.set(country, holders);
    }
  } else {
    // Country-only lookup (no region) — temp + exclusive Alphaa actuals.
    for (const [country, actuals] of tempCoverage.actualByCountry) {
      actualByCountry.set(country, actuals);
    }
    for (const [country, holders] of tempCoverage.holdersByCountry) {
      holdersByCountry.set(country, holders);
    }
    for (const [country, actuals] of alphaaActualByCountry) {
      if (!isTempPlanCountry(country)) {
        actualByCountry.set(country, actuals);
      }
    }
    for (const [country, holders] of alphaaHoldersByCountry) {
      if (!isTempPlanCountry(country)) {
        holdersByCountry.set(country, holders);
      }
    }
  }

  const allowedCountries = countryFilter === null ? null : new Set(countryFilter);
  const planSource =
    regionPlans ??
    (await adminCountryPlansForRegion(
      filter?.region === undefined ? "Overview" : filter.region
    ));
  const plans =
    allowedCountries === null
      ? planSource
      : planSource.filter((plan) => allowedCountries.has(plan.country));

  function withScopes(
    row: AdminCountryCoverageRow,
    plan: AdminCountryPlan,
    actuals: CountryActuals,
    people: HolderActuals[]
  ): AdminCountryCoverageRow {
    const isMainRow = filter?.region === "Alphaa" || mainRowKeys.has(row.country);
    if (alphaaScopeActuals && isMainRow) return withMainScopes(row, plan, alphaaScopeActuals);
    return wantTempScopes ? withTempScopes(row, plan, actuals, people) : row;
  }

  const coverageRows: AdminCountryCoverageRow[] = plans.map((plan) => {
    const actuals = actualByCountry.get(plan.country) ?? EMPTY_ACTUALS;
    const people = holdersByCountry.get(plan.country) ?? [];
    actualByCountry.delete(plan.country);
    holdersByCountry.delete(plan.country);
    const row = toRow(plan, actuals, people, true);
    return withScopes(row, plan, actuals, people);
  });

  const extraCountries = [...new Set([...actualByCountry.keys(), ...holdersByCountry.keys()])]
    .filter((country) => allowedCountries === null || allowedCountries.has(country))
    .sort((a, b) => a.localeCompare(b));
  for (const country of extraCountries) {
    const actuals = actualByCountry.get(country) ?? EMPTY_ACTUALS;
    const people = holdersByCountry.get(country) ?? [];
    const row = toRow(emptyPlan(country), actuals, people, false);
    coverageRows.push(withScopes(row, emptyPlan(country), actuals, people));
  }

  if (allowedCountries) {
    const shown = new Set(coverageRows.map((row) => row.country));
    for (const country of countryFilter ?? []) {
      if (shown.has(country)) continue;
      const row = toRow(emptyPlan(country), EMPTY_ACTUALS, [], false);
      coverageRows.push(
        wantTempScopes ? withTempScopes(row, emptyPlan(country), EMPTY_ACTUALS, []) : row
      );
    }
  }

  const totals = coverageRows.reduce(
    (sum, row) => ({
      resources: addResourceTotal(sum.resources, row.resources),
      x: addCreditedCount(sum.x, row.x),
      facebookPersonal: addCreditedCount(sum.facebookPersonal, row.facebookPersonal),
      facebookUmbrella: addCreditedCount(sum.facebookUmbrella, row.facebookUmbrella),
      instagram: addCreditedCount(sum.instagram, row.instagram),
      tiktok: addCreditedCount(sum.tiktok, row.tiktok),
      extraPlatforms: addCreditedExtraPlatforms(sum.extraPlatforms, row.extraPlatforms),
      totalAccounts: addResourceTotal(sum.totalAccounts, row.totalAccounts),
      scopes:
        alphaaScopeActuals || wantTempScopes
          ? addCreditedMainScopes(sum.scopes ?? {}, row.scopes)
          : undefined,
    }),
    {
      resources: count(0, 0),
      x: count(0, 0),
      facebookPersonal: count(0, 0),
      facebookUmbrella: count(0, 0),
      instagram: count(0, 0),
      tiktok: count(0, 0),
      extraPlatforms: undefined as AlphaaExtraPlatformCoverage | undefined,
      totalAccounts: count(0, 0),
      scopes: undefined as MainScopeCoverage | undefined,
    }
  );

  const sheetAccountCount = await fetchSheetAccountCount({
    region: filter?.region,
    tempRegionScope,
    projectRegion,
    countries: filter?.countries ?? null,
  });

  return {
    rows: coverageRows,
    totals,
    sheetAccountCount,
    onHoldCount:
      tempCoverage.onHoldCount +
      customCoverage.reduce((sum, coverage) => sum + coverage.onHoldCount, 0),
    spareCount:
      tempCoverage.spareCount +
      alphaaSpareCount +
      customCoverage.reduce((sum, coverage) => sum + coverage.spareCount, 0),
  };
}
