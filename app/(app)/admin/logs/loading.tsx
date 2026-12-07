import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { LogsSkeleton } from "@/components/admin/AdminPageSkeletons";
import { adminViewLogs } from "@/lib/admin-view";

export default function Loading() {
  return (
    <AdminWorkspace view={adminViewLogs()}>
      <LogsSkeleton />
    </AdminWorkspace>
  );
}
