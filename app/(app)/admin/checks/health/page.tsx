import type { Metadata } from "next";
import Link from "next/link";
import { X } from "lucide-react";
import { requireAdminPageAccess } from "@/lib/admin-access";
import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { adminViewDataHealth } from "@/lib/admin-view";
import { formatCairoDateTime } from "@/lib/cairo-date";
import {
  fetchAccountHealthPage,
  parseAccountHealthFilters,
} from "@/lib/account-health-data";
import { AccountHealthTable } from "@/components/data-health/AccountHealthTable";
import { ChecksSubNav } from "../components/ChecksSubNav";
import { DataHealthFilters } from "./components/DataHealthFilters";
import { DataHealthRunButton } from "./components/DataHealthRunButton";

export const metadata: Metadata = {
  title: "Data health",
};

type SearchParams = Record<string, string | string[] | undefined>;

function firstParams(params: SearchParams) {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
  );
}

export default async function AdminDataHealthPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams>;
}) {
  const viewer = await requireAdminPageAccess("checks");
  const filters = parseAccountHealthFilters(firstParams((await searchParams) ?? {}));
  const data = await fetchAccountHealthPage(filters, viewer.role === "op" ? viewer.scope : null);

  const cards = [
    { label: "Accounts checked", value: data.totalAccounts, tone: "text-[var(--color-ink)]" },
    { label: "Accounts to fix", value: data.accountsWithProblems, tone: "text-[var(--color-coral)]" },
    { label: "Open problems", value: data.openProblems, tone: "text-[var(--color-amber)]" },
    { label: "Marked not a problem", value: data.dismissedProblems, tone: "text-[var(--color-muted)]" },
  ];

  return (
    <AdminWorkspace view={adminViewDataHealth()}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ChecksSubNav active="health" />
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[12px] text-[var(--color-muted)]">
              {data.lastRun
                ? `Last check ${formatCairoDateTime(data.lastRun.at)} · ${data.lastRun.cleaned} links cleaned`
                : "Runs every Monday at midnight (Cairo)"}
            </p>
            {viewer.role === "admin" ? <DataHealthRunButton /> : null}
          </div>
        </div>

        <p className="max-w-[760px] text-[13px] text-[var(--color-muted)]">
          Every account in every project and Main, checked for duplicates, wrong links and
          missing details. Extra parts in links (share codes, trailing /) are cleaned every
          Monday. Everything else is for the Country Manager to fix, or to mark as not a
          problem with a reason.
        </p>

        {data.manager ? (
          <Link
            href="/admin/checks/health"
            aria-label={`Show all Country Managers instead of ${data.manager.name}`}
            className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--color-emerald-tint)] px-3 py-1 text-[13px] font-semibold text-[var(--color-emerald)] outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
          >
            {data.manager.name}
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}

        <section aria-label="Data health totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map((card) => (
            <div
              key={card.label}
              className="flex flex-col gap-1 rounded-[16px] bg-[var(--color-surface)] px-4 py-4"
              style={{ boxShadow: "0 4px 24px rgba(20,20,20,.06)" }}
              aria-label={`${card.label}: ${card.value}`}
            >
              <p className="text-[12px] font-semibold text-[var(--color-muted)]">{card.label}</p>
              <p className={`text-[26px] font-extrabold tabular-nums leading-none ${card.tone}`}>
                {card.value.toLocaleString("en-US")}
              </p>
            </div>
          ))}
        </section>

        {data.byIssue.length ? (
          <section aria-label="Problems by kind" className="flex flex-wrap gap-2">
            {data.byIssue.map((item) => (
              <Link
                key={item.key}
                href={`?issue=${item.key}`}
                className={`rounded-full border px-3 py-1 text-[12px] font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] ${
                  filters.issue === item.key
                    ? "border-[var(--color-coral)] bg-[var(--color-coral-tint)] text-[var(--color-coral)]"
                    : "border-[var(--color-hairline)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-coral)]"
                }`}
              >
                {item.label} · {item.count.toLocaleString("en-US")}
              </Link>
            ))}
          </section>
        ) : null}

        {!data.manager && data.byManager.length > 0 ? (
          <section aria-label="To fix by Country Manager" className="flex flex-col gap-2">
            <h2 className="text-[13px] font-semibold text-[var(--color-ink)]">To fix by Country Manager</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {data.byManager.map((manager) => (
                <Link
                  key={manager.managerId ?? "none"}
                  href={manager.managerId ? `/admin/checks/health?manager=${manager.managerId}` : "#"}
                  aria-label={`Show ${manager.managerName}'s accounts to fix`}
                  className="flex items-center justify-between gap-2 rounded-[14px] border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 py-2.5 text-[13px] outline-none hover:border-[var(--color-emerald)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
                >
                  <span className="truncate font-semibold text-[var(--color-ink)]">{manager.managerName}</span>
                  <span className="shrink-0 tabular-nums text-[var(--color-coral)]">
                    {manager.accounts} account{manager.accounts === 1 ? "" : "s"}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <DataHealthFilters
          issue={filters.issue}
          country={filters.country}
          q={filters.q}
          dismissed={filters.dismissed}
          issues={data.byIssue}
          countries={data.countries}
        />
        <AccountHealthTable
          rows={data.rows}
          matching={data.matching}
          showManager
          showDismissed={filters.dismissed}
          canMark
          linkHolders
          emptyText="No problems found."
        />
      </div>
    </AdminWorkspace>
  );
}
