import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { dbDateToDateKey, getDateKeyInTimezone } from "@/lib/time";
import { RevisionsClient } from "@/components/revisions/revisions-client";

export const dynamic = "force-dynamic";

export default async function RevisionsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/revisions");

  const subjectWhere =
    user.role === "STUDENT" && user.groupId
      ? { isActive: true, OR: [{ groupId: user.groupId }, { groupId: null }] }
      : { isActive: true };

  const [settings, subjects, tasks] = await Promise.all([
    prisma.systemSettings.findUnique({ where: { id: "default" } }),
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
    prisma.revisionTask.findMany({
      where: { userId: user.id },
      orderBy: [{ status: "asc" }, { scheduledDate: "asc" }],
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
  ]);

  const todayKey = getDateKeyInTimezone(
    new Date(),
    settings?.timezone ?? "Asia/Kolkata"
  );

  return (
    <RevisionsClient
      todayKey={todayKey}
      subjects={subjects.map((s) => ({
        id: s.id,
        name: s.name,
        lessons: s.lessons,
      }))}
      initialRevisions={tasks.map((t) => {
        const scheduledDate = dbDateToDateKey(t.scheduledDate);
        return {
          id: t.id,
          lessonId: t.lessonId,
          lessonTitle: t.lesson.title,
          subjectId: t.lesson.subject.id,
          subjectName: t.lesson.subject.name,
          notes: t.notes,
          scheduledDate,
          status: t.status,
          isOverdue: t.status === "PENDING" && scheduledDate < todayKey,
          completedAt: t.completedAt?.toISOString() ?? null,
        };
      })}
    />
  );
}
