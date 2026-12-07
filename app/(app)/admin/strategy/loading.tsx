import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { StrategySkeleton } from "@/components/admin/AdminPageSkeletons";
import { adminViewStrategy } from "@/lib/admin-view";

export default function Loading() {
  return (
    <AdminWorkspace view={adminViewStrategy()}>
      <StrategySkeleton />
    </AdminWorkspace>
  );
}
