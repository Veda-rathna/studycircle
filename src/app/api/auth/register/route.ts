import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { registerWithInviteSchema } from "@/lib/validations";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = registerWithInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { code, name, username, email, password } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 12);

    const createdUser = await prisma.$transaction(async (tx) => {
      const invite = await tx.invitationCode.findUnique({
        where: { code: code.trim() },
      });

      if (!invite || !invite.isActive) {
        throw new Error("INVALID_INVITE");
      }
      if (invite.expiresAt && invite.expiresAt < new Date()) {
        throw new Error("EXPIRED_INVITE");
      }
      if (invite.usageCount >= invite.maxUses) {
        throw new Error("USED_INVITE");
      }

      const existingUser = await tx.user.findFirst({
        where: {
          OR: [{ email }, { username }],
        },
      });
      if (existingUser) {
        throw new Error("DUPLICATE_USER");
      }

      const user = await tx.user.create({
        data: {
          name,
          email,
          username,
          passwordHash,
          role: invite.role,
          groupId: invite.groupId,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          username: true,
          role: true,
          groupId: true,
        },
      });

      await tx.invitationCode.update({
        where: { id: invite.id },
        data: {
          usageCount: { increment: 1 },
          isActive: invite.usageCount + 1 < invite.maxUses,
        },
      });

      return user;
    });

    return NextResponse.json({ user: createdUser }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "INVALID_INVITE") {
      return NextResponse.json({ error: "Invalid invitation code." }, { status: 400 });
    }
    if (message === "EXPIRED_INVITE") {
      return NextResponse.json({ error: "Invitation code has expired." }, { status: 400 });
    }
    if (message === "USED_INVITE") {
      return NextResponse.json(
        { error: "Invitation code has reached its maximum uses." },
        { status: 400 }
      );
    }
    if (message === "DUPLICATE_USER") {
      return NextResponse.json(
        { error: "An account with this email or username already exists." },
        { status: 409 }
      );
    }
    console.error("Registration error:", err);
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
