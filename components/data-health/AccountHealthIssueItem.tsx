"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Sparkles, TriangleAlert, Undo2 } from "lucide-react";
import { setAccountHealthDismissal } from "@/actions/data-health";
import { MUST_FIX_ISSUES } from "@/lib/account-health-rules";
import type { AccountHealthIssue } from "@/types/account-health";

const smallButton =
  "inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:cursor-not-allowed disabled:opacity-50";

/**
 * One flagged problem on an account. Marking it "Not a problem" is in the
 * row's action column (AccountHealthMarkButton); a marked one can be undone here.
 */
export function AccountHealthIssueItem({
  accountId,
  accountName,
  issue,
  canMark,
}: {
  accountId: number;
  accountName: string;
  issue: AccountHealthIssue;
  canMark: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const auto = issue.key === "link_extra";
  const mustFix = MUST_FIX_ISSUES.includes(issue.key);

  function save(value: string | null) {
    startTransition(async () => {
      const response = await setAccountHealthDismissal(accountId, issue.key, value);
      if (response.error) {
        toast.error(response.error);
        return;
      }
      toast.success(
        value === null
          ? `"${issue.label}" is flagged again on ${accountName}.`
          : `"${issue.label}" marked not a problem on ${accountName}.`
      );
      router.refresh();
    });
  }

  if (issue.dismissed) {
    return (
      <li className="flex flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-[var(--color-cream-tint)] px-2 py-0.5 text-[12px] font-semibold text-[var(--color-muted)] line-through">
            {issue.label}
          </span>
          {canMark ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => save(null)}
              aria-label={`Flag "${issue.label}" again on ${accountName}`}
              className={`${smallButton} text-[var(--color-muted)] hover:bg-[var(--color-cream-tint)]`}
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Undo
            </button>
          ) : null}
        </div>
        <p className="text-[12px] text-[var(--color-muted)]">
          Not a problem: {issue.dismissed.note}
          {issue.dismissed.byName ? ` — ${issue.dismissed.byName}` : ""}
        </p>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-bold ${
            auto
              ? "bg-[var(--color-cream-tint)] text-[var(--color-amber)]"
              : "bg-[var(--color-coral-tint)] text-[var(--color-coral)]"
          }`}
        >
          {auto ? (
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {issue.label}
        </span>
        {auto ? (
          <span className="text-[12px] text-[var(--color-muted)]">Cleaned on Monday</span>
        ) : mustFix ? (
          <span className="text-[12px] text-[var(--color-muted)]">Must be fixed</span>
        ) : null}
      </div>
      {issue.detail ? (
        <p className="max-w-[420px] break-words text-[12px] text-[var(--color-muted)]">{issue.detail}</p>
      ) : null}
    </li>
  );
}
