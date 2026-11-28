import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { adminCreateUserSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      role: true,
      groupId: true,
      group: { select: { id: true, name: true, category: true } },
      isActive: true,
      totalXp: true,
      currentStreak: true,
      longestStreak: true,
      createdAt: true,
      _count: {
        select: {
          journals: true,
          lessonProgress: true,
          revisionTasks: true,
        },
      },
    },
  });

  const studyTotals = await prisma.studyJournal.groupBy({
    by: ["userId"],
    _sum: { totalStudyMinutes: true },
  });
  const minutesMap = new Map(
    studyTotals.map((t) => [t.userId, t._sum.totalStudyMinutes ?? 0])
  );

  return NextResponse.json({
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      username: u.username,
      role: u.role,
      groupId: u.groupId,
      groupName: u.group?.name ?? null,
      isActive: u.isActive,
      totalXp: u.totalXp,
      currentStreak: u.currentStreak,
      longestStreak: u.longestStreak,
      journalsCount: u._count.journals,
      lessonsStudied: u._count.lessonProgress,
      totalStudyMinutes: minutesMap.get(u.id) ?? 0,
      createdAt: u.createdAt.toISOString(),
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
    const parsed = adminCreateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user payload" },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: parsed.data.email }, { username: parsed.data.username }],
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Email or username already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const created = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        username: parsed.data.username,
        passwordHash,
        role: parsed.data.role,
        groupId: parsed.data.groupId || null,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: auth.user.id,
        action: "CREATE_USER",
        targetType: "User",
        targetId: created.id,
        details: { username: created.username, role: created.role },
      },
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    console.error("Admin create user error:", err);
    return NextResponse.json(
      { error: "Failed to create user" },
      { status: 500 }
    );
  }
}
