"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Briefcase, UserCog, X } from "lucide-react";
import { CountryFlag } from "@/lib/country-icons";
import type { LeaderKpiProps } from "@/types/admin";

const COPY = {
  manager: {
    title: "Country Managers",
    subtitle: "Active Country Managers",
    description: "Active Country Managers, their project, countries and team size (employees and team leaders).",
    team: "Team",
    empty: "No Country Managers here.",
    Icon: UserCog,
  },
  op: {
    title: "Operation Managers",
    subtitle: "Active Operation Managers",
    description: "Active Operation Managers, the projects and countries they cover and their Country Managers.",
    team: "Country Managers",
    empty: "No Operation Managers here.",
    Icon: Briefcase,
  },
} as const;

/** CM / OP KPI on Overview: click to see who they are. */
export function LeaderKpi({ kind, people, linkProfiles = true }: LeaderKpiProps) {
  const [open, setOpen] = useState(false);
  const copy = COPY[kind];
  const count = people.length;
  const titleId = `${kind}-leaders-title`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={count === 0}
        aria-label={`${copy.title}: ${count}. Show who they are`}
        className="flex cursor-pointer flex-col items-center gap-2 rounded-[16px] bg-[var(--color-surface)] px-3 py-4 text-center outline-none hover:ring-2 hover:ring-[var(--color-emerald-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:cursor-default disabled:hover:ring-0 sm:px-4 sm:py-5"
        style={{ boxShadow: "0 4px 24px rgba(20,20,20,.06)" }}
      >
        <span
          className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[var(--color-emerald-tint)] text-[var(--color-emerald)]"
          aria-hidden="true"
        >
          <copy.Icon className="h-5 w-5" strokeWidth={2.25} />
        </span>
        <span className="text-[22px] font-extrabold tabular-nums leading-none text-[var(--color-ink)] sm:text-[26px]">
          {count}
        </span>
        <span className="text-[11px] font-medium leading-tight text-[var(--color-muted)] sm:text-[12px]">
          {copy.title}
        </span>
        <span className="text-[11px] text-[var(--color-muted)]">
          {count > 0 ? `${copy.subtitle} · click for details` : copy.subtitle}
        </span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-8" role="presentation">
          <motion.button
            type="button"
            aria-label={`Close ${copy.title} dialog`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="relative z-10 flex max-h-[calc(100vh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-[20px] bg-[var(--color-surface)] shadow-xl sm:max-h-[calc(100vh-4rem)]"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--color-hairline)] px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
              <div>
                <h2 id={titleId} className="text-[22px] font-extrabold text-[var(--color-ink)] sm:text-[26px]">
                  {copy.title} · {count}
                </h2>
                <p className="mt-1 text-[14px] text-[var(--color-muted)]">{copy.description}</p>
              </div>
              <button
                type="button"
                aria-label={`Close ${copy.title}`}
                onClick={() => setOpen(false)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--color-muted)] outline-none hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
              >
                <X className="h-5 w-5" aria-hidden="true" strokeWidth={2} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:pb-6">
              {count === 0 ? (
                <p className="rounded-lg bg-[var(--color-cream-tint)] px-4 py-6 text-center text-[14px] text-[var(--color-muted)]">
                  {copy.empty}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[12px] border border-[var(--color-hairline)]">
                  <table className="w-full min-w-[640px] text-left text-[13px]">
                    <thead className="bg-[var(--color-cream-tint)] text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                      <tr>
                        <th className="px-4 py-2.5">Name</th>
                        <th className="px-4 py-2.5">Project</th>
                        <th className="px-4 py-2.5">Countries</th>
                        <th className="px-4 py-2.5 text-right">{copy.team}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {people.map((person) => (
                        <tr key={person.id} className="border-t border-[var(--color-hairline)] align-top">
                          <td className="px-4 py-2.5">
                            {linkProfiles ? (
                              <Link
                                href={`/admin/employees/${person.id}`}
                                className="font-semibold text-[var(--color-ink)] underline-offset-2 outline-none hover:text-[var(--color-emerald)] hover:underline focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
                              >
                                {person.name}
                              </Link>
                            ) : (
                              <span className="font-semibold text-[var(--color-ink)]">{person.name}</span>
                            )}
                            {person.onHold ? (
                              <span className="ml-2 rounded-md bg-[var(--color-cream-tint)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-muted)]">
                                On Hold
                              </span>
                            ) : null}
                            <span className="block break-all text-[12px] text-[var(--color-muted)]">{person.email}</span>
                          </td>
                          <td className="px-4 py-2.5 text-[var(--color-ink)]">
                            {person.places.length === 0
                              ? "—"
                              : person.places.map((place) => (
                                  <span key={place.project} className="block">
                                    {place.project}
                                  </span>
                                ))}
                          </td>
                          <td className="px-4 py-2.5">
                            {person.places.every((place) => place.countries.length === 0) ? (
                              <span className="text-[var(--color-muted)]">No countries yet</span>
                            ) : (
                              <div className="flex flex-col gap-1.5">
                                {person.places.map((place) => (
                                  <div key={place.project} className="flex flex-wrap gap-1.5">
                                    {place.countries.map((country) => (
                                      <span
                                        key={country}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-cream-tint)] px-2.5 py-1 text-[12px] text-[var(--color-ink)]"
                                      >
                                        <CountryFlag country={country} title={country} className="h-3 w-[18px]" />
                                        {country}
                                      </span>
                                    ))}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-extrabold tabular-nums text-[var(--color-ink)]">
                            {person.team}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      ) : null}
    </>
  );
}
