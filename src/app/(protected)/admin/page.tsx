import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getAdminOverviewData } from "@/lib/admin-overview-service";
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

  const [
    { settings, overview },
    groups,
    allUsers,
    studyTotals,
    invites,
    subjects,
    achievements,
    whatsappConfig,
    whatsappLogs,
    whatsappStatus,
  ] = await Promise.all([
    getAdminOverviewData(),
    prisma.studyGroup.findMany({
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { users: true, subjects: true } } },
    }),
    prisma.user.findMany({
      orderBy: [{ role: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        role: true,
        groupId: true,
        group: { select: { id: true, name: true } },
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
      include: { group: { select: { id: true, name: true } } },
    }),
    prisma.subject.findMany({
      orderBy: { displayOrder: "asc" },
      include: {
        group: { select: { id: true, name: true } },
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
  ]);

  const minutesMap = new Map(
    studyTotals.map((t) => [t.userId, t._sum.totalStudyMinutes ?? 0])
  );

  return (
    <AdminConsoleClient
      overview={overview}
      groups={groups.map((g) => ({
        id: g.id,
        name: g.name,
        slug: g.slug,
        category: g.category,
        description: g.description,
        whatsappGroupId: g.whatsappGroupId,
        isActive: g.isActive,
        usersCount: g._count.users,
        subjectsCount: g._count.subjects,
        createdAt: g.createdAt.toISOString(),
      }))}
      users={allUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        username: u.username,
        role: u.role,
        groupId: u.groupId,
        groupName: u.group?.name ?? null,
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
        groupId: i.groupId,
        groupName: i.group?.name ?? null,
        maxUses: i.maxUses,
        usageCount: i.usageCount,
        isActive: i.isActive,
        expiresAt: i.expiresAt?.toISOString() ?? null,
        createdAt: i.createdAt.toISOString(),
      }))}
      curriculum={subjects.map((s) => ({
        id: s.id,
        groupId: s.groupId,
        groupName: s.group?.name ?? null,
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
