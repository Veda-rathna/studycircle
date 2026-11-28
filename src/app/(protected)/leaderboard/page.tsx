import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getLeaderboard } from "@/lib/leaderboard-service";
import {
  HistoricalSnapshot,
  LeaderboardClient,
} from "@/components/leaderboard/leaderboard-client";
import type { LeaderboardEntry } from "@/lib/leaderboard-service";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/leaderboard");

  const [board, snapshots] = await Promise.all([
    getLeaderboard({ period: "weekly" }),
    prisma.leaderboardSnapshot.findMany({
      orderBy: { updatedAt: "desc" },
      take: 12,
    }),
  ]);

  const formattedSnapshots: HistoricalSnapshot[] = snapshots.map((s) => ({
    id: s.id,
    periodType: s.periodType,
    periodKey: s.periodKey,
    rankings: (Array.isArray(s.rankings) ? s.rankings : []) as unknown as LeaderboardEntry[],
    updatedAt: s.updatedAt.toISOString(),
  }));

  return (
    <LeaderboardClient
      initialPeriod="weekly"
      initialPeriodKey={board.periodKey}
      initialMetric={board.metric}
      initialEntries={board.entries}
      currentUserId={user.id}
      initialSnapshots={formattedSnapshots}
    />
  );
}
