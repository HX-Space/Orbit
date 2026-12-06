/* Loading placeholders for the Employees page: table rows, the toolbar and the edit window. */

const bar = "animate-pulse rounded-md bg-[var(--color-hairline)]";

/** Placeholder table rows (9 columns, like the real table). */
export function EmployeesTableSkeletonRows({ rows = 8 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, index) => (
        <tr
          key={index}
          className="border-b border-[var(--color-hairline)]"
          style={{ opacity: Math.max(0.35, 1 - index * 0.08) }}
          aria-hidden="true"
        >
          <td className="px-4 py-4">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-[var(--color-hairline)]" />
              <div className="flex flex-col gap-1.5">
                <div className={`h-3.5 w-36 ${bar}`} />
                <div className={`h-3 w-44 ${bar}`} />
              </div>
            </div>
          </td>
          <td className="px-4 py-4"><div className={`h-3.5 w-16 ${bar}`} /></td>
          <td className="px-4 py-4">
            <div className="flex items-center gap-2">
              <div className={`h-4 w-6 ${bar}`} />
              <div className={`h-3.5 w-20 ${bar}`} />
            </div>
          </td>
          <td className="px-4 py-4"><div className={`h-3.5 w-20 ${bar}`} /></td>
          <td className="px-4 py-4"><div className={`h-3.5 w-28 ${bar}`} /></td>
          <td className="px-4 py-4"><div className={`h-3.5 w-8 ${bar}`} /></td>
          <td className="px-4 py-4"><div className={`h-3.5 w-12 ${bar}`} /></td>
          <td className="px-4 py-4"><div className={`h-9 w-28 ${bar}`} /></td>
          <td className="px-4 py-4">
            <div className="flex items-center gap-3">
              {[0, 1, 2, 3, 4].map((icon) => (
                <div key={icon} className={`h-5 w-5 ${bar}`} />
              ))}
              <div className="h-6 w-11 animate-pulse rounded-full bg-[var(--color-hairline)]" />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

/** Whole table card (toolbar + header + rows) for the first page load. */
export function EmployeesPageSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading employees"
      className="rounded-[16px] border border-[var(--color-hairline)] bg-[var(--color-surface)]"
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--color-hairline)] p-4">
        <div className="h-9 min-w-[240px] flex-1 animate-pulse rounded-full bg-[var(--color-hairline)]" />
        <div className="h-9 w-72 animate-pulse rounded-full bg-[var(--color-hairline)]" />
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-9 w-24 animate-pulse rounded-full bg-[var(--color-hairline)]" />
        ))}
        <div className={`h-9 w-28 ${bar}`} />
        <div className={`h-9 w-28 ${bar}`} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1400px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--color-hairline)]">
              {Array.from({ length: 9 }, (_, index) => (
                <th key={index} scope="col" className="px-4 py-3">
                  <div className={`h-3 w-16 ${bar}`} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <EmployeesTableSkeletonRows rows={10} />
          </tbody>
        </table>
      </div>
      <span className="sr-only">Loading employees…</span>
    </div>
  );
}

/** Edit window: form-shaped placeholder while the person's details load. */
export function EmployeeFormSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading details"
      className="grid grid-cols-1 gap-5 sm:grid-cols-2"
    >
      {Array.from({ length: 7 }, (_, index) => (
        <div key={index} className="flex flex-col gap-2" aria-hidden="true">
          <div className={`h-3 w-24 ${bar}`} />
          <div className="h-11 animate-pulse rounded-lg bg-[var(--color-cream-tint)]" />
        </div>
      ))}
      <div className="h-28 animate-pulse rounded-lg bg-[var(--color-cream-tint)] sm:col-span-2" aria-hidden="true" />
      <div className="flex gap-3 sm:col-span-2" aria-hidden="true">
        <div className={`h-10 w-32 ${bar}`} />
        <div className={`h-10 w-24 ${bar}`} />
      </div>
      <span className="sr-only">Loading details…</span>
    </div>
  );
}
