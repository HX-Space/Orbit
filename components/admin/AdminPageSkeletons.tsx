/* Loading placeholders for the admin pages (Extract, Strategy, Daily checks, Activity, employee pages). */

import { EmployeeFormSkeleton } from "@/components/admin/EmployeesSkeleton";

const bar = "animate-pulse rounded-md bg-[var(--color-hairline)]";
const pill = "animate-pulse rounded-full bg-[var(--color-hairline)]";
const card = "rounded-[16px] border border-[var(--color-hairline)] bg-[var(--color-surface)]";

function Loading({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="flex flex-col gap-4 sm:gap-5">
      <div className="contents" aria-hidden="true">
        {children}
      </div>
      <span className="sr-only">{label}…</span>
    </div>
  );
}

/** Table rows: `cols` column widths in px; the first column can hold two lines. */
function SkeletonRows({ cols, rows = 8, twoLine = false }: { cols: number[]; rows?: number; twoLine?: boolean }) {
  return (
    <>
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="flex items-center gap-6 border-b border-[var(--color-hairline)] px-4 py-3.5 last:border-b-0"
          style={{ opacity: Math.max(0.35, 1 - row * 0.08) }}
        >
          {cols.map((width, col) =>
            col === 0 && twoLine ? (
              <div key={col} className="flex flex-col gap-1.5" style={{ width }}>
                <div className={`h-3.5 w-3/4 ${bar}`} />
                <div className={`h-3 w-full ${bar}`} />
              </div>
            ) : (
              <div key={col} className={`h-3.5 shrink-0 ${bar}`} style={{ width }} />
            )
          )}
        </div>
      ))}
    </>
  );
}

function TableHead({ cols }: { cols: number[] }) {
  return (
    <div className="flex items-center gap-6 border-b border-[var(--color-hairline)] px-4 py-3">
      {cols.map((width, col) => (
        <div key={col} className={`h-3 shrink-0 ${bar}`} style={{ width: Math.min(width, 80) }} />
      ))}
    </div>
  );
}

function KpiTiles({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={`${card} flex flex-col gap-3 p-4`}>
          <div className={`h-3 w-24 ${bar}`} />
          <div className={`h-7 w-12 ${bar}`} />
        </div>
      ))}
    </div>
  );
}

/** Data extract: filter groups (selects, chip rows, country grid) and the export button. */
export function ExtractSkeleton() {
  return (
    <Loading label="Loading data extract">
      <div className={`${card} flex flex-col gap-6 p-5`}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex flex-col gap-2">
              <div className={`h-3 w-20 ${bar}`} />
              <div className="h-10 animate-pulse rounded-lg bg-[var(--color-cream-tint)]" />
            </div>
          ))}
        </div>
        {[4, 12, 2].map((chips, group) => (
          <div key={group} className="flex flex-col gap-2.5">
            <div className={`h-3 w-32 ${bar}`} />
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: chips }, (_, index) => (
                <div key={index} className={`h-8 ${pill}`} style={{ width: 64 + ((index * 23) % 50) }} />
              ))}
            </div>
          </div>
        ))}
        <div className="flex flex-col gap-2.5">
          <div className={`h-3 w-40 ${bar}`} />
          <div className="grid grid-cols-2 gap-2.5 rounded-lg bg-[var(--color-cream-tint)] p-3 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 18 }, (_, index) => (
              <div key={index} className="flex items-center gap-2">
                <div className={`h-4 w-4 ${bar}`} />
                <div className={`h-4 w-6 ${bar}`} />
                <div className={`h-3.5 w-16 ${bar}`} />
              </div>
            ))}
          </div>
        </div>
        <div className={`h-10 w-40 ${bar}`} />
      </div>
    </Loading>
  );
}

