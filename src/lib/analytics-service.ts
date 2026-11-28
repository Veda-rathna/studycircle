import { LearningStatus, RevisionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  dateKeyToDbDate,
  dbDateToDateKey,
  diffDateKeys,
  getDateKeyInTimezone,
  getMonthBounds,
  getWeekBounds,
  shiftDateKey,
} from "@/lib/time";

export async function getStudentDashboardData(userId: string) {
  const settings = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });
  const timezone = settings?.timezone ?? "Asia/Kolkata";
  const todayKey = getDateKeyInTimezone(new Date(), timezone);
  const weekBounds = getWeekBounds(todayKey);
  const monthBounds = getMonthBounds(todayKey);
  const heatmapStartKey = shiftDateKey(todayKey, -83); // 12 weeks (84 days)

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      groupId: true,
      group: { select: { id: true, name: true, category: true } },
      examName: true,
      examDate: true,
      totalXp: true,
      currentStreak: true,
      longestStreak: true,
      weeklyGoalLessons: true,
      weeklyGoalHours: true,
      createdAt: true,
    },
  });

  if (!user) return null;

  const subjectWhere =
    user.role === "STUDENT" && user.groupId
      ? { isActive: true, OR: [{ groupId: user.groupId }, { groupId: null }] }
      : { isActive: true };

  const [
    subjects,
    progressList,
    journals,
    recentJournals,
    pendingRevisions,
    achievements,
    allAchievements,
  ] = await Promise.all([
    prisma.subject.findMany({
      where: subjectWhere,
      orderBy: { displayOrder: "asc" },
      include: {
        lessons: {
          where: { isActive: true },
          orderBy: { displayOrder: "asc" },
          select: { id: true, title: true },
        },
      },
    }),
    prisma.studentLessonProgress.findMany({
      where: { userId },
      select: {
        lessonId: true,
        latestStatus: true,
        timesStudied: true,
        lastStudiedAt: true,
      },
    }),
    prisma.studyJournal.findMany({
      where: {
        userId,
        studyDate: { gte: dateKeyToDbDate(heatmapStartKey) },
      },
      orderBy: { studyDate: "asc" },
      include: {
        lessons: {
          include: {
            lesson: {
              select: { id: true, title: true, subjectId: true, subject: { select: { name: true } } },
            },
          },
        },
      },
    }),
    prisma.studyJournal.findMany({
      where: { userId },
      orderBy: [{ studyDate: "desc" }, { submittedAt: "desc" }],
      take: 5,
      include: {
        lessons: {
          include: {
            lesson: {
              select: { id: true, title: true, subject: { select: { name: true } } },
            },
          },
        },
      },
    }),
    prisma.revisionTask.findMany({
      where: { userId, status: RevisionStatus.PENDING },
      orderBy: { scheduledDate: "asc" },
      take: 6,
      include: {
        lesson: {
          select: {
            id: true,
            title: true,
            subject: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.userAchievement.findMany({
      where: { userId },
      include: { achievement: true },
      orderBy: { awardedAt: "desc" },
    }),
    prisma.achievement.findMany({
      orderBy: { criteriaValue: "asc" },
    }),
  ]);

  if (!user) return null;

  // All-time total minutes
  const totalTimeAgg = await prisma.studyJournal.aggregate({
    where: { userId },
    _sum: { totalStudyMinutes: true },
    _count: { id: true },
  });

  const progressMap = new Map(progressList.map((p) => [p.lessonId, p]));
  const totalActiveLessons = subjects.reduce((sum, s) => sum + s.lessons.length, 0);

  let totalLessonsStudied = 0;
  let totalLessonsUnderstood = 0;
  let totalLessonsDifficult = 0;

  const subjectProgress = subjects.map((subject) => {
    let studied = 0;
    let understood = 0;
    let difficult = 0;
    for (const lesson of subject.lessons) {
      const p = progressMap.get(lesson.id);
      if (p) {
        studied += 1;
        totalLessonsStudied += 1;
        if (p.latestStatus === LearningStatus.UNDERSTOOD) {
          understood += 1;
          totalLessonsUnderstood += 1;
        }
        if (p.latestStatus === LearningStatus.DIFFICULT_NEEDS_REVISION) {
          difficult += 1;
          totalLessonsDifficult += 1;
        }
      }
    }
    return {
      subjectId: subject.id,
      subjectName: subject.name,
      totalLessons: subject.lessons.length,
      studiedLessons: studied,
      understoodLessons: understood,
      difficultLessons: difficult,
      percentage:
        subject.lessons.length > 0
          ? Math.round((studied / subject.lessons.length) * 100)
          : 0,
    };
  });

  // Aggregate daily map over 84 days
  const dailyMap = new Map<
    string,
    { minutes: number; lessons: Set<string>; subjects: Set<string>; entries: number }
  >();

  for (const j of journals) {
    const key = dbDateToDateKey(j.studyDate);
    if (!dailyMap.has(key)) {
      dailyMap.set(key, {
        minutes: 0,
        lessons: new Set(),
        subjects: new Set(),
        entries: 0,
      });
    }
    const bucket = dailyMap.get(key)!;
    bucket.minutes += j.totalStudyMinutes;
    bucket.entries += 1;
    for (const l of j.lessons) {
      bucket.lessons.add(l.lessonId);
      bucket.subjects.add(l.lesson.subject.name);
    }
  }

  // Today's summary
  const todayBucket = dailyMap.get(todayKey);
  const todayLessonsCount = todayBucket ? todayBucket.lessons.size : 0;
  const todayMinutes = todayBucket ? todayBucket.minutes : 0;
  const todaySubjects = todayBucket ? Array.from(todayBucket.subjects) : [];
  const submittedToday = Boolean(todayBucket && todayBucket.entries > 0);

  // Weekly progress
  let weeklyMinutes = 0;
  const weeklyUniqueLessons = new Set<string>();
  const weeklyActiveDays = new Set<string>();

  for (const [key, bucket] of dailyMap.entries()) {
    if (key >= weekBounds.startKey && key <= weekBounds.endKey) {
      weeklyMinutes += bucket.minutes;
      weeklyActiveDays.add(key);
      for (const lid of bucket.lessons) weeklyUniqueLessons.add(lid);
    }
  }

  const weeklyCompletionPercent =
    user.weeklyGoalLessons > 0
      ? Math.min(100, Math.round((weeklyUniqueLessons.size / user.weeklyGoalLessons) * 100))
      : 0;

  // Last 14 days chart data
  const dailyActivityChart = [];
  for (let i = 13; i >= 0; i--) {
    const key = shiftDateKey(todayKey, -i);
    const b = dailyMap.get(key);
    dailyActivityChart.push({
      date: key.slice(5), // MM-DD
      fullDate: key,
      hours: Number(((b?.minutes ?? 0) / 60).toFixed(2)),
      lessons: b?.lessons.size ?? 0,
    });
  }

  // Weekly hours chart (last 6 weeks)
  const weeklyHoursChart = [];
  for (let w = 5; w >= 0; w--) {
    const refKey = shiftDateKey(todayKey, -w * 7);
    const wb = getWeekBounds(refKey);
    let mins = 0;
    const lessonSet = new Set<string>();
    for (const [k, b] of dailyMap.entries()) {
      if (k >= wb.startKey && k <= wb.endKey) {
        mins += b.minutes;
        for (const lid of b.lessons) lessonSet.add(lid);
      }
    }
    weeklyHoursChart.push({
      week: wb.weekKey,
      hours: Number((mins / 60).toFixed(1)),
      lessons: lessonSet.size,
    });
  }

  // Monthly lesson completion (days in current month)
  const monthlyCompletionChart = [];
  let cursor = monthBounds.startKey;
  while (cursor <= monthBounds.endKey && cursor <= todayKey) {
    const b = dailyMap.get(cursor);
    monthlyCompletionChart.push({
      day: cursor.slice(8),
      lessons: b?.lessons.size ?? 0,
      hours: Number(((b?.minutes ?? 0) / 60).toFixed(1)),
    });
    cursor = shiftDateKey(cursor, 1);
  }

  // 84-day consistency heatmap
  const heatmap = [];
  for (let i = 83; i >= 0; i--) {
    const key = shiftDateKey(todayKey, -i);
    const b = dailyMap.get(key);
    const mins = b?.minutes ?? 0;
    const level =
      mins === 0 ? 0 : mins < 60 ? 1 : mins < 150 ? 2 : mins < 270 ? 3 : 4;
    heatmap.push({
      date: key,
      minutes: mins,
      lessons: b?.lessons.size ?? 0,
      level,
    });
  }

  // Personal rank among active students (scoped to same group if assigned)
  const rankWhereBase = {
    isActive: true,
    role: "STUDENT" as const,
    ...(user.groupId ? { groupId: user.groupId } : {}),
  };
  const higherRankCount = await prisma.user.count({
    where: {
      ...rankWhereBase,
      totalXp: { gt: user.totalXp },
    },
  });
  const totalStudents = await prisma.user.count({
    where: rankWhereBase,
  });

  const examDateKey = user.examDate ? dbDateToDateKey(user.examDate) : null;
  const daysToExam = examDateKey ? diffDateKeys(todayKey, examDateKey) : null;

  return {
    todayKey,
    timezone,
    group: user.group,
    exam: user.examName && examDateKey ? { name: user.examName, date: examDateKey, daysLeft: daysToExam } : null,
    stats: {
      currentStreak: user.currentStreak,
      longestStreak: user.longestStreak,
      totalLessonsStudied,
      totalActiveLessons,
      totalLessonsUnderstood,
      totalLessonsDifficult,
      totalStudyMinutes: totalTimeAgg._sum.totalStudyMinutes ?? 0,
      totalJournals: totalTimeAgg._count.id,
      totalXp: user.totalXp,
      weeklyCompletionPercent,
      weeklyLessonsDone: weeklyUniqueLessons.size,
      weeklyGoalLessons: user.weeklyGoalLessons,
      weeklyMinutesDone: weeklyMinutes,
      weeklyGoalHours: user.weeklyGoalHours,
      weeklyActiveDays: weeklyActiveDays.size,
      personalRank: user.role === "STUDENT" ? higherRankCount + 1 : null,
      totalStudents,
    },
    today: {
      submittedToday,
      lessonsCount: todayLessonsCount,
      studyMinutes: todayMinutes,
      subjectsStudied: todaySubjects,
    },
    charts: {
      dailyActivity: dailyActivityChart,
      weeklyHours: weeklyHoursChart,
      monthlyCompletion: monthlyCompletionChart,
      subjectProgress,
      heatmap,
    },
    recentJournals: recentJournals.map((j) => ({
      id: j.id,
      studyDate: dbDateToDateKey(j.studyDate),
      totalStudyMinutes: j.totalStudyMinutes,
      submittedAt: j.submittedAt.toISOString(),
      lessons: j.lessons.map((jl) => ({
        id: jl.id,
        lessonId: jl.lessonId,
        title: jl.lesson.title,
        subjectName: jl.lesson.subject.name,
        learningStatus: jl.learningStatus,
      })),
    })),
    revisionQueue: pendingRevisions.map((r) => ({
      id: r.id,
      lessonId: r.lessonId,
      lessonTitle: r.lesson.title,
      subjectName: r.lesson.subject.name,
      scheduledDate: dbDateToDateKey(r.scheduledDate),
      isOverdue: dbDateToDateKey(r.scheduledDate) < todayKey,
      notes: r.notes,
    })),
    achievements: allAchievements.map((a) => {
      const unlocked = achievements.find((ua) => ua.achievementId === a.id);
      return {
        id: a.id,
        slug: a.slug,
        name: a.name,
        description: a.description,
        icon: a.icon,
        unlocked: Boolean(unlocked),
        awardedAt: unlocked?.awardedAt.toISOString() ?? null,
      };
    }),
  };
}
