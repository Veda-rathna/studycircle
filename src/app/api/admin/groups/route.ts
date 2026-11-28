import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { studyGroupSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

function slugifyGroupName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "group"
  );
}

export async function GET() {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const groups = await prisma.studyGroup.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      _count: {
        select: { users: true, subjects: true },
      },
    },
  });

  return NextResponse.json({
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      slug: g.slug,
      category: g.category,
      description: g.description,
      whatsappGroupId: g.whatsappGroupId,
      isActive: g.isActive,
      usersCount: g._count.users,
      subjectsCount: g._count.subjects,
      createdAt: g.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = studyGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid study group data" },
        { status: 400 }
      );
    }

    const baseSlug = slugifyGroupName(parsed.data.name);
    const existing = await prisma.studyGroup.findUnique({ where: { slug: baseSlug } });
    const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const group = await prisma.studyGroup.create({
      data: {
        name: parsed.data.name,
        slug,
        category: parsed.data.category,
        description: parsed.data.description?.trim() || null,
        whatsappGroupId: parsed.data.whatsappGroupId?.trim() || null,
        isActive: parsed.data.isActive ?? true,
      },
    });

    return NextResponse.json({ group }, { status: 201 });
  } catch (err) {
    console.error("Create study group error:", err);
    return NextResponse.json(
      { error: "Failed to create study group" },
      { status: 500 }
    );
  }
}
