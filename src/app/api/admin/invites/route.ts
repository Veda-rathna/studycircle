import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { createInviteSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const invites = await prisma.invitationCode.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { group: { select: { id: true, name: true } } },
  });

  return NextResponse.json({
    invites: invites.map((i) => ({
      ...i,
      groupName: i.group?.name ?? null,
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
    const parsed = createInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid invite parameters" },
        { status: 400 }
      );
    }

    const rawCode = `SC-${randomBytes(4).toString("hex").toUpperCase()}`;
    const expiresAt = parsed.data.expiresInDays
      ? new Date(Date.now() + parsed.data.expiresInDays * 86_400_000)
      : null;

    const invite = await prisma.invitationCode.create({
      data: {
        code: rawCode,
        role: parsed.data.role,
        groupId: parsed.data.groupId || null,
        maxUses: parsed.data.maxUses,
        expiresAt,
        createdBy: auth.user.id,
        isActive: true,
      },
    });

    return NextResponse.json({ invite }, { status: 201 });
  } catch (err) {
    console.error("Create invite error:", err);
    return NextResponse.json(
      { error: "Failed to create invitation code" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Invite ID required" }, { status: 400 });
  }

  await prisma.invitationCode.update({
    where: { id },
    data: { isActive: false },
  });

  return NextResponse.json({ deactivated: true });
}
