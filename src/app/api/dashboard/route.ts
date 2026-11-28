import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { getStudentDashboardData } from "@/lib/analytics-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const data = await getStudentDashboardData(auth.user.id);
  if (!data) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json(data);
}
