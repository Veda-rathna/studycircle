import { NextResponse } from "next/server";
import { RevisionStatus, XPTransactionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { updateRevisionSchema } from "@/lib/validations";
import { dateKeyToDbDate, dbDateToDateKey, getDateKeyInTimezone, shiftDateKey } from "@/lib/time";
import {
  awardXpOnceTx,
  evaluateAchievementsTx,
  getSystemSettingsTx,
} from "@/lib/gamification";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = updateRevisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.revisionTask.findUnique({
        where: { id },
        include: { lesson: { select: { title: true } } },
      });

      if (!existing) {
        return { error: "Revision task not found", status: 404 as const };
      }

      if (existing.userId !== auth.user.id) {
        return { error: "Forbidden", status: 403 as const };
      }

      const settings = await getSystemSettingsTx(tx);
      const nextStatus = parsed.data.status ?? existing.status;
      const completingNow =
        existing.status !== RevisionStatus.COMPLETED &&
        nextStatus === RevisionStatus.COMPLETED;

      const updated = await tx.revisionTask.update({
        where: { id },
        data: {
          status: nextStatus,
          completedAt: completingNow
            ? new Date()
            : nextStatus === RevisionStatus.PENDING
            ? null
            : existing.completedAt,
          scheduledDate: parsed.data.scheduledDate
            ? dateKeyToDbDate(parsed.data.scheduledDate)
            : existing.scheduledDate,
          notes:
            parsed.data.notes !== undefined
              ? parsed.data.notes.trim() || null
              : existing.notes,
        },
      });

      let xpAwarded = 0;
      if (completingNow) {
        // Award revision XP once per revision task ID (cannot be farmed by toggling status)
        xpAwarded = await awardXpOnceTx(tx, {
          userId: auth.user.id,
          points: settings.xpRevisionCompleted,
          transactionType: XPTransactionType.REVISION_COMPLETED,
          referenceId: `revision:${existing.id}`,
          description: `Completed revision of "${existing.lesson.title}"`,
        });

        await evaluateAchievementsTx(tx, auth.user.id, settings.timezone);

        if (parsed.data.nextIntervalDays) {
          const todayKey = getDateKeyInTimezone(new Date(), settings.timezone);
          const nextKey = shiftDateKey(todayKey, parsed.data.nextIntervalDays);
          await tx.revisionTask.create({
            data: {
              userId: auth.user.id,
              lessonId: existing.lessonId,
              scheduledDate: dateKeyToDbDate(nextKey),
              notes: `Spaced repetition (+${parsed.data.nextIntervalDays}d)`,
              status: RevisionStatus.PENDING,
            },
          });
        }
      }

      return {
        revision: {
          id: updated.id,
          status: updated.status,
          scheduledDate: dbDateToDateKey(updated.scheduledDate),
          completedAt: updated.completedAt?.toISOString() ?? null,
          notes: updated.notes,
        },
        xpAwarded,
      };
    });

    if ("error" in result && result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("Update revision error:", err);
    return NextResponse.json(
      { error: "Failed to update revision task" },
      { status: 500 }
    );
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
  const existing = await prisma.revisionTask.findUnique({ where: { id } });

  if (!existing) {
    return NextResponse.json({ error: "Revision task not found" }, { status: 404 });
  }
  if (existing.userId !== auth.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.revisionTask.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
