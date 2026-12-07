"use client";

import { useEffect, useRef, useState } from "react";
import { loadAdminLogsPage } from "@/actions/admin-logs";
import { formatCairoDateTime } from "@/lib/cairo-date";
import { ORBIT_LOG_ACTION_LABELS, ORBIT_LOG_RESOURCE_LABELS } from "@/lib/orbit-log-labels";
import type { AdminLogsTableProps, OrbitLogEntry } from "@/types/logs";

/** Same columns for the header and every row. */
const ROW_GRID =
  "px-4 sm:grid-cols-[150px_minmax(150px,1fr)_minmax(0,2.6fr)_110px] sm:gap-4";

/** Create / approve read green, delete / reject read red. */
function actionTone(action: OrbitLogEntry["action"]) {
  if (action === "delete" || action === "reject") return "text-[var(--color-coral)]";
  if (action === "create" || action === "approve" || action === "import") {
    return "text-[var(--color-emerald)]";
  }
  return "text-[var(--color-ink)]";
}

export function AdminLogsTable({
  rows: firstRows,
  nextCursor: firstCursor,
  filters,
}: AdminLogsTableProps) {
  const [openId, setOpenId] = useState<number | null>(null);
  // Newest 50 come with the page; older ones load as the bottom scrolls into view.
  const [rows, setRows] = useState(firstRows);
  const [cursor, setCursor] = useState(firstCursor);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !cursor || loading || loadError) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setLoading(true);
        loadAdminLogsPage(filters, cursor)
          .then((page) => {
            setRows((prev) => [...prev, ...page.rows]);
            setCursor(page.nextCursor);
          })
          .catch(() => setLoadError(true))
          .finally(() => setLoading(false));
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [cursor, filters, loading, loadError]);

  const more = cursor ? (
    <div
      ref={sentinelRef}
      className="px-4 py-4 text-center text-[13px] text-[var(--color-muted)]"
      aria-live="polite"
    >
      {loadError ? (
        <button
          type="button"
          onClick={() => setLoadError(false)}
          className="cursor-pointer font-semibold text-[var(--color-emerald)] underline outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
        >
          Could not load more. Try again
        </button>
      ) : (
        "Loading older activity…"
      )}
    </div>
  ) : null;

  if (rows.length === 0 && !cursor) {
    return (
      <p className="py-12 text-center text-[14px] text-[var(--color-muted)]">
        No Orbit actions recorded yet.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--color-hairline)] bg-[var(--color-surface)]">
      <table className="min-w-full text-left text-[13px]">
        <thead className="border-b border-[var(--color-hairline)] bg-[var(--color-cream-tint)] text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--color-muted)]">
          <tr>
            <th colSpan={4} className="p-0 font-semibold">
              <div className={`${ROW_GRID} hidden py-3 sm:grid`}>
                <span>When</span>
                <span>Who</span>
                <span>What happened</span>
                <span>Area</span>
              </div>
              <span className="block px-4 py-3 sm:hidden">Activity</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const expanded = openId === row.id;
            return (
              <tr key={row.id} className="border-b border-[var(--color-hairline)] last:border-b-0">
                <td colSpan={4} className="p-0">
                  <button
                    type="button"
                    aria-label={expanded ? "Hide action details" : "Show action details"}
                    aria-expanded={expanded}
                    onClick={() => setOpenId(expanded ? null : row.id)}
                    className={[
                      `${ROW_GRID} grid w-full grid-cols-1 gap-1 py-3 text-left sm:items-center`,
                      "cursor-pointer outline-none hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]",
                    ].join(" ")}
                  >
                    <span className="text-[var(--color-muted)]">
                      {formatCairoDateTime(row.createdAt)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-[var(--color-ink)]">
                        {row.actorName || "Unknown"}
                      </span>
                      <span className="block truncate text-[12px] text-[var(--color-muted)]">
                        {row.actorRole || row.actorEmail}
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-baseline gap-2">
                        <span className={`shrink-0 text-[12px] font-bold uppercase tracking-[0.03em] ${actionTone(row.action)}`}>
                          {ORBIT_LOG_ACTION_LABELS[row.action]}
                        </span>
                        <span className="min-w-0 text-[var(--color-ink)] sm:truncate">{row.summary}</span>
                        {row.failed ? (
                          <span className="shrink-0 rounded-md bg-[var(--color-coral)] px-1.5 py-0.5 text-[11px] font-bold text-white">
                            Failed
                          </span>
                        ) : null}
                      </span>
                      {row.subject ? (
                        <span className="block truncate text-[12px] text-[var(--color-muted)]">
                          <span className="font-semibold text-[var(--color-ink)]">{row.subject.title}</span>
                          {row.subject.meta ? ` · ${row.subject.meta}` : ""}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-[var(--color-muted)]">
                      {ORBIT_LOG_RESOURCE_LABELS[row.resource]}
                    </span>
                  </button>
                  {expanded ? <LogDetails row={row} /> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {more}
    </div>
  );
}

const dt = "font-semibold text-[var(--color-muted)]";

function LogDetails({ row }: { row: OrbitLogEntry }) {
  return (
    <dl className="mx-4 mb-3 grid grid-cols-1 gap-x-6 gap-y-1.5 rounded-lg bg-[var(--color-cream-tint)] p-3 text-[13px] sm:grid-cols-[170px_minmax(0,1fr)]">
      <dt className={dt}>What happened</dt>
      <dd className="text-[var(--color-ink)]">{row.summary}</dd>
      {row.subject ? (
        <>
          <dt className={dt}>About</dt>
          <dd className="text-[var(--color-ink)]">
            <span className="font-semibold">{row.subject.title}</span>
            {row.subject.meta ? (
              <span className="text-[var(--color-muted)]"> · {row.subject.meta}</span>
            ) : null}
          </dd>
        </>
      ) : null}
      {row.changes.length > 0 ? (
        <>
          <dt className={dt}>What changed</dt>
          <dd>
            <ul className="flex flex-col gap-1">
              {row.changes.map((change) => (
                <li key={change.field} className="break-words text-[var(--color-ink)]">
                  <span className="font-semibold">{change.field}:</span>{" "}
                  <span className="text-[var(--color-muted)] line-through decoration-[var(--color-hairline)]">
                    {change.from}
                  </span>{" "}
                  → <span>{change.to}</span>
                </li>
              ))}
            </ul>
          </dd>
        </>
      ) : null}
      {row.facts.map((fact, index) => (
        <div key={`${fact.label}-${index}`} className="contents">
          <dt className={dt}>{fact.label}</dt>
          <dd
            className={
              fact.tone === "bad"
                ? "font-bold text-[var(--color-coral)]"
                : fact.tone === "good"
                  ? "font-bold text-[var(--color-emerald)]"
                  : "break-words text-[var(--color-ink)]"
            }
          >
            {fact.value}
          </dd>
        </div>
      ))}
      <dt className={dt}>Done by</dt>
      <dd className="break-words text-[var(--color-ink)]">
        {row.actorName || "Unknown"}
        {row.actorRole ? ` (${row.actorRole})` : ""}
        {row.actorEmail ? <span className="text-[var(--color-muted)]"> · {row.actorEmail}</span> : null}
      </dd>
    </dl>
  );
}
