import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { EmployeesPageSkeleton } from "@/components/admin/EmployeesSkeleton";
import { adminViewEmployees } from "@/lib/admin-view";

export default function AdminEmployeesLoading() {
  return (
    <AdminWorkspace view={adminViewEmployees()}>
      <EmployeesPageSkeleton />
    </AdminWorkspace>
  );
}
