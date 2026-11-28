import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { adminUpdateUserSchema } from "@/lib/validations";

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

  try {
    const body = await request.json();
    const parsed = adminUpdateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user update" },
        { status: 400 }
      );
    }

    // Prevent admin from accidentally deactivating themselves
    if (id === auth.user.id && parsed.data.isActive === false) {
      return NextResponse.json(
        { error: "You cannot deactivate your own active admin account." },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
    if (parsed.data.email !== undefined) updateData.email = parsed.data.email;
    if (parsed.data.role !== undefined) updateData.role = parsed.data.role;
    if (parsed.data.groupId !== undefined) updateData.groupId = parsed.data.groupId || null;
    if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;
    if (parsed.data.resetPassword) {
      updateData.passwordHash = await bcrypt.hash(parsed.data.resetPassword, 12);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        role: true,
        isActive: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: auth.user.id,
        action: "UPDATE_USER",
        targetType: "User",
        targetId: updated.id,
        details: {
          updatedFields: Object.keys(updateData).filter((k) => k !== "passwordHash"),
          passwordReset: Boolean(parsed.data.resetPassword),
        },
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("Admin update user error:", err);
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    );
  }
}
