/* Loading placeholders for the Overview page: KPI tiles and the country coverage table. */

const bar = "animate-pulse rounded-md bg-[var(--color-hairline)]";

/** KPI tiles + coverage table (what changes when a region tab is picked). */
export function OverviewContentSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-label="Loading overview" className="flex flex-col gap-4 sm:gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="flex flex-col items-center gap-3 rounded-[16px] border border-[var(--color-hairline)] bg-[var(--color-surface)] px-4 py-6"
          >
            <div className="h-9 w-9 animate-pulse rounded-full bg-[var(--color-hairline)]" />
            <div className={`h-7 w-24 ${bar}`} />
            <div className={`h-3.5 w-20 ${bar}`} />
            <div className={`h-3 w-32 ${bar}`} />
          </div>
        ))}
      </div>

      <div
        className="overflow-hidden rounded-[16px] border border-[var(--color-hairline)] bg-[var(--color-surface)]"
        aria-hidden="true"
      >
        <div className="flex items-center gap-4 border-b border-[var(--color-hairline)] px-4 py-4">
          <div className={`h-3 w-20 ${bar}`} />
          <div className={`h-3 w-16 ${bar}`} />
          <div className={`h-3 w-16 ${bar}`} />
          <div className="ml-auto flex gap-8">
            {[0, 1, 2, 3].map((icon) => (
              <div key={icon} className="h-6 w-6 animate-pulse rounded-full bg-[var(--color-hairline)]" />
            ))}
          </div>
        </div>
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="flex items-center gap-4 border-b border-[var(--color-hairline)] px-4 py-3.5 last:border-b-0"
            style={{ opacity: Math.max(0.35, 1 - index * 0.09) }}
          >
            <div className={`h-4 w-6 ${bar}`} />
            <div className={`h-3.5 w-28 ${bar}`} />
            <div className={`h-3.5 w-20 ${bar}`} />
            <div className={`h-6 w-14 ${bar}`} />
            <div className="ml-auto flex gap-3">
              {Array.from({ length: 6 }, (_, cell) => (
                <div key={cell} className={`h-6 w-12 ${bar}`} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <span className="sr-only">Loading overview…</span>
    </div>
  );
}

/** Whole page (region tabs + content) for the first load. */
export function OverviewPageSkeleton() {
  return (
    <div className="w-full">
      <div className="inline-flex gap-1 rounded-full bg-[var(--color-cream-tint)] p-1" aria-hidden="true">
        {[96, 64, 64, 64].map((width, index) => (
          <div key={index} className="h-8 animate-pulse rounded-full bg-[var(--color-hairline)]" style={{ width }} />
        ))}
      </div>
      <div className="mt-4 sm:mt-5">
        <OverviewContentSkeleton />
      </div>
    </div>
  );
}
