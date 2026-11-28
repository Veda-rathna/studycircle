import { LeaderboardMetric, Prisma, Role, SnapshotPeriodType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  dateKeyToDbDate,
  getDateKeyInTimezone,
  getMonthBounds,
  getWeekBounds,
} from "@/lib/time";

export type LeaderboardPeriod =
  | "daily"
  | "weekly"
  | "monthly"
  | "all-time"
  | "streaks"
  | "lessons";

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  username: string;
  avatar: string | null;
  xp: number;
  lessonsStudied: number;
  studyMinutes: number;
  currentStreak: number;
  longestStreak: number;
}

/**
 * Computes public leaderboard rankings without exposing ANY private journal notes or reflections.
 */
export async function getLeaderboard(params: {
  period: LeaderboardPeriod;
  metricOverride?: LeaderboardMetric;
  dateKey?: string;
  groupId?: string | null;
}): Promise<{
  period: LeaderboardPeriod;
  periodKey: string;
  metric: LeaderboardMetric;
  entries: LeaderboardEntry[];
}> {
  const settings = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });
  const timezone = settings?.timezone ?? "Asia/Kolkata";
  const todayKey = params.dateKey ?? getDateKeyInTimezone(new Date(), timezone);
  const metric = params.metricOverride ?? settings?.leaderboardMetric ?? LeaderboardMetric.XP;

  const students = await prisma.user.findMany({
    where: {
      isActive: true,
      role: Role.STUDENT,
      ...(params.groupId ? { groupId: params.groupId } : {}),
    },
    select: {
      id: true,
      name: true,
      username: true,
      avatar: true,
      totalXp: true,
      currentStreak: true,
      longestStreak: true,
    },
  });

  if (students.length === 0) {
    return { period: params.period, periodKey: todayKey, metric, entries: [] };
  }

  const studentIds = students.map((s) => s.id);
  let periodKey = "all-time";
  let rangeStart: Date | null = null;
  let rangeEnd: Date | null = null;
  let txStart: Date | null = null;
  let txEnd: Date | null = null;

  if (params.period === "daily") {
    periodKey = todayKey;
    rangeStart = dateKeyToDbDate(todayKey);
    rangeEnd = dateKeyToDbDate(todayKey);
    // Use IST midnight bounds for XPTransaction createdAt
    txStart = new Date(`${todayKey}T00:00:00+05:30`);
    txEnd = new Date(`${todayKey}T23:59:59.999+05:30`);
  } else if (params.period === "weekly") {
    const bounds = getWeekBounds(todayKey);
    periodKey = bounds.weekKey;
    rangeStart = dateKeyToDbDate(bounds.startKey);
    rangeEnd = dateKeyToDbDate(bounds.endKey);
    txStart = new Date(`${bounds.startKey}T00:00:00+05:30`);
    txEnd = new Date(`${bounds.endKey}T23:59:59.999+05:30`);
  } else if (params.period === "monthly") {
    const bounds = getMonthBounds(todayKey);
    periodKey = bounds.monthKey;
    rangeStart = dateKeyToDbDate(bounds.startKey);
    rangeEnd = dateKeyToDbDate(bounds.endKey);
    txStart = new Date(`${bounds.startKey}T00:00:00+05:30`);
    txEnd = new Date(`${bounds.endKey}T23:59:59.999+05:30`);
  }

  // Fetch period XP or all-time XP
  const xpByUser = new Map<string, number>();
  if (txStart && txEnd) {
    const xpAgg = await prisma.xPTransaction.groupBy({
      by: ["userId"],
      where: {
        userId: { in: studentIds },
        createdAt: { gte: txStart, lte: txEnd },
      },
      _sum: { points: true },
    });
    for (const row of xpAgg) {
      xpByUser.set(row.userId, row._sum.points ?? 0);
    }
  } else {
    for (const s of students) {
      xpByUser.set(s.id, s.totalXp);
    }
  }

  // Fetch study minutes & unique lessons studied in the period (or all-time)
  const minutesByUser = new Map<string, number>();
  const lessonsByUser = new Map<string, number>();

  if (rangeStart && rangeEnd) {
    const journals = await prisma.studyJournal.findMany({
      where: {
        userId: { in: studentIds },
        studyDate: { gte: rangeStart, lte: rangeEnd },
      },
      select: {
        userId: true,
        totalStudyMinutes: true,
        lessons: { select: { lessonId: true } },
      },
    });
    const lessonSets = new Map<string, Set<string>>();
    for (const j of journals) {
      minutesByUser.set(
        j.userId,
        (minutesByUser.get(j.userId) ?? 0) + j.totalStudyMinutes
      );
      if (!lessonSets.has(j.userId)) lessonSets.set(j.userId, new Set());
      for (const l of j.lessons) {
        lessonSets.get(j.userId)!.add(l.lessonId);
      }
    }
    for (const [uid, set] of lessonSets) {
      lessonsByUser.set(uid, set.size);
    }
  } else {
    const [timeAgg, progAgg] = await Promise.all([
      prisma.studyJournal.groupBy({
        by: ["userId"],
        where: { userId: { in: studentIds } },
        _sum: { totalStudyMinutes: true },
      }),
      prisma.studentLessonProgress.groupBy({
        by: ["userId"],
        where: { userId: { in: studentIds } },
        _count: { lessonId: true },
      }),
    ]);
    for (const row of timeAgg) {
      minutesByUser.set(row.userId, row._sum.totalStudyMinutes ?? 0);
    }
    for (const row of progAgg) {
      lessonsByUser.set(row.userId, row._count.lessonId);
    }
  }

  const rawEntries: Omit<LeaderboardEntry, "rank">[] = students.map((s) => ({
    userId: s.id,
    name: s.name,
    username: s.username,
    avatar: s.avatar,
    xp: xpByUser.get(s.id) ?? 0,
    lessonsStudied: lessonsByUser.get(s.id) ?? 0,
    studyMinutes: minutesByUser.get(s.id) ?? 0,
    currentStreak: s.currentStreak,
    longestStreak: s.longestStreak,
  }));

  rawEntries.sort((a, b) => {
    if (params.period === "streaks") {
      return (
        b.currentStreak - a.currentStreak ||
        b.longestStreak - a.longestStreak ||
        b.xp - a.xp
      );
    }
    if (params.period === "lessons") {
      return b.lessonsStudied - a.lessonsStudied || b.xp - a.xp;
    }

    // Use admin-configured leaderboard metric
    switch (metric) {
      case LeaderboardMetric.LESSONS:
        return b.lessonsStudied - a.lessonsStudied || b.xp - a.xp;
      case LeaderboardMetric.STREAK:
        return b.currentStreak - a.currentStreak || b.xp - a.xp;
      case LeaderboardMetric.STUDY_HOURS:
        return b.studyMinutes - a.studyMinutes || b.xp - a.xp;
      case LeaderboardMetric.XP:
      default:
        return b.xp - a.xp || b.lessonsStudied - a.lessonsStudied || b.currentStreak - a.currentStreak;
    }
  });

  const entries: LeaderboardEntry[] = rawEntries.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  // Persist snapshot for daily/weekly/monthly historical records
  if (
    params.period === "daily" ||
    params.period === "weekly" ||
    params.period === "monthly"
  ) {
    const snapshotType =
      params.period === "daily"
        ? SnapshotPeriodType.DAILY
        : params.period === "weekly"
        ? SnapshotPeriodType.WEEKLY
        : SnapshotPeriodType.MONTHLY;

    const snapshotKey = params.groupId ? `${params.groupId}:${periodKey}` : periodKey;

    await prisma.leaderboardSnapshot.upsert({
      where: {
        periodType_periodKey: {
          periodType: snapshotType,
          periodKey: snapshotKey,
        },
      },
      update: {
        rankings: entries as unknown as Prisma.InputJsonValue,
      },
      create: {
        periodType: snapshotType,
        periodKey: snapshotKey,
        rankings: entries as unknown as Prisma.InputJsonValue,
      },
    });
  }

  return {
    period: params.period,
    periodKey,
    metric,
    entries,
  };
}
