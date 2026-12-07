import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { ExtractSkeleton } from "@/components/admin/AdminPageSkeletons";
import { adminViewExtract } from "@/lib/admin-view";

export default function Loading() {
  return (
    <AdminWorkspace view={adminViewExtract()}>
      <ExtractSkeleton />
    </AdminWorkspace>
  );
}
