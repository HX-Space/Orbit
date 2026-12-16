export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { requirePagePermission } from "@/lib/admin-access";
import { requireManagerPermission } from "@/lib/manager-permissions";
import { fetchAlphaaAccountsForSheetsExport } from "@/lib/alphaa-sheets-export-data";
import { fetchAccountsForSheetsExport } from "@/lib/admin-sheets-export-data";
import { syncAccountsToGoogleSheets } from "@/lib/google-sheets";
import { logOrbitAction } from "@/lib/orbit-log";
import type { SheetsSyncResult } from "@/types/admin";

export async function POST() {
  try {
    // The "Sync sheets" permission (Admin → Permissions), for admins and CMs alike.
    const session = await auth();
    if (session?.user?.role === "manager") {
      await requireManagerPermission("sync_sheets", "canUpdate");
    } else {
      await requirePagePermission("sync_sheets", "canUpdate");
    }
  } catch {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const [projectAccounts, alphaa] = await Promise.all([
      fetchAccountsForSheetsExport(),
      fetchAlphaaAccountsForSheetsExport(),
    ]);
    const {
      africaCount,
      europeCount,
      balkanCount,
      asiaCount,
      alphaaCount,
      projectCounts,
      missingTabs,
      tabRows,
      total,
    } = await syncAccountsToGoogleSheets(projectAccounts, alphaa.accounts, alphaa.extras);
    // Accounts with no project, plus projects whose tab isn't in the spreadsheet.
    const skippedCount =
      projectAccounts.skipped + missingTabs.reduce((sum, tab) => sum + tab.accounts, 0);

    const result: SheetsSyncResult = {
      success: true,
      message: "Data successfully saved to Google Sheets",
      count: total,
      africaCount,
      europeCount,
      balkanCount,
      asiaCount,
      alphaaCount,
      projectCounts,
      missingTabs: missingTabs.map((tab) => tab.name),
      skippedCount,
    };

    await logOrbitAction({
      action: "sync",
      resource: "sheets",
      summary: `Synced ${total} accounts to Google Sheets`,
      details: {
        africaCount,
        europeCount,
        balkanCount,
        asiaCount,
        alphaaCount,
        ...projectCounts,
        ...(missingTabs.length ? { missingTabs: missingTabs.map((tab) => tab.name).join(", ") } : {}),
        skippedCount,
        total,
        tabRows,
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error saving to Google Sheets:", error);
    const message =
      error instanceof Error ? error.message : "Error saving data to Google Sheets";

    return NextResponse.json(
      {
        success: false,
        message,
      } satisfies SheetsSyncResult,
      { status: 500 }
    );
  }
}
