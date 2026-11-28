import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { systemSettingsSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [settings, achievements] = await Promise.all([
    prisma.systemSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    }),
    prisma.achievement.findMany({
      orderBy: { criteriaValue: "asc" },
      include: {
        _count: { select: { users: true } },
      },
    }),
  ]);

  return NextResponse.json({
    settings,
    achievements: achievements.map((a) => ({
      ...a,
      unlockedCount: a._count.users,
    })),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = systemSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
        { status: 400 }
      );
    }

    const updated = await prisma.systemSettings.upsert({
      where: { id: "default" },
      update: parsed.data,
      create: { id: "default", ...parsed.data },
    });

    await prisma.auditLog.create({
      data: {
        actorId: auth.user.id,
        action: "UPDATE_SYSTEM_SETTINGS",
        targetType: "SystemSettings",
        targetId: "default",
        details: parsed.data,
      },
    });

    return NextResponse.json({ settings: updated });
  } catch (err) {
    console.error("Update settings error:", err);
    return NextResponse.json(
      { error: "Failed to save system settings" },
      { status: 500 }
    );
  }
}
