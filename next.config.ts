import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["xlsx", "exceljs"],
  // A whole project's accounts sheet (Strategy → Import accounts) can pass 1 MB.
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
  // The Strategy download reads the client's Excel template from disk.
  outputFileTracingIncludes: {
    "/api/admin/strategy/template": ["./templates/alpha-strategy-template.xlsx"],
  },
};

export default nextConfig;
