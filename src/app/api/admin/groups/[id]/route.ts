import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { studyGroupSchema } from "@/lib/validations";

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
  const parsed = studyGroupSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid group update" },
      { status: 400 }
    );
  }

  const updated = await prisma.studyGroup.update({
    where: { id },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.category !== undefined ? { category: parsed.data.category } : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description?.trim() || null }
        : {}),
      ...(parsed.data.whatsappGroupId !== undefined
        ? { whatsappGroupId: parsed.data.whatsappGroupId?.trim() || null }
        : {}),
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
    },
  });

  return NextResponse.json({ group: updated });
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
  const counts = await prisma.studyGroup.findUnique({
    where: { id },
    select: {
      _count: { select: { users: true, subjects: true } },
    },
  });

  if (!counts) {
    return NextResponse.json({ error: "Group not found" }, { status: 404 });
  }
  if (counts._count.users > 0 || counts._count.subjects > 0) {
    return NextResponse.json(
      {
        error:
          "Group still has assigned members or subjects. Reassign them or archive the group instead.",
      },
      { status: 400 }
    );
  }

  await prisma.studyGroup.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
