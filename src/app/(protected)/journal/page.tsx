import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { dbDateToDateKey } from "@/lib/time";
import {
  JournalHistoryClient,
  JournalItem,
} from "@/components/journal/journal-history-client";

export const dynamic = "force-dynamic";

export default async function JournalHistoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/journal");

  const subjectWhere =
    user.role === "STUDENT" && user.groupId
      ? { OR: [{ groupId: user.groupId }, { groupId: null }] }
      : undefined;

  const [settings, subjects, journals] = await Promise.all([
    prisma.systemSettings.findUnique({ where: { id: "default" } }),
    prisma.subject.findMany({
      where: subjectWhere,
      orderBy: { displayOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.studyJournal.findMany({
      where: { userId: user.id },
      orderBy: [{ studyDate: "desc" }, { submittedAt: "desc" }],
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
                subject: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  const editWindowHours = settings?.editWindowHours ?? 24;
  const now = Date.now();

  const items: JournalItem[] = journals.map((j) => ({
    id: j.id,
    studyDate: dbDateToDateKey(j.studyDate),
    totalStudyMinutes: j.totalStudyMinutes,
    sessionNotes: j.sessionNotes,
    understoodNotes: j.understoodNotes,
    difficultNotes: j.difficultNotes,
    revisionNotes: j.revisionNotes,
    additionalNotes: j.additionalNotes,
    countsForStreak: j.countsForStreak,
    submittedAt: j.submittedAt.toISOString(),
    canEdit: (now - j.submittedAt.getTime()) / (1000 * 60 * 60) <= editWindowHours,
    attachments: j.attachments,
    lessons: j.lessons.map((jl) => ({
      id: jl.id,
      lessonId: jl.lessonId,
      title: jl.lesson.title,
      subjectId: jl.lesson.subject.id,
      subjectName: jl.lesson.subject.name,
      learningStatus: jl.learningStatus,
    })),
  }));

  return (
    <JournalHistoryClient
      initialJournals={items}
      subjects={subjects}
      studentName={user.name}
    />
  );
}
