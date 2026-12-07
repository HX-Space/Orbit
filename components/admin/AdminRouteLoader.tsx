"use client";

import { usePathname } from "next/navigation";
import { AdminPageLoader } from "@/components/admin/AdminPageLoader";
import { OverviewPageSkeleton } from "@/components/admin/OverviewSkeleton";

/** Overview gets its skeleton; other admin pages without their own loader keep the spinner. */
export function AdminRouteLoader() {
  const pathname = usePathname();
  if (pathname === "/admin") return <OverviewPageSkeleton />;
  return <AdminPageLoader label="Loading overview" />;
}
