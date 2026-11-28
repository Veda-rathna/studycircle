import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ProfileClient } from "@/components/profile/profile-client";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/profile");

  const xpTransactions = await prisma.xPTransaction.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <ProfileClient
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
        bio: user.bio,
        weeklyGoalLessons: user.weeklyGoalLessons,
        weeklyGoalHours: user.weeklyGoalHours,
        totalXp: user.totalXp,
        currentStreak: user.currentStreak,
        longestStreak: user.longestStreak,
      }}
      xpTransactions={xpTransactions.map((t) => ({
        id: t.id,
        points: t.points,
        transactionType: t.transactionType,
        description: t.description,
        createdAt: t.createdAt.toISOString(),
      }))}
    />
  );
}
