import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { lessonInputSchema, subjectInputSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

function parseCsvLines(csvText: string): Array<{ subjectName: string; lessonTitle: string }> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: Array<{ subjectName: string; lessonTitle: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Skip header row if present
    if (
      i === 0 &&
      /subject/i.test(line) &&
      /lesson|title/i.test(line)
    ) {
      continue;
    }

    // Simple CSV split supporting quoted cells
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '"') {
        if (inQuotes && line[c + 1] === '"') {
          current += '"';
          c++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());

    if (cells.length >= 2 && cells[0] && cells[1]) {
      items.push({ subjectName: cells[0], lessonTitle: cells[1] });
    }
  }
  return items;
}

export async function GET(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const exportFormat = searchParams.get("export");

  const subjects = await prisma.subject.findMany({
    orderBy: { displayOrder: "asc" },
    include: {
      group: { select: { id: true, name: true } },
      lessons: {
        orderBy: { displayOrder: "asc" },
        include: {
          _count: {
            select: {
              journalLessons: true,
              studentProgress: true,
              revisionTasks: true,
            },
          },
        },
      },
    },
  });

  if (exportFormat === "csv") {
    const header = "Subject,Lesson,SubjectOrder,LessonOrder,SubjectActive,LessonActive";
    const rows: string[] = [];
    for (const s of subjects) {
      for (const l of s.lessons) {
        rows.push(
          [
            `"${s.name.replace(/"/g, '""')}"`,
            `"${l.title.replace(/"/g, '""')}"`,
            String(s.displayOrder),
            String(l.displayOrder),
            String(s.isActive),
            String(l.isActive),
          ].join(",")
        );
      }
    }
    return new NextResponse([header, ...rows].join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="studycircle-curriculum.csv"',
      },
    });
  }

  return NextResponse.json({
    subjects: subjects.map((s) => ({
      id: s.id,
      groupId: s.groupId,
      groupName: s.group?.name ?? null,
      name: s.name,
      description: s.description,
      displayOrder: s.displayOrder,
      isActive: s.isActive,
      lessons: s.lessons.map((l) => ({
        id: l.id,
        subjectId: l.subjectId,
        title: l.title,
        displayOrder: l.displayOrder,
        isActive: l.isActive,
        usageCount:
          l._count.journalLessons +
          l._count.studentProgress +
          l._count.revisionTasks,
      })),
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
    const action = body?.action as string;

    if (action === "create_subject") {
      const parsed = subjectInputSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid subject" },
          { status: 400 }
        );
      }

      const maxOrder = await prisma.subject.aggregate({
        _max: { displayOrder: true },
      });

      const subject = await prisma.subject.create({
        data: {
          name: parsed.data.name,
          groupId: parsed.data.groupId || null,
          description: parsed.data.description?.trim() || null,
          displayOrder:
            parsed.data.displayOrder ?? (maxOrder._max.displayOrder ?? 0) + 1,
          isActive: parsed.data.isActive ?? true,
        },
      });

      return NextResponse.json({ subject }, { status: 201 });
    }

    if (action === "create_lesson") {
      const parsed = lessonInputSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid lesson" },
          { status: 400 }
        );
      }

      const maxOrder = await prisma.lesson.aggregate({
        where: { subjectId: parsed.data.subjectId },
        _max: { displayOrder: true },
      });

      const lesson = await prisma.lesson.create({
        data: {
          subjectId: parsed.data.subjectId,
          title: parsed.data.title,
          displayOrder:
            parsed.data.displayOrder ?? (maxOrder._max.displayOrder ?? 0) + 1,
          isActive: parsed.data.isActive ?? true,
        },
      });

      return NextResponse.json({ lesson }, { status: 201 });
    }

    if (action === "bulk_import_csv") {
      const csvText = String(body?.csv || "");
      const importGroupId =
        typeof body?.groupId === "string" && body.groupId.trim()
          ? body.groupId.trim()
          : null;
      const rows = parseCsvLines(csvText);
      if (rows.length === 0) {
        return NextResponse.json(
          { error: "No valid rows found. Expected CSV format: Subject,Lesson" },
          { status: 400 }
        );
      }

      const summary = await prisma.$transaction(async (tx) => {
        let subjectsCreated = 0;
        let lessonsCreated = 0;

        const existingSubjects = await tx.subject.findMany();
        const subjectMap = new Map(
          existingSubjects.map((s) => [s.name.toLowerCase(), s])
        );
        let nextSubjectOrder =
          existingSubjects.reduce((m, s) => Math.max(m, s.displayOrder), 0) + 1;

        for (const row of rows) {
          const key = row.subjectName.toLowerCase();
          let subject = subjectMap.get(key);
          if (!subject) {
            subject = await tx.subject.create({
              data: {
                name: row.subjectName,
                groupId: importGroupId,
                displayOrder: nextSubjectOrder++,
                isActive: true,
              },
            });
            subjectMap.set(key, subject);
            subjectsCreated++;
          }

          const existingLessonsForSubject = await tx.lesson.findMany({
            where: { subjectId: subject.id },
            select: { id: true, title: true },
          });
          const existingLesson = existingLessonsForSubject.find(
            (l) => l.title.toLowerCase() === row.lessonTitle.toLowerCase()
          );

          if (!existingLesson) {
            const maxLessonOrder = await tx.lesson.aggregate({
              where: { subjectId: subject.id },
              _max: { displayOrder: true },
            });
            await tx.lesson.create({
              data: {
                subjectId: subject.id,
                title: row.lessonTitle,
                displayOrder: (maxLessonOrder._max.displayOrder ?? 0) + 1,
                isActive: true,
              },
            });
            lessonsCreated++;
          }
        }

        return { subjectsCreated, lessonsCreated, totalRows: rows.length };
      });

      return NextResponse.json({ imported: summary }, { status: 201 });
    }

    if (action === "reorder_subjects" && Array.isArray(body?.orderedIds)) {
      const ids = body.orderedIds as string[];
      await prisma.$transaction(
        ids.map((id, idx) =>
          prisma.subject.update({
            where: { id },
            data: { displayOrder: idx + 1 },
          })
        )
      );
      return NextResponse.json({ reordered: true });
    }

    if (action === "reorder_lessons" && Array.isArray(body?.orderedIds)) {
      const ids = body.orderedIds as string[];
      await prisma.$transaction(
        ids.map((id, idx) =>
          prisma.lesson.update({
            where: { id },
            data: { displayOrder: idx + 1 },
          })
        )
      );
      return NextResponse.json({ reordered: true });
    }

    return NextResponse.json({ error: "Unsupported curriculum action" }, { status: 400 });
  } catch (err) {
    console.error("Curriculum POST error:", err);
    return NextResponse.json(
      { error: "Failed to modify curriculum" },
      { status: 500 }
    );
  }
}
