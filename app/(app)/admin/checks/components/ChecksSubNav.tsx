import Link from "next/link";

/** Daily checks (CMs confirm accounts) and Data health (the Monday data check). */
export function ChecksSubNav({ active }: { active: "daily" | "health" }) {
  const item = (key: "daily" | "health", href: string, label: string) => (
    <Link
      href={href}
      aria-current={active === key ? "page" : undefined}
      className={`rounded-full px-5 py-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] ${
        active === key
          ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-[0_4px_14px_rgba(20,20,20,.08)]"
          : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Checks" className="inline-flex w-fit rounded-full bg-[var(--color-cream-tint)] p-1">
      {item("daily", "/admin/checks", "Daily checks")}
      {item("health", "/admin/checks/health", "Data health")}
    </nav>
  );
}
