"use client";

import { Search } from "lucide-react";
import { useInstantSearchParams } from "@/hooks/useInstantSearchParams";
import type { AccountHealthIssueCount } from "@/types/account-health";

const selectClass =
  "h-10 cursor-pointer rounded-lg outline-none border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 text-[14px] font-medium text-[var(--color-ink)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]";

export function DataHealthFilters({
  issue: serverIssue,
  country: serverCountry,
  q,
  dismissed: serverDismissed,
  issues,
  countries,
}: {
  issue: string;
  country: string;
  q: string;
  dismissed: boolean;
  issues: AccountHealthIssueCount[];
  countries: string[];
}) {
  const { params, update, isPending } = useInstantSearchParams();
  const issue = params.get("issue") ?? (isPending ? "" : serverIssue);
  const country = params.get("country") ?? (isPending ? "" : serverCountry);
  const dismissed = params.has("dismissed") ? params.get("dismissed") === "1" : serverDismissed;

  return (
    <form
      className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        update({ q: String(form.get("q") ?? "").trim() || null });
      }}
    >
      <label className="relative min-w-[220px] flex-1">
        <span className="sr-only">Search holder, account, link or Country Manager</span>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
          aria-hidden="true"
        />
        <input
          name="q"
          defaultValue={q}
          placeholder="Search holder, account, link or Country Manager"
          className="h-10 w-full rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] pl-9 pr-3 text-[14px] text-[var(--color-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
        />
      </label>
      <select
        value={issue}
        aria-label="Problem"
        onChange={(event) => update({ issue: event.target.value || null })}
        className={selectClass}
      >
        <option value="">All problems</option>
        {issues.map((item) => (
          <option key={item.key} value={item.key}>
            {item.label} ({item.count})
          </option>
        ))}
      </select>
      <select
        value={country}
        aria-label="Country"
        onChange={(event) => update({ country: event.target.value || null })}
        className={selectClass}
      >
        <option value="">All countries</option>
        {countries.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-[var(--color-ink)]">
        <input
          type="checkbox"
          checked={dismissed}
          onChange={(event) => update({ dismissed: event.target.checked ? "1" : null })}
          className="h-4 w-4 cursor-pointer accent-[var(--color-emerald)]"
        />
        Show &quot;not a problem&quot;
      </label>
    </form>
  );
}
