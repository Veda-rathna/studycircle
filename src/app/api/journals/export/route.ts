import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { dbDateToDateKey, formatMinutesToHoursText } from "@/lib/time";

export const dynamic = "force-dynamic";

function escapeCsvCell(value: string | null | undefined): string {
  const str = value ?? "";
  // Prevent CSV formula injection while preserving content cleanly
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const journals = await prisma.studyJournal.findMany({
    where: { userId: auth.user.id },
    orderBy: [{ studyDate: "desc" }, { submittedAt: "desc" }],
    include: {
      lessons: {
        include: {
          lesson: {
            select: {
              title: true,
              subject: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const header = [
    "Date",
    "Subjects Studied",
    "Lessons Selected",
    "Study Duration",
    "Total Minutes",
    "What I Understood",
    "What I Found Difficult",
    "What I Need to Revise",
    "Additional Notes",
    "Submitted At",
  ].join(",");

  const rows = journals.map((j) => {
    const subjects = Array.from(
      new Set(j.lessons.map((l) => l.lesson.subject.name))
    ).join("; ");
    const lessons = j.lessons
      .map((l) => `${l.lesson.title} (${l.learningStatus.replace(/_/g, " ")})`)
      .join("; ");

    return [
      escapeCsvCell(dbDateToDateKey(j.studyDate)),
      escapeCsvCell(subjects),
      escapeCsvCell(lessons),
      escapeCsvCell(formatMinutesToHoursText(j.totalStudyMinutes)),
      String(j.totalStudyMinutes),
      escapeCsvCell(j.understoodNotes),
      escapeCsvCell(j.difficultNotes),
      escapeCsvCell(j.revisionNotes),
      escapeCsvCell(j.additionalNotes),
      escapeCsvCell(j.submittedAt.toISOString()),
    ].join(",");
  });

  const csv = [header, ...rows].join("\r\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="studycircle-journal-${auth.user.username}.csv"`,
    },
  });
}
