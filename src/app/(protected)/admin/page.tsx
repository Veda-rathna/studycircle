import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  dateKeyToDbDate,
  dbDateToDateKey,
  getDateKeyInTimezone,
  shiftDateKey,
} from "@/lib/time";
import { getLeaderboard } from "@/lib/leaderboard-service";
import { AdminConsoleClient } from "@/components/admin/admin-console-client";

export const dynamic = "force-dynamic";

async function fetchBotStatus() {
  const botUrl = process.env.WHATSAPP_BOT_URL || "http://localhost:3001";
  const secret = process.env.BOT_API_SECRET || "";
  try {
    const res = await fetch(`${botUrl}/status`, {
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (res.ok) return await res.json();
  } catch {
    // Bot container may not be running locally
  }
  return {
    connected: false,
    state: "offline",
    qrDataUrl: null,
    phoneNumber: null,
    groups: [],
    error: "WhatsApp bot service is currently offline or unreachable.",
  };
}

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/admin");
  if (user.role !== Role.ADMIN) redirect("/dashboard");

  const settings = await prisma.systemSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });

  const timezone = settings.timezone || "Asia/Kolkata";
  const todayKey = getDateKeyInTimezone(new Date(), timezone);
  const todayDbDate = dateKeyToDbDate(todayKey);
  const weekStartKey = shiftDateKey(todayKey, -6);

  const [
    allUsers,
    studyTotals,
    invites,
    subjects,
    achievements,
    whatsappConfig,
    whatsappLogs,
    whatsappStatus,
    todayJournals,
    weekJournals,
    totalMinutesAgg,
    totalLessonsCompleted,
    leaderboard,
  ] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ role: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        role: true,
        isActive: true,
        totalXp: true,
        currentStreak: true,
        longestStreak: true,
        createdAt: true,
        _count: { select: { journals: true, lessonProgress: true } },
      },
    }),
    prisma.studyJournal.groupBy({
      by: ["userId"],
      _sum: { totalStudyMinutes: true },
    }),
    prisma.invitationCode.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.subject.findMany({
      orderBy: { displayOrder: "asc" },
      include: {
        lessons: {
          orderBy: { displayOrder: "asc" },
          include: {
            _count: {
              select: {
                journalLessons: true,
                studentProgress: true,
                revisionTasks: true,
              },
            },
          },
        },
      },
    }),
    prisma.achievement.findMany({
      orderBy: { criteriaValue: "asc" },
      include: { _count: { select: { users: true } } },
    }),
    prisma.whatsAppConfiguration.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        appBaseUrl: process.env.APP_BASE_URL || "http://localhost:3000",
      },
    }),
    prisma.whatsAppMessageLog.findMany({
      orderBy: { sentAt: "desc" },
      take: 30,
    }),
    fetchBotStatus(),
    prisma.studyJournal.findMany({
      where: { studyDate: todayDbDate },
      select: { userId: true },
    }),
    prisma.studyJournal.findMany({
      where: { studyDate: { gte: dateKeyToDbDate(weekStartKey) } },
      select: {
        userId: true,
        studyDate: true,
        totalStudyMinutes: true,
        lessons: { select: { lessonId: true } },
      },
    }),
    prisma.studyJournal.aggregate({ _sum: { totalStudyMinutes: true } }),
    prisma.studentLessonProgress.count(),
    getLeaderboard({ period: "all-time" }),
  ]);

  const minutesMap = new Map(
    studyTotals.map((t) => [t.userId, t._sum.totalStudyMinutes ?? 0])
  );
  const studentsOnly = allUsers.filter((u) => u.role === Role.STUDENT);
  const activeStudents = studentsOnly.filter((u) => u.isActive);
  const submittedIds = new Set(todayJournals.map((j) => j.userId));
  const notSubmittedToday = activeStudents
    .filter((s) => !submittedIds.has(s.id))
    .map((s) => ({
      id: s.id,
      name: s.name,
      username: s.username,
      currentStreak: s.currentStreak,
    }));

  const dayBuckets = new Map<
    string,
    { submissions: number; users: Set<string>; minutes: number; lessons: number }
  >();
  for (let i = 6; i >= 0; i--) {
    const k = shiftDateKey(todayKey, -i);
    dayBuckets.set(k, { submissions: 0, users: new Set(), minutes: 0, lessons: 0 });
  }
  for (const j of weekJournals) {
    const k = dbDateToDateKey(j.studyDate);
    const b = dayBuckets.get(k);
    if (b) {
      b.submissions += 1;
      b.users.add(j.userId);
      b.minutes += j.totalStudyMinutes;
      b.lessons += j.lessons.length;
    }
  }

  const totalActiveLessons = subjects
    .filter((s) => s.isActive)
    .reduce((sum, s) => sum + s.lessons.filter((l) => l.isActive).length, 0);

  const totalStudyMinutes = totalMinutesAgg._sum.totalStudyMinutes ?? 0;

  return (
    <AdminConsoleClient
      overview={{
        todayKey,
        summary: {
          totalStudents: studentsOnly.length,
          activeStudents: activeStudents.length,
          todaySubmissionsCount: submittedIds.size,
          notSubmittedCount: notSubmittedToday.length,
          totalLessonsCompleted,
          totalActiveLessons,
          averageStudyHours:
            activeStudents.length > 0
              ? Number((totalStudyMinutes / 60 / activeStudents.length).toFixed(1))
              : 0,
          totalGroupHours: Number((totalStudyMinutes / 60).toFixed(1)),
        },
        notSubmittedToday,
        weeklyActivity: Array.from(dayBuckets.entries()).map(([date, b]) => ({
          date: date.slice(5),
          fullDate: date,
          activeStudents: b.users.size,
          submissions: b.submissions,
          hours: Number((b.minutes / 60).toFixed(1)),
          lessonsLogged: b.lessons,
          submissionRate:
            activeStudents.length > 0
              ? Math.round((b.users.size / activeStudents.length) * 100)
              : 0,
        })),
        subjectPopularity: subjects
          .filter((s) => s.isActive)
          .map((s) => ({
            subjectId: s.id,
            subjectName: s.name,
            totalLessons: s.lessons.filter((l) => l.isActive).length,
            totalStudyLogs: s.lessons.reduce(
              (sum, l) => sum + l._count.journalLessons,
              0
            ),
          })),
        leaderboard: leaderboard.entries,
      }}
      users={allUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        username: u.username,
        role: u.role,
        isActive: u.isActive,
        totalXp: u.totalXp,
        currentStreak: u.currentStreak,
        longestStreak: u.longestStreak,
        journalsCount: u._count.journals,
        lessonsStudied: u._count.lessonProgress,
        totalStudyMinutes: minutesMap.get(u.id) ?? 0,
        createdAt: u.createdAt.toISOString(),
      }))}
      invites={invites.map((i) => ({
        id: i.id,
        code: i.code,
        role: i.role,
        maxUses: i.maxUses,
        usageCount: i.usageCount,
        isActive: i.isActive,
        expiresAt: i.expiresAt?.toISOString() ?? null,
        createdAt: i.createdAt.toISOString(),
      }))}
      curriculum={subjects.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        displayOrder: s.displayOrder,
        isActive: s.isActive,
        lessons: s.lessons.map((l) => ({
          id: l.id,
          subjectId: l.subjectId,
          title: l.title,
          displayOrder: l.displayOrder,
          isActive: l.isActive,
          usageCount:
            l._count.journalLessons +
            l._count.studentProgress +
            l._count.revisionTasks,
        })),
      }))}
      settings={{
        courseName: settings.courseName,
        timezone: settings.timezone,
        dailyCutoffHour: settings.dailyCutoffHour,
        dailyCutoffMinute: settings.dailyCutoffMinute,
        allowBackdating: settings.allowBackdating,
        editWindowHours: settings.editWindowHours,
        leaderboardMetric: settings.leaderboardMetric,
        xpDailySubmission: settings.xpDailySubmission,
        xpNewLesson: settings.xpNewLesson,
        xpMeaningfulReflection: settings.xpMeaningfulReflection,
        xpRevisionCompleted: settings.xpRevisionCompleted,
        xpStreak7Bonus: settings.xpStreak7Bonus,
        xpStreak30Bonus: settings.xpStreak30Bonus,
        minReflectionLength: settings.minReflectionLength,
        weeklyReportDay: settings.weeklyReportDay,
      }}
      achievements={achievements.map((a) => ({
        id: a.id,
        name: a.name,
        description: a.description,
        criteriaType: a.criteriaType,
        criteriaValue: a.criteriaValue,
        unlockedCount: a._count.users,
      }))}
      whatsappConfig={{
        groupId: whatsappConfig.groupId,
        groupName: whatsappConfig.groupName,
        reminderTime: whatsappConfig.reminderTime,
        followupTime: whatsappConfig.followupTime,
        summaryTime: whatsappConfig.summaryTime,
        isEnabled: whatsappConfig.isEnabled,
        sendSummary: whatsappConfig.sendSummary,
        appBaseUrl: whatsappConfig.appBaseUrl,
      }}
      whatsappStatus={whatsappStatus}
      whatsappLogs={whatsappLogs.map((l) => ({
        id: l.id,
        messageType: l.messageType,
        recipientGroup: l.recipientGroup,
        status: l.status,
        sentAt: l.sentAt.toISOString(),
        errorMessage: l.errorMessage,
      }))}
    />
  );
}