/** Strategy: project tabs + buttons, the project card, requirement summary and platform cards. */
export function StrategySkeleton() {
  return (
    <Loading label="Loading strategy">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex gap-1 rounded-full bg-[var(--color-cream-tint)] p-1">
          {[56, 56, 64].map((width, index) => (
            <div key={index} className={`h-8 ${pill}`} style={{ width }} />
          ))}
        </div>
        <div className={`h-3.5 w-20 ${bar}`} />
        <div className="ml-auto flex gap-2">
          {[150, 130, 120].map((width, index) => (
            <div key={index} className={`h-9 ${bar}`} style={{ width }} />
          ))}
        </div>
      </div>
      <div className={`${card} flex flex-col gap-4 p-5`}>
        <div className="flex items-center gap-3">
          <div className={`h-5 w-24 ${bar}`} />
          <div className={`ml-auto h-3.5 w-64 ${bar}`} />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className={`h-8 ${bar}`} style={{ width: 70 + ((index * 17) % 30) }} />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
          <div className="flex flex-col gap-3 rounded-xl bg-[var(--color-cream-tint)] p-4">
            <div className={`h-3.5 w-32 ${bar}`} />
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="flex items-center gap-3">
                <div className="h-8 w-8 animate-pulse rounded-full bg-[var(--color-hairline)]" />
                <div className={`h-3.5 w-20 ${bar}`} />
                <div className={`ml-auto h-4 w-10 ${bar}`} />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex flex-col gap-2.5 rounded-xl bg-[var(--color-cream-tint)] p-4">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 animate-pulse rounded-full bg-[var(--color-hairline)]" />
                  <div className={`h-3.5 w-16 ${bar}`} />
                  <div className={`ml-auto h-4 w-8 ${bar}`} />
                </div>
                {[0, 1, 2].map((line) => (
                  <div key={line} className={`h-3 w-full ${bar}`} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Loading>
  );
}

const CHECK_COLS = [90, 110, 120, 110, 180, 60];

/** Daily checks: day chip, KPI tiles, progress by Country Manager, filters and the accounts table. */
export function ChecksSkeleton() {
  return (
    <Loading label="Loading daily checks">
      <div className={`h-8 w-16 ${pill}`} />
      <KpiTiles count={5} />
      <div className="flex flex-col gap-2.5">
        <div className={`h-3.5 w-44 ${bar}`} />
        <div className={`${card} h-14 w-full max-w-sm animate-pulse`} />
      </div>
      <div className="flex flex-wrap gap-3">
        <div className={`h-9 min-w-[240px] flex-1 ${pill}`} />
        <div className={`h-9 w-36 ${bar}`} />
        <div className={`h-9 w-32 ${bar}`} />
      </div>
      <div className={`${card} overflow-hidden`}>
        <TableHead cols={CHECK_COLS} />
        <SkeletonRows cols={CHECK_COLS} twoLine />
      </div>
    </Loading>
  );
}

const LOG_COLS = [140, 200, 80, 100];

/** Activity log: intro line, search + filters and the log table. */
export function LogsSkeleton() {
  return (
    <Loading label="Loading activity log">
      <div className={`h-3.5 w-96 max-w-full ${bar}`} />
      <div className="flex flex-wrap gap-3">
        <div className={`h-9 min-w-[240px] flex-1 ${pill}`} />
        <div className={`h-9 w-32 ${bar}`} />
        <div className={`h-9 w-32 ${bar}`} />
      </div>
      <div className={`${card} overflow-hidden`}>
        <TableHead cols={LOG_COLS} />
        <SkeletonRows cols={LOG_COLS} rows={10} />
      </div>
    </Loading>
  );
}

/** One employee's page: the profile form. */
export function EmployeeDetailSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <EmployeeFormSkeleton />
    </div>
  );
}

/** New employee: the form card. */
export function NewEmployeeSkeleton() {
  return (
    <div className={`${card} flex flex-col gap-6 p-6`}>
      <div className={`h-6 w-40 ${bar}`} aria-hidden="true" />
      <EmployeeFormSkeleton />
    </div>
  );
}
