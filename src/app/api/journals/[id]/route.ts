import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { updateJournalSchema } from "@/lib/validations";
import { JournalServiceError, updateStudyJournal } from "@/lib/journal-service";
import { dbDateToDateKey } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  const journal = await prisma.studyJournal.findUnique({
    where: { id },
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
              subject: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });

  if (!journal) {
    return NextResponse.json({ error: "Journal entry not found" }, { status: 404 });
  }

  // Strictly enforce privacy: students can NEVER read another student's journal entry
  if (journal.userId !== auth.user.id) {
    return NextResponse.json(
      { error: "Forbidden: You cannot access another student's private journal." },
      { status: 403 }
    );
  }

  const settings = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });
  const editWindowHours = settings?.editWindowHours ?? 24;
  const ageHours = (Date.now() - journal.submittedAt.getTime()) / (1000 * 60 * 60);

  return NextResponse.json({
    journal: {
      id: journal.id,
      studyDate: dbDateToDateKey(journal.studyDate),
      totalStudyMinutes: journal.totalStudyMinutes,
      sessionNotes: journal.sessionNotes,
      understoodNotes: journal.understoodNotes,
      difficultNotes: journal.difficultNotes,
      revisionNotes: journal.revisionNotes,
      additionalNotes: journal.additionalNotes,
      submittedAt: journal.submittedAt.toISOString(),
      canEdit: ageHours <= editWindowHours,
      attachments: journal.attachments,
      lessons: journal.lessons.map((jl) => ({
        lessonId: jl.lessonId,
        title: jl.lesson.title,
        subjectId: jl.lesson.subject.id,
        subjectName: jl.lesson.subject.name,
        learningStatus: jl.learningStatus,
      })),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = updateJournalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const updated = await updateStudyJournal({
      journalId: id,
      userId: auth.user.id,
      ...parsed.data,
    });

    return NextResponse.json({
      journal: {
        id: updated.id,
        studyDate: dbDateToDateKey(updated.studyDate),
        totalStudyMinutes: updated.totalStudyMinutes,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    if (err instanceof JournalServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Update journal error:", err);
    return NextResponse.json(
      { error: "Failed to update journal entry." },
      { status: 500 }
    );
  }
}
