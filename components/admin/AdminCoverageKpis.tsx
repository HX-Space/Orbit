import { AdminKpiTile } from "@/components/admin/AdminKpiTile";
import { LeaderKpi } from "@/components/admin/LeaderKpi";
import { OnHoldKpi } from "@/components/admin/OnHoldKpi";
import type { AdminCoverageKpisProps } from "@/types/admin";

function remaining(actual: number, target: number) {
  return Math.max(0, target - actual);
}

export function AdminCoverageKpis({
  coverage,
  region,
  leaders,
  opProfilesLinkable = true,
}: AdminCoverageKpisProps) {
  const { totals, rows, onHoldCount } = coverage;
  const countriesOnPlan = rows.filter((row) => row.onPlan).length;
  const countriesFilled = rows.filter(
    (row) =>
      row.onPlan &&
      row.resources.actual >= row.resources.target &&
      row.totalAccounts.actual >= row.totalAccounts.target
  ).length;

  return (
    <div
      className={`grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 ${leaders ? "lg:grid-cols-4 2xl:grid-cols-7" : "xl:grid-cols-5"}`}
    >
      <AdminKpiTile
        icon="users"
        title="Employees"
        value={`${totals.resources.actual} / ${totals.resources.target}`}
      />
      {leaders ? (
        <>
          <LeaderKpi kind="manager" people={leaders.countryManagers} />
          <LeaderKpi
            kind="op"
            people={leaders.operationManagers}
            linkProfiles={opProfilesLinkable}
          />
        </>
      ) : null}
      <AdminKpiTile
        icon="layers"
        title="Accounts"
        // Same count as the Google Sheets sync (each country cut to its Strategy total).
        value={`${coverage.sheetAccountCount ?? totals.totalAccounts.actual} / ${totals.totalAccounts.target}`}
        subtitle={coverage.sheetAccountCount === undefined ? "Added vs planned slots" : undefined}
      />
      <AdminKpiTile
        icon="clipboard"
        title="Still to add"
        value={String(remaining(totals.totalAccounts.actual, totals.totalAccounts.target))}
      />
      {/* Spare lives in the navbar. On Hold opens who is on hold (admin Overview). */}
      {region ? (
        <OnHoldKpi count={onHoldCount} region={region} />
      ) : (
        <AdminKpiTile
          icon="pause"
          title="On Hold"
          value={String(onHoldCount)}
        />
      )}
      <AdminKpiTile
        icon="globe"
        title="Countries ready"
        value={`${countriesFilled} / ${countriesOnPlan}`}
      />
    </div>
  );
}
