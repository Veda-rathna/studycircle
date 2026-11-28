import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const subjectWhere =
    auth.user.role === "STUDENT" && auth.user.groupId
      ? {
          isActive: true,
          OR: [{ groupId: auth.user.groupId }, { groupId: null }],
        }
      : { isActive: true };

  const [settings, subjects, progress] = await Promise.all([
    prisma.systemSettings.findUnique({ where: { id: "default" } }),
    prisma.subject.findMany({
      where: subjectWhere,
      orderBy: { displayOrder: "asc" },
      include: {
        lessons: {
          where: { isActive: true },
          orderBy: { displayOrder: "asc" },
          select: {
            id: true,
            subjectId: true,
            title: true,
            displayOrder: true,
          },
        },
      },
    }),
    prisma.studentLessonProgress.findMany({
      where: { userId: auth.user.id },
      select: {
        lessonId: true,
        latestStatus: true,
        timesStudied: true,
        lastStudiedAt: true,
      },
    }),
  ]);

  const progressMap = new Map(progress.map((p) => [p.lessonId, p]));

  const payload = subjects.map((subject) => {
    const lessons = subject.lessons.map((lesson) => {
      const p = progressMap.get(lesson.id);
      return {
        id: lesson.id,
        subjectId: lesson.subjectId,
        title: lesson.title,
        displayOrder: lesson.displayOrder,
        progress: p
          ? {
              latestStatus: p.latestStatus,
              timesStudied: p.timesStudied,
              lastStudiedAt: p.lastStudiedAt.toISOString(),
            }
          : null,
      };
    });

    const completedCount = lessons.filter((l) => l.progress !== null).length;

    return {
      id: subject.id,
      name: subject.name,
      description: subject.description,
      displayOrder: subject.displayOrder,
      totalLessons: lessons.length,
      completedLessons: completedCount,
      lessons,
    };
  });

  return NextResponse.json({
    courseName: settings?.courseName ?? "Arise Recorded Lectures",
    subjects: payload,
  });
}
