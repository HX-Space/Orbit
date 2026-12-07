import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { NewEmployeeSkeleton } from "@/components/admin/AdminPageSkeletons";
import { adminViewEmployeeNew } from "@/lib/admin-view";

export default function Loading() {
  return (
    <AdminWorkspace view={adminViewEmployeeNew()}>
      <NewEmployeeSkeleton />
    </AdminWorkspace>
  );
}
