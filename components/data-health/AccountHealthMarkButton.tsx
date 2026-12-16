"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { CheckCheck } from "lucide-react";
import { setAccountHealthDismissal } from "@/actions/data-health";
import { AUTO_FIXED_ISSUES, MUST_FIX_ISSUES } from "@/lib/account-health-rules";
import type { AccountHealthIssue } from "@/types/account-health";

const NOT_MARKABLE = [...AUTO_FIXED_ISSUES, ...MUST_FIX_ISSUES];

export function markableIssues(issues: AccountHealthIssue[]) {
  return issues.filter((issue) => !issue.dismissed && !NOT_MARKABLE.includes(issue.key));
}

export const rowActionButton =
  "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[12px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:cursor-not-allowed disabled:opacity-50";

/**
 * "Not a problem" for one account: pick which flagged problems are false alarms
 * and say why. Must-fix problems (same link, no mobile, no email) aren't offered.
 */
export function AccountHealthMarkButton({
  accountId,
  accountName,
  issues,
}: {
  accountId: number;
  accountName: string;
  issues: AccountHealthIssue[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const markable = markableIssues(issues);
  if (markable.length === 0) return null;

  function start() {
    setPicked(markable.length === 1 ? [markable[0].key] : []);
    setNote("");
    setOpen(true);
  }

  function save() {
    startTransition(async () => {
      for (const key of picked) {
        const response = await setAccountHealthDismissal(accountId, key, note);
        if (response.error) {
          toast.error(response.error);
          return;
        }
      }
      toast.success(
        `${picked.length} problem${picked.length === 1 ? "" : "s"} marked not a problem on ${accountName}.`
      );
      setOpen(false);
      router.refresh();
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={start}
        aria-label={`Mark problems on ${accountName} as not a problem`}
        className={`${rowActionButton} border-[var(--color-emerald)] text-[var(--color-emerald)] hover:bg-[var(--color-emerald-tint)]`}
      >
        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Not a problem
      </button>
    );
  }

  return (
    <form
      className="flex w-[240px] flex-col gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-cream-tint)] p-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <span className="text-[12px] font-semibold text-[var(--color-ink)]">Which is not a problem?</span>
      {markable.map((issue) => (
        <label key={issue.key} className="flex cursor-pointer items-center gap-2 text-[12px] text-[var(--color-ink)]">
          <input
            type="checkbox"
            checked={picked.includes(issue.key)}
            onChange={(event) =>
              setPicked((current) =>
                event.target.checked ? [...current, issue.key] : current.filter((key) => key !== issue.key)
              )
            }
            className="h-3.5 w-3.5 cursor-pointer accent-[var(--color-emerald)]"
          />
          {issue.label}
        </label>
      ))}
      <input
        autoFocus
        value={note}
        maxLength={300}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Why? e.g. same family phone"
        aria-label={`Why these problems on ${accountName} are not a problem`}
        className="rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[12px] text-[var(--color-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)]"
      />
      <div className="flex gap-1.5">
        <button
          type="submit"
          disabled={pending || picked.length === 0 || !note.trim()}
          className={`${rowActionButton} border-[var(--color-emerald)] bg-[var(--color-emerald)] text-white`}
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className={`${rowActionButton} border-transparent text-[var(--color-muted)] hover:bg-[var(--color-surface)]`}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
