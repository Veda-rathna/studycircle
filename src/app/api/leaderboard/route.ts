import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getLeaderboard, LeaderboardPeriod } from "@/lib/leaderboard-service";

export const dynamic = "force-dynamic";

const VALID_PERIODS: LeaderboardPeriod[] = [
  "daily",
  "weekly",
  "monthly",
  "all-time",
  "streaks",
  "lessons",
];

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const periodParam = (searchParams.get("period") || "weekly") as LeaderboardPeriod;
  const period = VALID_PERIODS.includes(periodParam) ? periodParam : "weekly";
  const groupParam = searchParams.get("groupId");
  const effectiveGroupId =
    groupParam === "ALL"
      ? null
      : groupParam || (auth.user.role === "STUDENT" ? auth.user.groupId : null);

  const [board, recentSnapshots] = await Promise.all([
    getLeaderboard({ period, groupId: effectiveGroupId }),
    prisma.leaderboardSnapshot.findMany({
      where: effectiveGroupId
        ? { periodKey: { startsWith: `${effectiveGroupId}:` } }
        : undefined,
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        periodType: true,
        periodKey: true,
        rankings: true,
        updatedAt: true,
      },
    }),
  ]);

  return NextResponse.json({
    ...board,
    groupId: effectiveGroupId,
    currentUserId: auth.user.id,
    historicalSnapshots: recentSnapshots,
  });
}
