import { formatCairoDateTime } from "@/lib/cairo-date";
import type { StrategySheetRowsProps } from "@/types/strategy";

/** Rows the last Google Sheets sync wrote to this project's tab, so nobody has to open the sheet. */
export function StrategySheetRows({ lastSync, countries, sharedTab }: StrategySheetRowsProps) {
  if (!lastSync) {
    return (
      <p className="rounded-[12px] bg-[var(--color-cream-tint)] px-3 py-2 text-[12px] text-[var(--color-muted)]">
        Row counts appear here after the next Google Sheets sync.
      </p>
    );
  }

  const known = lastSync.rows !== null;
  // This project's countries first, then any other country the tab holds rows for.
  const own = new Set(countries);
  const shown = [
    ...countries.map((name) => [name, lastSync.countries[name] ?? 0] as const),
    ...Object.entries(lastSync.countries)
      .filter(([name, rows]) => !own.has(name) && rows > 0)
      .sort((a, b) => b[1] - a[1]),
  ];

  return (
    <section
      aria-label="Rows in Google Sheets"
      className="flex flex-col gap-2 rounded-[12px] bg-[var(--color-cream-tint)] px-3 py-2.5"
    >
      <p className="text-[12px] text-[var(--color-muted)]">
        In Google Sheets · tab{" "}
        <span className="font-semibold text-[var(--color-ink)]">{lastSync.tab}</span>
        {known ? (
          <>
            {" · "}
            <span className="font-semibold tabular-nums text-[var(--color-ink)]">
              {lastSync.rows!.toLocaleString()}
            </span>{" "}
            {lastSync.rows === 1 ? "row" : "rows"}
            {sharedTab ? " (whole tab, shared with other projects)" : ""}
          </>
        ) : (
          " · not written by the last sync"
        )}
        {" · last sync "}
        {formatCairoDateTime(lastSync.at)}
      </p>
      {known && shown.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {shown.map(([name, rows]) => (
            <li
              key={name}
              className="rounded-full border border-[var(--color-hairline)] bg-[var(--color-surface)] px-2.5 py-1 text-[12px] text-[var(--color-ink)]"
            >
              {name}{" "}
              <span className="font-semibold tabular-nums">{rows.toLocaleString()}</span>
              {lastSync.extras[name] ? (
                <span
                  className="ms-1 tabular-nums text-[var(--color-muted)]"
                  title="Accounts over the Strategy total, kept in Orbit and not sent"
                >
                  · +{lastSync.extras[name].toLocaleString()} extra
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
