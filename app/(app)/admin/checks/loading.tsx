import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { ChecksSkeleton } from "@/components/admin/AdminPageSkeletons";
import { adminViewChecks } from "@/lib/admin-view";

export default function Loading() {
  return (
    <AdminWorkspace view={adminViewChecks()}>
      <ChecksSkeleton />
    </AdminWorkspace>
  );
}
