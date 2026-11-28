import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import {
  dateKeyToDbDate,
  dbDateToDateKey,
  getDateKeyInTimezone,
  shiftDateKey,
} from "@/lib/time";
import { getLeaderboard } from "@/lib/leaderboard-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const exportFormat = searchParams.get("export");

  const settings = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });
  const timezone = settings?.timezone ?? "Asia/Kolkata";
  const todayKey = getDateKeyInTimezone(new Date(), timezone);
  const todayDbDate = dateKeyToDbDate(todayKey);
  const weekStartKey = shiftDateKey(todayKey, -6);

  const [
    students,
    todayJournals,
    weekJournals,
    totalMinutesAgg,
    totalLessonsCompleted,
    totalActiveLessons,
    subjectPopularityRaw,
    leaderboard,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { role: Role.STUDENT },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        isActive: true,
        totalXp: true,
        currentStreak: true,
        longestStreak: true,
        createdAt: true,
        _count: {
          select: {
            journals: true,
            lessonProgress: true,
          },
        },
      },
    }),
    prisma.studyJournal.findMany({
      where: { studyDate: todayDbDate },
      select: {
        userId: true,
        totalStudyMinutes: true,
        lessons: { select: { lessonId: true } },
      },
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
    prisma.studyJournal.aggregate({
      _sum: { totalStudyMinutes: true },
    }),
    prisma.studentLessonProgress.count(),
    prisma.lesson.count({
      where: { isActive: true, subject: { isActive: true } },
    }),
    prisma.subject.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: "asc" },
      select: {
        id: true,
        name: true,
        lessons: {
          where: { isActive: true },
          select: {
            id: true,
            _count: { select: { journalLessons: true } },
          },
        },
      },
    }),
    getLeaderboard({ period: "all-time" }),
  ]);

  const activeStudents = students.filter((s) => s.isActive);
  const submittedTodayIds = new Set(todayJournals.map((j) => j.userId));
  const notSubmittedToday = activeStudents
    .filter((s) => !submittedTodayIds.has(s.id))
    .map((s) => ({
      id: s.id,
      name: s.name,
      username: s.username,
      currentStreak: s.currentStreak,
    }));

  const totalStudyMinutes = totalMinutesAgg._sum.totalStudyMinutes ?? 0;
  const averageStudyHours =
    activeStudents.length > 0
      ? Number((totalStudyMinutes / 60 / activeStudents.length).toFixed(1))
      : 0;

  // Group-wide 7-day activity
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

  const weeklyActivity = Array.from(dayBuckets.entries()).map(([date, b]) => ({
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
  }));

  const subjectPopularity = subjectPopularityRaw.map((s) => ({
    subjectId: s.id,
    subjectName: s.name,
    totalLessons: s.lessons.length,
    totalStudyLogs: s.lessons.reduce((sum, l) => sum + l._count.journalLessons, 0),
  }));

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
        "Content-Disposition": `attachment; filename="studycircle-group-analytics-${todayKey}.csv"`,
      },
    });
  }

  return NextResponse.json({
    todayKey,
    summary: {
      totalStudents: students.length,
      activeStudents: activeStudents.length,
      todaySubmissionsCount: submittedTodayIds.size,
      notSubmittedCount: notSubmittedToday.length,
      totalLessonsCompleted,
      totalActiveLessons,
      averageStudyHours,
      totalGroupHours: Number((totalStudyMinutes / 60).toFixed(1)),
    },
    notSubmittedToday,
    weeklyActivity,
    subjectPopularity,
    leaderboard: leaderboard.entries,
  });
}
