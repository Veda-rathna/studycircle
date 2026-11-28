import { NextResponse } from "next/server";
import { LearningStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { createJournalSchema } from "@/lib/validations";
import { createStudyJournal, JournalServiceError } from "@/lib/journal-service";
import { dateKeyToDbDate, dbDateToDateKey } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim() || "";
  const subjectId = searchParams.get("subjectId")?.trim() || "";
  const status = searchParams.get("status")?.trim() || "";
  const dateFrom = searchParams.get("dateFrom")?.trim() || "";
  const dateTo = searchParams.get("dateTo")?.trim() || "";

  const settings = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });
  const editWindowHours = settings?.editWindowHours ?? 24;

  const where: Prisma.StudyJournalWhereInput = {
    userId: auth.user.id,
  };

  if (dateFrom || dateTo) {
    where.studyDate = {};
    if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
      where.studyDate.gte = dateKeyToDbDate(dateFrom);
    }
    if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
      where.studyDate.lte = dateKeyToDbDate(dateTo);
    }
  }

  if (subjectId || (status && status in LearningStatus)) {
    where.lessons = {
      some: {
        ...(status && status in LearningStatus
          ? { learningStatus: status as LearningStatus }
          : {}),
        ...(subjectId ? { lesson: { subjectId } } : {}),
      },
    };
  }

  if (search) {
    where.OR = [
      { understoodNotes: { contains: search } },
      { difficultNotes: { contains: search } },
      { revisionNotes: { contains: search } },
      { additionalNotes: { contains: search } },
      { sessionNotes: { contains: search } },
      {
        lessons: {
          some: {
            lesson: {
              title: { contains: search },
            },
          },
        },
      },
    ];
  }

  const journals = await prisma.studyJournal.findMany({
    where,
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
              subjectId: true,
              isActive: true,
              subject: {
                select: { id: true, name: true },
              },
            },
          },
        },
      },
    },
  });

  const now = Date.now();
  const data = journals.map((j) => {
    const ageHours = (now - j.submittedAt.getTime()) / (1000 * 60 * 60);
    return {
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
      updatedAt: j.updatedAt.toISOString(),
      canEdit: ageHours <= editWindowHours,
      attachments: j.attachments,
      lessons: j.lessons.map((jl) => ({
        id: jl.id,
        lessonId: jl.lessonId,
        title: jl.lesson.title,
        subjectId: jl.lesson.subject.id,
        subjectName: jl.lesson.subject.name,
        learningStatus: jl.learningStatus,
      })),
    };
  });

  return NextResponse.json({ journals: data, editWindowHours });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = createJournalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid journal data" },
        { status: 400 }
      );
    }

    const result = await createStudyJournal({
      userId: auth.user.id,
      ...parsed.data,
    });

    return NextResponse.json(
      {
        journal: {
          id: result.journal.id,
          studyDate: dbDateToDateKey(result.journal.studyDate),
          totalStudyMinutes: result.journal.totalStudyMinutes,
          submittedAt: result.journal.submittedAt.toISOString(),
        },
        xpEarned: result.xpEarned,
        totalXp: result.totalXp,
        currentStreak: result.currentStreak,
        longestStreak: result.longestStreak,
        newlyUnlockedAchievements: result.newlyUnlockedAchievements,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof JournalServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Create journal error:", err);
    return NextResponse.json(
      { error: "Failed to save study journal." },
      { status: 500 }
    );
  }
}
