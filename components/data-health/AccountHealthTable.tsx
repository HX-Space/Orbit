"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { CountryFlag } from "@/lib/country-icons";
import { extractPlatformLabel } from "@/lib/admin-extract-platform";
import { adminEmployeeHref, normalizeProjectRegion } from "@/lib/admin-view";
import { regionDisplayLabel } from "@/lib/project-labels";
import { AccountUrlCell } from "@/components/admin/AccountUrlCell";
import { AccountHealthIssueItem } from "@/components/data-health/AccountHealthIssueItem";
import { AccountHealthMarkButton } from "@/components/data-health/AccountHealthMarkButton";
import type { AccountHealthRow } from "@/types/account-health";

/**
 * Accounts with problems, one row each, every problem listed. Used on
 * Checks → Data health (admin / HOO / OP) and the CM's "Needs fixing" tab.
 */
export function AccountHealthTable({
  rows,
  matching,
  showManager,
  showDismissed,
  canMark,
  linkHolders,
  emptyText,
  renderEdit,
}: {
  rows: AccountHealthRow[];
  matching?: number;
  showManager: boolean;
  showDismissed: boolean;
  canMark: boolean;
  /** Admin pages: the holder name opens their employee page. */
  linkHolders: boolean;
  emptyText: string;
  /** CM: Edit button for the account, shown next to "Not a problem". */
  renderEdit?: (row: AccountHealthRow) => ReactNode;
}) {
  const visible = rows.filter((row) =>
    row.issues.some((issue) => showDismissed || !issue.dismissed)
  );
  if (visible.length === 0) {
    return (
      <p className="rounded-[16px] bg-[var(--color-cream-tint)] px-4 py-10 text-center text-[14px] text-[var(--color-muted)]">
        {emptyText}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {matching && matching > visible.length ? (
        <p className="text-[13px] tabular-nums text-[var(--color-muted)]">
          {visible.length} / {matching}
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--color-hairline)] bg-[var(--color-surface)]">
        <table className="w-full min-w-[980px] text-left text-[13px]">
          <thead className="border-b border-[var(--color-hairline)] bg-[var(--color-cream-tint)] text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--color-muted)]">
            <tr>
              <th className="px-4 py-3">Country</th>
              <th className="px-4 py-3">Holder</th>
              {showManager ? <th className="px-4 py-3">Country Manager</th> : null}
              <th className="px-4 py-3">Platform</th>
              <th className="px-4 py-3">Account</th>
              <th className="px-4 py-3">Problems</th>
              {renderEdit || canMark ? <th className="px-4 py-3"><span className="sr-only">Actions</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const name = row.username || row.accountName || "Account";
              const project = normalizeProjectRegion(row.region);
              const issues = row.issues.filter((issue) => showDismissed || !issue.dismissed);
              return (
                <tr
                  key={row.accountId}
                  className="border-b border-[var(--color-hairline)] align-top last:border-b-0"
                >
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-2 font-semibold text-[var(--color-ink)]">
                      {row.country ? <CountryFlag country={row.country} className="h-4 w-6" /> : null}
                      {row.country ?? "—"}
                    </span>
                    {project ? (
                      <span className="block text-[11px] text-[var(--color-muted)]">
                        {regionDisplayLabel(project)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    {linkHolders ? (
                      <Link
                        href={adminEmployeeHref(row.holderId, project === "Alphaa" ? "alphaa" : "temp")}
                        className="font-semibold text-[var(--color-ink)] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
                      >
                        {row.holderName}
                      </Link>
                    ) : (
                      <span className="font-semibold text-[var(--color-ink)]">{row.holderName}</span>
                    )}
                  </td>
                  {showManager ? (
                    <td className="px-4 py-3 text-[var(--color-ink)]">{row.managerName ?? "—"}</td>
                  ) : null}
                  <td className="px-4 py-3 text-[var(--color-ink)]">{extractPlatformLabel(row.platform)}</td>
                  <td className="max-w-[260px] px-4 py-3">
                    <span className="block font-semibold text-[var(--color-ink)]">{name}</span>
                    <AccountUrlCell url={row.accountUrl} label={name} />
                  </td>
                  <td className="px-4 py-3">
                    <ul className="flex flex-col gap-2">
                      {issues.map((issue) => (
                        <AccountHealthIssueItem
                          key={issue.key}
                          accountId={row.accountId}
                          accountName={name}
                          issue={issue}
                          canMark={canMark}
                        />
                      ))}
                    </ul>
                  </td>
                  {renderEdit || canMark ? (
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-start justify-end gap-1.5">
                        {renderEdit ? renderEdit(row) : null}
                        {canMark ? (
                          <AccountHealthMarkButton accountId={row.accountId} accountName={name} issues={row.issues} />
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
