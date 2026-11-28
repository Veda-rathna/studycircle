import { LearningStatus, RevisionStatus, XPTransactionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  dateKeyToDbDate,
  getDateKeyInTimezone,
  getTimePartsInTimezone,
  shiftDateKey,
} from "@/lib/time";
import {
  awardXpOnceTx,
  evaluateAchievementsTx,
  getSystemSettingsTx,
  hasMeaningfulReflection,
  recalculateUserStreakTx,
} from "@/lib/gamification";

export class JournalServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface CreateJournalPayload {
  userId: string;
  studyDate: string; // YYYY-MM-DD
  lessons: Array<{ lessonId: string; learningStatus: LearningStatus }>;
  hours: number;
  minutes: number;
  sessionNotes?: string;
  understoodNotes?: string;
  difficultNotes?: string;
  revisionNotes?: string;
  additionalNotes?: string;
}

export async function createStudyJournal(payload: CreateJournalPayload) {
  // Deduplicate lessons in case client sends duplicates
  const dedupedMap = new Map<string, LearningStatus>();
  for (const item of payload.lessons) {
    if (!dedupedMap.has(item.lessonId)) {
      dedupedMap.set(item.lessonId, item.learningStatus);
    }
  }
  const uniqueLessons = Array.from(dedupedMap.entries()).map(
    ([lessonId, learningStatus]) => ({ lessonId, learningStatus })
  );

  if (uniqueLessons.length === 0) {
    throw new JournalServiceError("Please select at least one lesson.");
  }

  const totalStudyMinutes = payload.hours * 60 + payload.minutes;

  return prisma.$transaction(async (tx) => {
    const settings = await getSystemSettingsTx(tx);
    const now = new Date();
    const { hour, minute, dateKey: todayKey } = getTimePartsInTimezone(
      now,
      settings.timezone
    );

    // Anti-backdating & daily cutoff validation
    if (!settings.allowBackdating && payload.studyDate !== todayKey) {
      throw new JournalServiceError(
        `Backdating or future dating is disabled. Today's study date in ${settings.timezone} is ${todayKey}.`,
        400
      );
    }

    if (payload.studyDate > todayKey) {
      throw new JournalServiceError("Cannot log study entries for future dates.", 400);
    }

    if (
      payload.studyDate === todayKey &&
      (hour > settings.dailyCutoffHour ||
        (hour === settings.dailyCutoffHour && minute > settings.dailyCutoffMinute))
    ) {
      throw new JournalServiceError(
        `Daily submission cutoff (${String(settings.dailyCutoffHour).padStart(
          2,
          "0"
        )}:${String(settings.dailyCutoffMinute).padStart(2, "0")}) has passed.`,
        400
      );
    }

    // Validate lessons exist and are active
    const lessonRecords = await tx.lesson.findMany({
      where: {
        id: { in: uniqueLessons.map((l) => l.lessonId) },
        isActive: true,
        subject: { isActive: true },
      },
      select: { id: true, title: true },
    });

    if (lessonRecords.length !== uniqueLessons.length) {
      throw new JournalServiceError(
        "One or more selected lessons are invalid or archived.",
        400
      );
    }

    const dbDate = dateKeyToDbDate(payload.studyDate);

    // Check if user already has a streak-counting journal for this date
    const existingForDay = await tx.studyJournal.findFirst({
      where: {
        userId: payload.userId,
        studyDate: dbDate,
        countsForStreak: true,
      },
      select: { id: true },
    });

    const isFirstEntryToday = !existingForDay;

    // Create the StudyJournal
    const journal = await tx.studyJournal.create({
      data: {
        userId: payload.userId,
        studyDate: dbDate,
        totalStudyMinutes,
        sessionNotes: payload.sessionNotes?.trim() || null,
        understoodNotes: payload.understoodNotes?.trim() || null,
        difficultNotes: payload.difficultNotes?.trim() || null,
        revisionNotes: payload.revisionNotes?.trim() || null,
        additionalNotes: payload.additionalNotes?.trim() || null,
        countsForStreak: isFirstEntryToday,
        lessons: {
          create: uniqueLessons.map((l) => ({
            lessonId: l.lessonId,
            learningStatus: l.learningStatus,
          })),
        },
      },
      include: {
        lessons: {
          include: {
            lesson: {
              include: { subject: true },
            },
          },
        },
      },
    });

    let xpEarned = 0;

    // 1. Daily submission XP (only once per calendar date)
    xpEarned += await awardXpOnceTx(tx, {
      userId: payload.userId,
      points: settings.xpDailySubmission,
      transactionType: XPTransactionType.DAILY_SUBMISSION,
      referenceId: `day:${payload.studyDate}`,
      description: `Daily study journal submission (${payload.studyDate})`,
    });

    // 2. Newly studied lessons XP & StudentLessonProgress updates
    for (const item of uniqueLessons) {
      const existingProgress = await tx.studentLessonProgress.findUnique({
        where: {
          userId_lessonId: {
            userId: payload.userId,
            lessonId: item.lessonId,
          },
        },
      });

      if (!existingProgress) {
        await tx.studentLessonProgress.create({
          data: {
            userId: payload.userId,
            lessonId: item.lessonId,
            latestStatus: item.learningStatus,
            timesStudied: 1,
            firstStudiedAt: now,
            lastStudiedAt: now,
          },
        });

        const title =
          lessonRecords.find((r) => r.id === item.lessonId)?.title ?? "Lesson";
        xpEarned += await awardXpOnceTx(tx, {
          userId: payload.userId,
          points: settings.xpNewLesson,
          transactionType: XPTransactionType.NEW_LESSON,
          referenceId: `lesson:${item.lessonId}`,
          description: `First study of "${title}"`,
        });
      } else {
        await tx.studentLessonProgress.update({
          where: { id: existingProgress.id },
          data: {
            latestStatus: item.learningStatus,
            timesStudied: { increment: 1 },
            lastStudiedAt: now,
          },
        });
      }

      // Automatically queue revision task if marked DIFFICULT_NEEDS_REVISION and no pending task exists
      if (item.learningStatus === LearningStatus.DIFFICULT_NEEDS_REVISION) {
        const pendingRevision = await tx.revisionTask.findFirst({
          where: {
            userId: payload.userId,
            lessonId: item.lessonId,
            status: RevisionStatus.PENDING,
          },
        });
        if (!pendingRevision) {
          const scheduledKey = shiftDateKey(payload.studyDate, 2);
          await tx.revisionTask.create({
            data: {
              userId: payload.userId,
              lessonId: item.lessonId,
              scheduledDate: dateKeyToDbDate(scheduledKey),
              notes: "Auto-queued from daily journal (Difficult / Needs Revision)",
              status: RevisionStatus.PENDING,
            },
          });
        }
      }
    }

    // 3. Meaningful reflection XP (at most once per study date to prevent multiple-entry farming)
    if (
      hasMeaningfulReflection(
        {
          understoodNotes: payload.understoodNotes,
          difficultNotes: payload.difficultNotes,
          revisionNotes: payload.revisionNotes,
          additionalNotes: payload.additionalNotes,
        },
        settings.minReflectionLength
      )
    ) {
      xpEarned += await awardXpOnceTx(tx, {
        userId: payload.userId,
        points: settings.xpMeaningfulReflection,
        transactionType: XPTransactionType.MEANINGFUL_REFLECTION,
        referenceId: `reflection:${payload.studyDate}`,
        description: `Meaningful reflection (${payload.studyDate})`,
      });
    }

    // 4. Recalculate streak & award milestone bonus XP if reached
    const streakResult = await recalculateUserStreakTx(tx, payload.userId, settings);
    xpEarned += streakResult.bonusXp;

    // 5. Evaluate achievements
    const newlyUnlockedAchievements = await evaluateAchievementsTx(
      tx,
      payload.userId,
      settings.timezone
    );

    const updatedUser = await tx.user.findUnique({
      where: { id: payload.userId },
      select: { totalXp: true, currentStreak: true, longestStreak: true },
    });

    return {
      journal,
      xpEarned,
      totalXp: updatedUser?.totalXp ?? 0,
      currentStreak: updatedUser?.currentStreak ?? 0,
      longestStreak: updatedUser?.longestStreak ?? 0,
      newlyUnlockedAchievements,
    };
  });
}

