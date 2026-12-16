"use client";

import { CountryFlag } from "@/lib/country-icons";
import { ManagerBulkImportButton } from "@/components/manager/ManagerBulkImportButton";
import { ManagerSyncSheetsButton } from "@/components/manager/ManagerSyncSheetsButton";
import { useManagerPermissions } from "@/components/manager/ManagerPermissionsContext";
import type { ManagerTeamHeaderProps } from "@/types/manager";

export function ManagerTeamHeader({
  holderCount,
  overall,
  countries,
  importHolders,
  allowedCountries,
  weekly,
}: ManagerTeamHeaderProps) {
  const showCountries = countries.length > 1;
  const { team, syncSheets } = useManagerPermissions();

  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[32px] font-extrabold tracking-tight text-[var(--color-ink)]">
          Your team
        </h1>
        <div className="inline-flex flex-wrap items-center justify-end gap-2">
          {team.canUpdate ? (
            <ManagerBulkImportButton
              holders={importHolders}
              allowedCountries={allowedCountries}
            />
          ) : null}
          {syncSheets ? <ManagerSyncSheetsButton /> : null}
          <span
            className={`inline-flex rounded-lg px-3 py-1.5 text-[13px] font-bold tabular-nums ${
              weekly.total > 0 && weekly.checked >= weekly.total
                ? "bg-[var(--color-emerald-tint)] text-[var(--color-emerald)]"
                : "bg-[var(--color-amber)]/15 text-[var(--color-amber)]"
            }`}
            aria-label={`Today's check: ${weekly.checked} of ${weekly.total} accounts done`}
          >
            Today&apos;s check {weekly.checked} / {weekly.total}
          </span>
          <div className="inline-flex items-center gap-2">
            <span className="text-[14px] font-semibold text-[var(--color-ink)]">
              Total accounts
            </span>
            <span
              className="inline-flex rounded-lg bg-[var(--color-emerald)] px-3 py-1.5 text-[14px] font-bold tabular-nums text-white"
              aria-label={`${overall.added} of ${overall.assigned} assigned accounts across all countries`}
            >
              {overall.added} / {overall.assigned}
            </span>
          </div>
        </div>
      </div>
      {showCountries ? (
        <div
          className="flex flex-wrap gap-2"
          aria-label="Account totals by country"
        >
          {countries.map((item) => (
            <span
              key={item.country}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[13px] font-semibold text-[var(--color-ink)]"
            >
              <CountryFlag
                country={item.country}
                title={item.country}
                className="h-4 w-6"
              />
              {item.country}
              <span className="tabular-nums text-[var(--color-muted)]">
                {item.added} / {item.assigned}
              </span>
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-end">
        <p className="text-[13px] font-semibold text-[var(--color-muted)]">
          {holderCount} holders
        </p>
      </div>
    </header>
  );
}
