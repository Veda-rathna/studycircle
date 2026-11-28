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

  const defaultGroupId = user.role === "STUDENT" ? user.groupId : null;

  const [groups, board, snapshots] = await Promise.all([
    prisma.studyGroup.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, category: true },
    }),
    getLeaderboard({ period: "weekly", groupId: defaultGroupId }),
    prisma.leaderboardSnapshot.findMany({
      where: defaultGroupId
        ? { periodKey: { startsWith: `${defaultGroupId}:` } }
        : undefined,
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
      groups={groups}
      initialGroupId={defaultGroupId ?? "ALL"}
      initialSnapshots={formattedSnapshots}
    />
  );
}
