import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { changePasswordSchema, updateProfileSchema } from "@/lib/validations";

import { dateKeyToDbDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const xpTransactions = await prisma.xPTransaction.findMany({
    where: { userId: auth.user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    user: auth.user,
    xpTransactions: xpTransactions.map((t) => ({
      id: t.id,
      points: t.points,
      transactionType: t.transactionType,
      description: t.description,
      createdAt: t.createdAt.toISOString(),
    })),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid profile data" },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: {
        name: parsed.data.name,
        bio: parsed.data.bio?.trim() || null,
        avatar: parsed.data.avatar ?? null,
        examName: parsed.data.examName?.trim() || null,
        examDate: parsed.data.examDate
          ? dateKeyToDbDate(parsed.data.examDate)
          : null,
        weeklyGoalLessons: parsed.data.weeklyGoalLessons,
        weeklyGoalHours: parsed.data.weeklyGoalHours,
      },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        bio: true,
        avatar: true,
        examName: true,
        examDate: true,
        weeklyGoalLessons: true,
        weeklyGoalHours: true,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("Profile update error:", err);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid password payload" },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, passwordHash: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const matches = await bcrypt.compare(
      parsed.data.currentPassword,
      dbUser.passwordHash
    );
    if (!matches) {
      return NextResponse.json(
        { error: "Current password is incorrect" },
        { status: 400 }
      );
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await prisma.user.update({
      where: { id: auth.user.id },
      data: { passwordHash: newHash },
    });

    return NextResponse.json({ updated: true });
  } catch (err) {
    console.error("Password change error:", err);
    return NextResponse.json(
      { error: "Failed to change password" },
      { status: 500 }
    );
  }
}
