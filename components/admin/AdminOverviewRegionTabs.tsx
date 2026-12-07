"use client";

import { LayoutGroup, motion } from "framer-motion";
import { useInstantSearchParams } from "@/hooks/useInstantSearchParams";
import { OverviewContentSkeleton } from "@/components/admin/OverviewSkeleton";
import {
  adminRegionFromStrategySlug,
  adminRegionSlug,
} from "@/lib/region-config";
import type { AdminOverviewRegionTabsProps, AdminRegion } from "@/types/admin";

export function AdminOverviewRegionTabs({
  region,
  projects,
  hideAllRegions = false,
  children,
}: AdminOverviewRegionTabsProps) {
  const { params, update, isPending } = useInstantSearchParams();
  // The tab moves as soon as it is clicked; the server-picked region wins once loaded.
  const selectedSlug = isPending
    ? (params.get("region") ?? "overview")
    : adminRegionSlug(region);

  const tabs: { region: AdminRegion; slug: string; label: string }[] = [
    ...(hideAllRegions
      ? []
      : [
          {
            region: "Overview" as const,
            slug: "overview",
            label: "All regions",
          },
        ]),
    ...projects.map((project) => {
      const nextRegion = adminRegionFromStrategySlug(project.slug);
      return {
        region: nextRegion,
        slug: adminRegionSlug(nextRegion),
        label: project.name,
      };
    }),
  ];

  function selectRegion(next: AdminRegion) {
    const slug = adminRegionSlug(next);
    update({ region: slug === "overview" ? null : slug });
  }

  // Operation Managers with a single project: nothing to switch between, so no tabs.
  const showTabs = !(hideAllRegions && tabs.length <= 1);

  return (
    <div className="w-full">
      {showTabs ? (
        <LayoutGroup id="admin-region-tabs">
          <div
            className="inline-flex max-w-full flex-wrap rounded-full bg-[var(--color-cream-tint)] p-1"
            role="tablist"
            aria-label="Admin coverage regions"
          >
            {tabs.map((tab) => {
              const selected = selectedSlug === tab.slug;

              return (
                <motion.button
                  key={tab.slug}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Show ${tab.label} coverage`}
                  layout
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => selectRegion(tab.region)}
                  className={`relative cursor-pointer rounded-full px-5 py-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] ${
                    selected
                      ? "text-[var(--color-ink)]"
                      : "text-[var(--color-muted)]"
                  }`}
                >
                  {selected ? (
                    <motion.span
                      layoutId="admin-region-tab"
                      className="absolute inset-0 rounded-full bg-[var(--color-surface)] shadow-[0_4px_14px_rgba(20,20,20,.08)]"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 34,
                      }}
                    />
                  ) : null}
                  <span className="relative z-10">{tab.label}</span>
                </motion.button>
              );
            })}
          </div>
        </LayoutGroup>
      ) : null}

      <div
        className={`flex flex-col gap-4 sm:gap-5 ${showTabs ? "mt-4 sm:mt-5" : ""}`}
        role={showTabs ? "tabpanel" : undefined}
      >
        {/* A region was picked: placeholders until its numbers arrive. */}
        {isPending ? <OverviewContentSkeleton /> : children}
      </div>
    </div>
  );
}
