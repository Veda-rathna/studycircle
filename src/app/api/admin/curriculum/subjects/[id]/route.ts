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
  if (typeof body.name === "string" && body.name.trim().length >= 2) {
    updateData.name = body.name.trim();
  }
  if (typeof body.description === "string") {
    updateData.description = body.description.trim() || null;
  }
  if (typeof body.isActive === "boolean") {
    updateData.isActive = body.isActive;
  }
  if (typeof body.displayOrder === "number") {
    updateData.displayOrder = body.displayOrder;
  }
  if (body.groupId !== undefined) {
    updateData.groupId = typeof body.groupId === "string" && body.groupId.trim() ? body.groupId.trim() : null;
  }

  const subject = await prisma.subject.update({
    where: { id },
    data: updateData,
  });

  return NextResponse.json({ subject });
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

  const lessonCount = await prisma.lesson.count({ where: { subjectId: id } });
  if (lessonCount > 0) {
    return NextResponse.json(
      {
        error:
          "Cannot delete subject that still contains lessons. Archive it instead to preserve historical records.",
      },
      { status: 400 }
    );
  }

  await prisma.subject.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
