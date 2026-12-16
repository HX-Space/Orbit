"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Play } from "lucide-react";
import { runDataHealthNow } from "@/actions/data-health";

/** Admin: run the Monday data check now (cleans links, sends notifications). */
export function DataHealthRunButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Run the data check now? It cleans saved links and sends this week's notifications to Country Managers and Operation Managers.")) return;
        startTransition(async () => {
          const response = await runDataHealthNow();
          if (response.error || !response.result) {
            toast.error(response.error ?? "Data check failed.");
            return;
          }
          const r = response.result;
          toast.success(
            `${r.cleaned} links cleaned, ${r.managersNotified} CMs and ${r.opsNotified} OPs notified.`
          );
          router.refresh();
        });
      }}
      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-emerald)] px-4 text-[13px] font-semibold text-[var(--color-emerald)] outline-none hover:bg-[var(--color-emerald-tint)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:cursor-wait disabled:opacity-60"
    >
      <Play className="h-4 w-4" aria-hidden="true" />
      {pending ? "Running…" : "Run check now"}
    </button>
  );
}
