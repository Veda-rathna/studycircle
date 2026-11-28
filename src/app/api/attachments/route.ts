import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import {
  MAX_ATTACHMENTS_PER_JOURNAL,
  removeUploadedFile,
  saveUploadedFile,
} from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const formData = await request.formData();
    const journalId = String(formData.get("journalId") || "").trim();
    const files = formData
      .getAll("files")
      .filter((item): item is File => item instanceof File && item.size > 0);

    if (!journalId) {
      return NextResponse.json({ error: "journalId is required" }, { status: 400 });
    }
    if (files.length === 0) {
      return NextResponse.json({ error: "No valid files uploaded" }, { status: 400 });
    }

    const journal = await prisma.studyJournal.findUnique({
      where: { id: journalId },
      include: { _count: { select: { attachments: true } } },
    });

    if (!journal) {
      return NextResponse.json({ error: "Journal entry not found" }, { status: 404 });
    }
    if (journal.userId !== auth.user.id) {
      return NextResponse.json(
        { error: "Forbidden: You can only attach files to your own journal." },
        { status: 403 }
      );
    }
    if (journal._count.attachments + files.length > MAX_ATTACHMENTS_PER_JOURNAL) {
      return NextResponse.json(
        {
          error: `Maximum ${MAX_ATTACHMENTS_PER_JOURNAL} attachments allowed per journal entry.`,
        },
        { status: 400 }
      );
    }

    const savedFiles: Array<{
      fileName: string;
      storedPath: string;
      mimeType: string;
      sizeBytes: number;
    }> = [];

    try {
      for (const file of files) {
        const stored = await saveUploadedFile({ userId: auth.user.id, file });
        savedFiles.push(stored);
      }
    } catch (err) {
      await Promise.all(savedFiles.map((f) => removeUploadedFile(f.storedPath)));
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid file upload" },
        { status: 400 }
      );
    }

    const created = await prisma.$transaction(
      savedFiles.map((f) =>
        prisma.journalAttachment.create({
          data: {
            journalId: journal.id,
            userId: auth.user.id,
            fileName: f.fileName,
            storedPath: f.storedPath,
            mimeType: f.mimeType,
            sizeBytes: f.sizeBytes,
          },
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
        })
      )
    );

    return NextResponse.json({ attachments: created }, { status: 201 });
  } catch (err) {
    console.error("Attachment upload error:", err);
    return NextResponse.json(
      { error: "Failed to upload attachments" },
      { status: 500 }
    );
  }
}
