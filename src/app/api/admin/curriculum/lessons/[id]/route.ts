import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json();

  const updateData: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim().length >= 1) {
    updateData.title = body.title.trim();
  }
  if (typeof body.isActive === "boolean") {
    updateData.isActive = body.isActive;
  }
  if (typeof body.displayOrder === "number") {
    updateData.displayOrder = body.displayOrder;
  }
  if (typeof body.subjectId === "string" && body.subjectId.trim()) {
    const targetSubject = await prisma.subject.findUnique({
      where: { id: body.subjectId },
    });
    if (!targetSubject) {
      return NextResponse.json(
        { error: "Target subject not found" },
        { status: 404 }
      );
    }
    updateData.subjectId = body.subjectId;
  }

  const lesson = await prisma.lesson.update({
    where: { id },
    data: updateData,
  });

  return NextResponse.json({ lesson });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  const [journalCount, progressCount, revisionCount] = await Promise.all([
    prisma.journalLesson.count({ where: { lessonId: id } }),
    prisma.studentLessonProgress.count({ where: { lessonId: id } }),
    prisma.revisionTask.count({ where: { lessonId: id } }),
  ]);

  if (journalCount > 0 || progressCount > 0 || revisionCount > 0) {
    return NextResponse.json(
      {
        error:
          "This lesson has historical study logs or revision tasks. Archive it instead of deleting so student history stays intact.",
      },
      { status: 400 }
    );
  }

  await prisma.lesson.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
