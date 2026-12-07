import { AdminRouteLoader } from "@/components/admin/AdminRouteLoader";
import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { adminViewOverview } from "@/lib/admin-view";

export default function AdminOverviewLoading() {
  return (
    <AdminWorkspace view={adminViewOverview()}>
      <AdminRouteLoader />
    </AdminWorkspace>
  );
}
