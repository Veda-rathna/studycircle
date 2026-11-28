import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { readUploadedFile, removeUploadedFile } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const attachment = await prisma.journalAttachment.findUnique({
    where: { id },
  });

  if (!attachment) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  // Strictly private to the student who uploaded it
  if (attachment.userId !== auth.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const buffer = await readUploadedFile(attachment.storedPath);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Disposition": `inline; filename="${attachment.fileName}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Attachment file missing" }, { status: 404 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const attachment = await prisma.journalAttachment.findUnique({
    where: { id },
    include: { journal: { select: { submittedAt: true } } },
  });

  if (!attachment) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }
  if (attachment.userId !== auth.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const settings = await prisma.systemSettings.findUnique({
    where: { id: "default" },
  });
  const editWindowHours = settings?.editWindowHours ?? 24;
  const ageHours =
    (Date.now() - attachment.journal.submittedAt.getTime()) / (1000 * 60 * 60);

  if (ageHours > editWindowHours) {
    return NextResponse.json(
      { error: `Edit window (${editWindowHours}h) has expired.` },
      { status: 403 }
    );
  }

  await prisma.journalAttachment.delete({ where: { id } });
  await removeUploadedFile(attachment.storedPath);

  return NextResponse.json({ deleted: true });
}
