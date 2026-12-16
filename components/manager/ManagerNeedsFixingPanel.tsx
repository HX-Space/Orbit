"use client";

import { useMemo, useState } from "react";
import { Pencil } from "lucide-react";
import { managerAccountToInput } from "@/lib/admin-account-input";
import { updateManagerSocialAccount } from "@/actions/manager-accounts";
import { AccountEditModal } from "@/components/admin/AccountEditModal";
import { AccountHealthTable } from "@/components/data-health/AccountHealthTable";
import { rowActionButton } from "@/components/data-health/AccountHealthMarkButton";
import { useManagerPermissions } from "@/components/manager/ManagerPermissionsContext";
import type { AccountHealthRow } from "@/types/account-health";
import type { ManagerAccountListItem, ManagerCountryGroup, ManagerHolderRow } from "@/types/manager";

/**
 * The CM's accounts flagged by the data check: fix them in the account form,
 * or mark a problem as not a problem with the reason.
 */
export function ManagerNeedsFixingPanel({
  rows,
  groups,
}: {
  rows: AccountHealthRow[];
  groups: ManagerCountryGroup[];
}) {
  const { team } = useManagerPermissions();
  const [showDismissed, setShowDismissed] = useState(false);
  const [editing, setEditing] = useState<{ holder: ManagerHolderRow; account: ManagerAccountListItem } | null>(null);

  const holders = useMemo(() => groups.flatMap((group) => group.holders), [groups]);
  const byAccount = useMemo(() => {
    const map = new Map<number, { holder: ManagerHolderRow; account: ManagerAccountListItem }>();
    for (const holder of holders) {
      for (const account of holder.accounts) map.set(account.id, { holder, account });
    }
    return map;
  }, [holders]);
  const holderOptions = holders.map((holder) => ({
    id: holder.id,
    full_name: holder.full_name,
    country: holder.country,
  }));
  const open = rows.filter((row) => row.issues.some((issue) => !issue.dismissed)).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[720px] text-[13px] text-[var(--color-muted)]">
          {open
            ? `${open} account${open === 1 ? "" : "s"} on your team need fixing. The data check runs every Monday. Fix each one with Edit, or use Not a problem and say why.`
            : "Nothing to fix on your team. The data check runs every Monday."}
        </p>
        <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-[var(--color-ink)]">
          <input
            type="checkbox"
            checked={showDismissed}
            onChange={(event) => setShowDismissed(event.target.checked)}
            className="h-4 w-4 cursor-pointer accent-[var(--color-emerald)]"
          />
          Show &quot;not a problem&quot;
        </label>
      </div>
      <AccountHealthTable
        rows={rows}
        showManager={false}
        showDismissed={showDismissed}
        canMark={team.canUpdate}
        linkHolders={false}
        emptyText="Nothing to fix. Well done."
        renderEdit={
          team.canUpdate
            ? (row) =>
                byAccount.has(row.accountId) ? (
                  <button
                    type="button"
                    aria-label={`Edit ${row.username || row.accountName}`}
                    onClick={() => setEditing(byAccount.get(row.accountId) ?? null)}
                    className={`${rowActionButton} border-[var(--color-hairline)] text-[var(--color-ink)] hover:bg-[var(--color-cream-tint)]`}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={2} />
                    Edit
                  </button>
                ) : null
            : undefined
        }
      />
      {editing ? (
        <AccountEditModal
          open
          mode="edit"
          holderId={editing.holder.id}
          holderName={editing.holder.full_name}
          accountId={editing.account.id}
          initial={managerAccountToInput(editing.account, editing.holder.id, editing.holder.full_name)}
          holderOptions={holderOptions}
          allowMainPlatforms={editing.holder.region?.trim().toLowerCase() === "alphaa"}
          onClose={() => setEditing(null)}
          save={(payload) => updateManagerSocialAccount(editing.account.id, payload)}
        />
      ) : null}
    </div>
  );
}
