export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requireFullAdminActor, requirePagePermission } from "@/lib/admin-access";
import {
  buildStrategyTemplateWorkbook,
  strategyTemplateTabNames,
} from "@/lib/strategy-template-export";

/** GET ?tabs=Main,Africa (or tabs=all) → the Alpha Strategy template filled with the plan. */
export async function GET(request: Request) {
  let scope;
  try {
    ({ scope } = await requireFullAdminActor("strategy", "canRead"));
  } catch {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  // Operation Managers only get their own projects.
  const projectSlugs = scope ? scope.projects.map((project) => project.projectSlug) : undefined;
  const raw = new URL(request.url).searchParams.get("tabs")?.trim() ?? "all";

  try {
    const allTabs = await strategyTemplateTabNames(projectSlugs);
    const asked = raw.toLowerCase() === "all" ? allTabs : raw.split(",");
    const tabs = allTabs.filter((tab) =>
      asked.some((item) => item.trim().toLowerCase() === tab.toLowerCase())
    );
    if (tabs.length === 0) {
      return NextResponse.json({ error: "Pick at least one project." }, { status: 400 });
    }
    // Saved accounts (with passwords): only for people who may use Data extract.
    let accounts: { scope: typeof scope } | undefined;
    if (new URL(request.url).searchParams.get("accounts") === "1") {
      try {
        await requirePagePermission("extract", "canRead");
      } catch {
        return NextResponse.json({ error: "Not allowed." }, { status: 403 });
      }
      accounts = { scope };
    }
    const file = await buildStrategyTemplateWorkbook(tabs, projectSlugs, accounts);
    const name =
      tabs.length === allTabs.length
        ? "Alpha Strategy.xlsx"
        : `Alpha Strategy - ${tabs.join(", ").replace(/["\\]/g, "")}.xlsx`;
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Could not build the strategy template.", error);
    return NextResponse.json({ error: "Could not build the strategy file." }, { status: 500 });
  }
}
