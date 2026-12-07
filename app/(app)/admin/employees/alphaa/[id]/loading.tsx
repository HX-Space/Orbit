import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { EmployeeDetailSkeleton } from "@/components/admin/AdminPageSkeletons";

export default function Loading() {
  // The name is not known until the page loads.
  return (
    <AdminWorkspace view={{ kind: "employee_new", title: "Employee" }}>
      <EmployeeDetailSkeleton />
    </AdminWorkspace>
  );
}
