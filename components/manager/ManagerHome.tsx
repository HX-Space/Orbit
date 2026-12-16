import { ManagerCoveragePanel } from "@/components/manager/ManagerCoveragePanel";
import { ManagerHomeTable } from "@/components/manager/ManagerHomeTable";
import { ManagerHomeTabs } from "@/components/manager/ManagerHomeTabs";
import { ManagerNeedsFixingPanel } from "@/components/manager/ManagerNeedsFixingPanel";
import { ManagerPermissionsProvider } from "@/components/manager/ManagerPermissionsContext";
import type { ManagerHomeProps } from "@/types/manager";

const noAccess = (what: string) => (
  <p className="rounded-[16px] bg-[var(--color-cream-tint)] px-4 py-10 text-center text-[14px] text-[var(--color-muted)]">
    You don&apos;t have access to {what}. Ask an admin to change your Access.
  </p>
);

export function ManagerHome({
  groups,
  permissions,
  coverage,
  health,
}: ManagerHomeProps) {
  return (
    <ManagerPermissionsProvider value={permissions}>
      <ManagerHomeTabs
        teamPanel={
          permissions.team.canRead ? (
            <ManagerHomeTable groups={groups} />
          ) : (
            noAccess("your team")
          )
        }
        fixPanel={
          permissions.team.canRead ? (
            <ManagerNeedsFixingPanel rows={health} groups={groups} />
          ) : null
        }
        fixCount={
          health.filter((row) => row.issues.some((issue) => !issue.dismissed)).length
        }
        coveragePanel={
          permissions.coverage.canRead ? (
            <ManagerCoveragePanel coverage={coverage} />
          ) : null
        }
      />
    </ManagerPermissionsProvider>
  );
}
