"use client";

import { useState } from "react";
import { Bookmark } from "lucide-react";
import { setManagerSocialAccountSpare } from "@/actions/manager-accounts";
import { SpareAccountsModal } from "@/components/admin/SpareAccountsModal";
import type { SpareAccountsButtonProps } from "@/types/admin";

/** Country Manager's Spare accounts, as an icon in the top bar next to the bell. */
export function ManagerHeaderSpareButton({
  accounts,
  holders,
}: Pick<SpareAccountsButtonProps, "accounts" | "holders">) {
  const [open, setOpen] = useState(false);
  const count = accounts.length;
  return (
    <>
      <button
        type="button"
        aria-label={count > 0 ? `View ${count} spare accounts` : "View spare accounts"}
        title={count > 0 ? `Spare accounts (${count})` : "Spare accounts"}
        onClick={() => setOpen(true)}
        className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[var(--color-ink)] outline-none transition-colors hover:bg-[var(--color-cream-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
      >
        <Bookmark className="h-[21px] w-[21px]" aria-hidden="true" strokeWidth={2.1} />
        {count > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--color-gold)] px-1 text-[10px] font-bold text-[var(--color-ink)]">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </button>
      <SpareAccountsModal
        open={open}
        onClose={() => setOpen(false)}
        accounts={accounts}
        holders={holders}
        setSpare={setManagerSocialAccountSpare}
        subtitle="Mark or unmark spare accounts for handlers in your countries. They stay on handlers but count as extras in KPIs."
      />
    </>
  );
}
