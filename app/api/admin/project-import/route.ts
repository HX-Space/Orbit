export const runtime = "nodejs";
// A whole project (US: ~1,700 accounts) in one go.
export const maxDuration = 300;

import { NextResponse } from "next/server";
import { importProjectAccounts } from "@/actions/admin-project-import";
import type { BulkImportAccountDraft, ProjectImportMode } from "@/types/admin";

/**
 * Strategy → Import accounts, run from the browser in the background
 * (lib/project-import-runner). A plain request rather than a server action,
 * so other saves in Orbit don't queue behind a long import.
 * importProjectAccounts checks the admin session itself.
 */
export async function POST(request: Request) {
  let body: { projectSlug?: unknown; rows?: unknown; mode?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (typeof body.projectSlug !== "string" || !Array.isArray(body.rows)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const result = await importProjectAccounts({
    projectSlug: body.projectSlug,
    rows: body.rows as BulkImportAccountDraft[],
    mode: body.mode as ProjectImportMode,
  });
  return NextResponse.json(result, { status: "error" in result ? 400 : 200 });
}
