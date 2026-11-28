import { NextResponse } from "next/server";
import { RevisionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { createRevisionSchema } from "@/lib/validations";
import { dateKeyToDbDate, dbDateToDateKey, getDateKeyInTimezone } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const subjectId = searchParams.get("subjectId")?.trim() || "";
  const statusParam = searchParams.get("status")?.trim() || "";

  const settings = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });
  const todayKey = getDateKeyInTimezone(
    new Date(),
    settings?.timezone ?? "Asia/Kolkata"
  );

  const tasks = await prisma.revisionTask.findMany({
    where: {
      userId: auth.user.id,
      ...(statusParam && statusParam in RevisionStatus
        ? { status: statusParam as RevisionStatus }
        : {}),
      ...(subjectId ? { lesson: { subjectId } } : {}),
    },
    orderBy: [{ status: "asc" }, { scheduledDate: "asc" }],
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
  });

  return NextResponse.json({
    todayKey,
    revisions: tasks.map((t) => {
      const scheduledKey = dbDateToDateKey(t.scheduledDate);
      return {
        id: t.id,
        lessonId: t.lessonId,
        lessonTitle: t.lesson.title,
        subjectId: t.lesson.subject.id,
        subjectName: t.lesson.subject.name,
        notes: t.notes,
        scheduledDate: scheduledKey,
        status: t.status,
        isOverdue: t.status === RevisionStatus.PENDING && scheduledKey < todayKey,
        completedAt: t.completedAt?.toISOString() ?? null,
        createdAt: t.createdAt.toISOString(),
      };
    }),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = createRevisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid revision task" },
        { status: 400 }
      );
    }

    const lesson = await prisma.lesson.findFirst({
      where: { id: parsed.data.lessonId, isActive: true, subject: { isActive: true } },
      include: { subject: { select: { id: true, name: true } } },
    });

    if (!lesson) {
      return NextResponse.json(
        { error: "Selected lesson not found or archived." },
        { status: 404 }
      );
    }

    const created = await prisma.revisionTask.create({
      data: {
        userId: auth.user.id,
        lessonId: lesson.id,
        scheduledDate: dateKeyToDbDate(parsed.data.scheduledDate),
        notes: parsed.data.notes?.trim() || null,
        status: RevisionStatus.PENDING,
      },
      include: {
        lesson: {
          select: {
            id: true,
            title: true,
            subject: { select: { id: true, name: true } },
          },
        },
      },
    });

    return NextResponse.json(
      {
        revision: {
          id: created.id,
          lessonId: created.lessonId,
          lessonTitle: created.lesson.title,
          subjectId: created.lesson.subject.id,
          subjectName: created.lesson.subject.name,
          scheduledDate: dbDateToDateKey(created.scheduledDate),
          notes: created.notes,
          status: created.status,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create revision error:", err);
    return NextResponse.json(
      { error: "Failed to create revision task" },
      { status: 500 }
    );
  }
}
