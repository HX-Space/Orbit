import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { OverviewPageSkeleton } from "@/components/admin/OverviewSkeleton";
import { adminViewOverview } from "@/lib/admin-view";

export default function AdminOverviewLoading() {
  return (
    <AdminWorkspace view={adminViewOverview()}>
      <OverviewPageSkeleton />
    </AdminWorkspace>
  );
}
