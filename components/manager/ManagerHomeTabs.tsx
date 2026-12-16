"use client";

import { motion } from "framer-motion";
import { useInstantSearchParams } from "@/hooks/useInstantSearchParams";
import type { ManagerHomeTab, ManagerHomeTabsProps } from "@/types/manager";

export function ManagerHomeTabs({
  teamPanel,
  coveragePanel,
  fixPanel,
  fixCount,
  actions,
}: ManagerHomeTabsProps) {
  const { params, update } = useInstantSearchParams();
  const asked = params.get("tab");
  const tab: ManagerHomeTab =
    asked === "coverage" && coveragePanel
      ? "coverage"
      : asked === "fix" && fixPanel
        ? "fix"
        : "team";

  function selectTab(next: ManagerHomeTab) {
    update({ tab: next === "team" ? null : next });
  }

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-full bg-[var(--color-cream-tint)] p-1"
          role="tablist"
          aria-label="Manager sections"
        >
          <motion.button
            type="button"
            role="tab"
            aria-selected={tab === "team"}
            aria-label="Show your team"
            layout
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => selectTab("team")}
            className={`cursor-pointer rounded-full px-5 py-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] ${
              tab === "team"
                ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-[0_4px_14px_rgba(20,20,20,.08)]"
                : "text-[var(--color-muted)]"
            }`}
          >
            Team
          </motion.button>
          {coveragePanel ? (
            <motion.button
              type="button"
              role="tab"
              aria-selected={tab === "coverage"}
              aria-label="Show planned coverage"
              layout
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => selectTab("coverage")}
              className={`cursor-pointer rounded-full px-5 py-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] ${
                tab === "coverage"
                  ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-[0_4px_14px_rgba(20,20,20,.08)]"
                  : "text-[var(--color-muted)]"
              }`}
            >
              Planned coverage
            </motion.button>
          ) : null}
          {fixPanel ? (
            <motion.button
              type="button"
              role="tab"
              aria-selected={tab === "fix"}
              aria-label={`Show accounts that need fixing (${fixCount})`}
              layout
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => selectTab("fix")}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-5 py-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] ${
                tab === "fix"
                  ? "bg-[var(--color-surface)] text-[var(--color-ink)] shadow-[0_4px_14px_rgba(20,20,20,.08)]"
                  : "text-[var(--color-muted)]"
              }`}
            >
              Needs fixing
              {fixCount > 0 ? (
                <span className="rounded-full bg-[var(--color-coral)] px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">
                  {fixCount}
                </span>
              ) : null}
            </motion.button>
          ) : null}
        </div>
        {actions}
      </div>

      <div className="mt-6" role="tabpanel">
        {tab === "coverage" ? coveragePanel : tab === "fix" ? fixPanel : teamPanel}
      </div>
    </div>
  );
}
