import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth";
import { getAdminOverviewData } from "@/lib/admin-overview-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const exportFormat = searchParams.get("export");

  const { students, submittedTodayIds, overview } = await getAdminOverviewData();

  if (exportFormat === "csv") {
    const header = [
      "Name",
      "Username",
      "Email",
      "Status",
      "Joined Date",
      "Total XP",
      "Current Streak",
      "Longest Streak",
      "Total Journals",
      "Unique Lessons Studied",
      "Submitted Today",
    ].join(",");

    const rows = students.map((s) =>
      [
        `"${s.name.replace(/"/g, '""')}"`,
        s.username,
        s.email,
        s.isActive ? "Active" : "Disabled",
        s.createdAt.toISOString().slice(0, 10),
        String(s.totalXp),
        String(s.currentStreak),
        String(s.longestStreak),
        String(s._count.journals),
        String(s._count.lessonProgress),
        submittedTodayIds.has(s.id) ? "Yes" : "No",
      ].join(",")
    );

    return new NextResponse([header, ...rows].join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="studycircle-group-analytics-${overview.todayKey}.csv"`,
      },
    });
  }

  return NextResponse.json(overview);
}