export interface UpdateJournalPayload {
  journalId: string;
  userId: string;
  lessons: Array<{ lessonId: string; learningStatus: LearningStatus }>;
  hours: number;
  minutes: number;
  sessionNotes?: string;
  understoodNotes?: string;
  difficultNotes?: string;
  revisionNotes?: string;
  additionalNotes?: string;
}

/**
 * Allows editing an entry within the configured edit window (default 24h)
 * without granting duplicate XP farming.
 */
export async function updateStudyJournal(payload: UpdateJournalPayload) {
  const dedupedMap = new Map<string, LearningStatus>();
  for (const item of payload.lessons) {
    if (!dedupedMap.has(item.lessonId)) {
      dedupedMap.set(item.lessonId, item.learningStatus);
    }
  }
  const uniqueLessons = Array.from(dedupedMap.entries()).map(
    ([lessonId, learningStatus]) => ({ lessonId, learningStatus })
  );

  if (uniqueLessons.length === 0) {
    throw new JournalServiceError("Please select at least one lesson.");
  }

  return prisma.$transaction(async (tx) => {
    const settings = await getSystemSettingsTx(tx);
    const existing = await tx.studyJournal.findUnique({
      where: { id: payload.journalId },
      include: { lessons: true },
    });

    if (!existing) {
      throw new JournalServiceError("Journal entry not found.", 404);
    }

    if (existing.userId !== payload.userId) {
      throw new JournalServiceError("Forbidden: You cannot edit another student's journal.", 403);
    }

    const ageHours =
      (Date.now() - existing.submittedAt.getTime()) / (1000 * 60 * 60);
    if (ageHours > settings.editWindowHours) {
      throw new JournalServiceError(
        `Edit window (${settings.editWindowHours}h) has expired for this entry.`,
        403
      );
    }

    // Validate selected lessons (allow keeping previously linked lessons even if later archived, plus active ones)
    const existingLessonIds = new Set(existing.lessons.map((l) => l.lessonId));
    const requestedIds = uniqueLessons.map((l) => l.lessonId);
    const validLessons = await tx.lesson.findMany({
      where: {
        id: { in: requestedIds },
        OR: [
          { isActive: true, subject: { isActive: true } },
          { id: { in: Array.from(existingLessonIds) } },
        ],
      },
      select: { id: true, title: true },
    });

    if (validLessons.length !== requestedIds.length) {
      throw new JournalServiceError("One or more selected lessons are invalid.", 400);
    }

    // Replace JournalLesson rows cleanly
    await tx.journalLesson.deleteMany({
      where: { journalId: existing.id },
    });

    const totalStudyMinutes = payload.hours * 60 + payload.minutes;

    const updated = await tx.studyJournal.update({
      where: { id: existing.id },
      data: {
        totalStudyMinutes,
        sessionNotes: payload.sessionNotes?.trim() || null,
        understoodNotes: payload.understoodNotes?.trim() || null,
        difficultNotes: payload.difficultNotes?.trim() || null,
        revisionNotes: payload.revisionNotes?.trim() || null,
        additionalNotes: payload.additionalNotes?.trim() || null,
        lessons: {
          create: uniqueLessons.map((l) => ({
            lessonId: l.lessonId,
            learningStatus: l.learningStatus,
          })),
        },
      },
      include: {
        lessons: {
          include: {
            lesson: { include: { subject: true } },
          },
        },
      },
    });

    // Update StudentLessonProgress for any genuinely NEW lessons added during edit
    // (XP is still protected by XPTransaction unique constraint on `lesson:<lessonId>`,
    //  so toggling/removing/re-adding never farms XP!)
    const now = new Date();
    const todayKey = getDateKeyInTimezone(now, settings.timezone);

    for (const item of uniqueLessons) {
      const prog = await tx.studentLessonProgress.findUnique({
        where: {
          userId_lessonId: {
            userId: payload.userId,
            lessonId: item.lessonId,
          },
        },
      });
      if (!prog) {
        await tx.studentLessonProgress.create({
          data: {
            userId: payload.userId,
            lessonId: item.lessonId,
            latestStatus: item.learningStatus,
            timesStudied: 1,
            firstStudiedAt: now,
            lastStudiedAt: now,
          },
        });
        const title =
          validLessons.find((r) => r.id === item.lessonId)?.title ?? "Lesson";
        await awardXpOnceTx(tx, {
          userId: payload.userId,
          points: settings.xpNewLesson,
          transactionType: XPTransactionType.NEW_LESSON,
          referenceId: `lesson:${item.lessonId}`,
          description: `First study of "${title}"`,
        });
      } else {
        await tx.studentLessonProgress.update({
          where: { id: prog.id },
          data: {
            latestStatus: item.learningStatus,
            lastStudiedAt: now,
          },
        });
      }

      if (item.learningStatus === LearningStatus.DIFFICULT_NEEDS_REVISION) {
        const pendingRevision = await tx.revisionTask.findFirst({
          where: {
            userId: payload.userId,
            lessonId: item.lessonId,
            status: RevisionStatus.PENDING,
          },
        });
        if (!pendingRevision) {
          await tx.revisionTask.create({
            data: {
              userId: payload.userId,
              lessonId: item.lessonId,
              scheduledDate: dateKeyToDbDate(shiftDateKey(todayKey, 2)),
              notes: "Auto-queued from edited journal (Difficult / Needs Revision)",
              status: RevisionStatus.PENDING,
            },
          });
        }
      }
    }

    await evaluateAchievementsTx(tx, payload.userId, settings.timezone);

    return updated;
  });
}
