import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { dbDateToDateKey, getDateKeyInTimezone } from "@/lib/time";
import {
  DailyLoggerClient,
  EditableJournal,
  LearningStatusType,
} from "@/components/journal/daily-logger-client";

export const dynamic = "force-dynamic";

export default async function DailyLogPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/daily-log");

  const params = await searchParams;
  const editId = params.edit;

  const subjectWhere =
    user.role === "STUDENT" && user.groupId
      ? { isActive: true, OR: [{ groupId: user.groupId }, { groupId: null }] }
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
        },
      },
    }),
    prisma.studentLessonProgress.findMany({
      where: { userId: user.id },
      select: { lessonId: true, latestStatus: true, timesStudied: true },
    }),
  ]);

  let editJournal: EditableJournal | null = null;
  if (editId) {
    const found = await prisma.studyJournal.findUnique({
      where: { id: editId },
      include: {
        attachments: {
          select: { id: true, fileName: true, mimeType: true, sizeBytes: true },
          orderBy: { createdAt: "asc" },
        },
        lessons: {
          include: {
            lesson: {
              select: {
                id: true,
                title: true,
                subjectId: true,
                subject: { select: { name: true } },
              },
            },
          },
        },
      },
    });
    const editWindowHours = settings?.editWindowHours ?? 24;
    if (
      found &&
      found.userId === user.id &&
      (Date.now() - found.submittedAt.getTime()) / (1000 * 60 * 60) <= editWindowHours
    ) {
      editJournal = {
        id: found.id,
        studyDate: dbDateToDateKey(found.studyDate),
        totalStudyMinutes: found.totalStudyMinutes,
        sessionNotes: found.sessionNotes,
        understoodNotes: found.understoodNotes,
        difficultNotes: found.difficultNotes,
        revisionNotes: found.revisionNotes,
        additionalNotes: found.additionalNotes,
        attachments: found.attachments,
        lessons: found.lessons.map((jl) => ({
          lessonId: jl.lessonId,
          title: jl.lesson.title,
          subjectId: jl.lesson.subjectId,
          subjectName: jl.lesson.subject.name,
          learningStatus: jl.learningStatus as LearningStatusType,
        })),
      };
    }
  }

  const timezone = settings?.timezone ?? "Asia/Kolkata";
  const todayKey = getDateKeyInTimezone(new Date(), timezone);
  const progressMap = new Map(progress.map((p) => [p.lessonId, p]));

  const formattedSubjects = subjects.map((s) => {
    const lessons = s.lessons.map((l) => {
      const p = progressMap.get(l.id);
      return {
        id: l.id,
        subjectId: l.subjectId,
        title: l.title,
        displayOrder: l.displayOrder,
        progress: p
          ? {
              latestStatus: p.latestStatus as LearningStatusType,
              timesStudied: p.timesStudied,
            }
          : null,
      };
    });
    return {
      id: s.id,
      name: s.name,
      description: s.description,
      totalLessons: lessons.length,
      completedLessons: lessons.filter((l) => l.progress !== null).length,
      lessons,
    };
  });

  return (
    <DailyLoggerClient
      todayKey={todayKey}
      timezone={timezone}
      allowBackdating={settings?.allowBackdating ?? false}
      courseName={settings?.courseName ?? "Arise Recorded Lectures"}
      subjects={formattedSubjects}
      editJournal={editJournal}
    />
  );
}
