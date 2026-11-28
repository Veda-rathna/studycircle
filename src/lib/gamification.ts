import { Prisma, XPTransactionType } from "@prisma/client";
import {
  dateKeyToDbDate,
  dbDateToDateKey,
  diffDateKeys,
  getDateKeyInTimezone,
  getWeekBounds,
} from "@/lib/time";

export type SettingsRecord = {
  timezone: string;
  dailyCutoffHour: number;
  dailyCutoffMinute: number;
  allowBackdating: boolean;
  editWindowHours: number;
  xpDailySubmission: number;
  xpNewLesson: number;
  xpMeaningfulReflection: number;
  xpRevisionCompleted: number;
  xpStreak7Bonus: number;
  xpStreak30Bonus: number;
  minReflectionLength: number;
};

export async function getSystemSettingsTx(
  tx: Prisma.TransactionClient
): Promise<SettingsRecord> {
  const settings = await tx.systemSettings.findUnique({
    where: { id: "default" },
  });
  if (settings) return settings;

  return tx.systemSettings.create({
    data: { id: "default" },
  });
}

/**
 * Checks if a journal contains meaningful reflection text.
 */
export function hasMeaningfulReflection(
  params: {
    understoodNotes?: string | null;
    difficultNotes?: string | null;
    revisionNotes?: string | null;
    additionalNotes?: string | null;
  },
  minLength: number
): boolean {
  const combined = [
    params.understoodNotes,
    params.difficultNotes,
    params.revisionNotes,
    params.additionalNotes,
  ]
    .filter(Boolean)
    .map((s) => s!.trim())
    .join(" ");

  return combined.length >= minLength;
}

/**
 * Safely creates an XPTransaction once per (userId, transactionType, referenceId)
 * and atomically increments user.totalXp inside the provided Prisma transaction.
 * Returns the points actually awarded (0 if already awarded).
 */
export async function awardXpOnceTx(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    points: number;
    transactionType: XPTransactionType;
    referenceId: string;
    description: string;
  }
): Promise<number> {
  if (params.points <= 0) return 0;

  const existing = await tx.xPTransaction.findUnique({
    where: {
      userId_transactionType_referenceId: {
        userId: params.userId,
        transactionType: params.transactionType,
        referenceId: params.referenceId,
      },
    },
  });

  if (existing) {
    return 0;
  }

  await tx.xPTransaction.create({
    data: {
      userId: params.userId,
      points: params.points,
      transactionType: params.transactionType,
      referenceId: params.referenceId,
      description: params.description,
    },
  });

  await tx.user.update({
    where: { id: params.userId },
    data: {
      totalXp: { increment: params.points },
    },
  });

  return params.points;
}

/**
 * Recomputes consecutive-day streak from a sorted ascending list of unique YYYY-MM-DD keys.
 * Also considers whether the streak is still active as of `todayKey` (if gap > 1 day from today, currentStreak = 0).
 */
export function computeStreaksFromDateKeys(
  uniqueSortedKeysAsc: string[],
  todayKey: string
): {
  currentStreak: number;
  longestStreak: number;
  lastStreakDateKey: string | null;
  streakAtLatestSubmission: number;
} {
  if (uniqueSortedKeysAsc.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      lastStreakDateKey: null,
      streakAtLatestSubmission: 0,
    };
  }

  let longest = 1;
  let running = 1;

  for (let i = 1; i < uniqueSortedKeysAsc.length; i++) {
    const gap = diffDateKeys(uniqueSortedKeysAsc[i - 1], uniqueSortedKeysAsc[i]);
    if (gap === 1) {
      running += 1;
      if (running > longest) longest = running;
    } else if (gap > 1) {
      running = 1;
    }
  }

  const lastKey = uniqueSortedKeysAsc[uniqueSortedKeysAsc.length - 1];
  const gapToToday = diffDateKeys(lastKey, todayKey);
  const currentStreak = gapToToday <= 1 ? running : 0;

  return {
    currentStreak,
    longestStreak: longest,
    lastStreakDateKey: lastKey,
    streakAtLatestSubmission: running,
  };
}

/**
 * Recalculates and persists a user's streak from their StudyJournals (countsForStreak = true),
 * awards 7-day / 30-day streak milestone XP once per milestone, and returns updated streak info.
 */
export async function recalculateUserStreakTx(
  tx: Prisma.TransactionClient,
  userId: string,
  settings: SettingsRecord
) {
  const journals = await tx.studyJournal.findMany({
    where: { userId, countsForStreak: true },
    select: { studyDate: true },
    orderBy: { studyDate: "asc" },
  });

  const uniqueKeys = Array.from(
    new Set(journals.map((j) => dbDateToDateKey(j.studyDate)))
  ).sort();

  const todayKey = getDateKeyInTimezone(new Date(), settings.timezone);
  const computed = computeStreaksFromDateKeys(uniqueKeys, todayKey);

  const existingUser = await tx.user.findUnique({
    where: { id: userId },
    select: { longestStreak: true },
  });

  const longestStreak = Math.max(
    existingUser?.longestStreak ?? 0,
    computed.longestStreak
  );

  await tx.user.update({
    where: { id: userId },
    data: {
      currentStreak: computed.currentStreak,
      longestStreak,
      lastStreakDate: computed.lastStreakDateKey
        ? dateKeyToDbDate(computed.lastStreakDateKey)
        : null,
    },
  });

  let bonusXp = 0;
  const activeRun = computed.streakAtLatestSubmission;

  if (activeRun > 0 && activeRun % 7 === 0) {
    const milestoneNum = Math.floor(activeRun / 7);
    bonusXp += await awardXpOnceTx(tx, {
      userId,
      points: settings.xpStreak7Bonus,
      transactionType: XPTransactionType.STREAK_7_BONUS,
      referenceId: `streak7:${milestoneNum}`,
      description: `${activeRun}-day streak milestone bonus`,
    });
  }

  if (activeRun > 0 && activeRun % 30 === 0) {
    const milestoneNum = Math.floor(activeRun / 30);
    bonusXp += await awardXpOnceTx(tx, {
      userId,
      points: settings.xpStreak30Bonus,
      transactionType: XPTransactionType.STREAK_30_BONUS,
      referenceId: `streak30:${milestoneNum}`,
      description: `${activeRun}-day streak milestone bonus`,
    });
  }

  return {
    currentStreak: computed.currentStreak,
    longestStreak,
    bonusXp,
  };
}

/**
 * Evaluates all seeded achievements and automatically awards any newly unlocked ones.
 */
export async function evaluateAchievementsTx(
  tx: Prisma.TransactionClient,
  userId: string,
  timezone: string
): Promise<string[]> {
  const [
    allAchievements,
    existingUserAchievements,
    user,
    journalDates,
    uniqueLessonsCount,
    totalLessonLogs,
    totalMinutesAgg,
    revisionsCompletedCount,
  ] = await Promise.all([
    tx.achievement.findMany(),
    tx.userAchievement.findMany({
      where: { userId },
      select: { achievementId: true },
    }),
    tx.user.findUnique({
      where: { id: userId },
      select: { currentStreak: true, longestStreak: true },
    }),
    tx.studyJournal.findMany({
      where: { userId },
      select: { studyDate: true },
    }),
    tx.studentLessonProgress.count({ where: { userId } }),
    tx.journalLesson.count({
      where: { journal: { userId } },
    }),
    tx.studyJournal.aggregate({
      where: { userId },
      _sum: { totalStudyMinutes: true },
    }),
    tx.revisionTask.count({
      where: { userId, status: "COMPLETED" },
    }),
  ]);

  const unlockedSet = new Set(existingUserAchievements.map((u) => u.achievementId));
  const journalsCount = journalDates.length;
  const bestStreak = Math.max(user?.currentStreak ?? 0, user?.longestStreak ?? 0);
  const totalHours = Math.floor((totalMinutesAgg._sum.totalStudyMinutes ?? 0) / 60);

  // Check if any calendar week in Asia/Kolkata has 7 distinct study days
  const daysByWeek = new Map<string, Set<string>>();
  for (const j of journalDates) {
    const key = dbDateToDateKey(j.studyDate);
    const { weekKey } = getWeekBounds(key);
    if (!daysByWeek.has(weekKey)) daysByWeek.set(weekKey, new Set());
    daysByWeek.get(weekKey)!.add(key);
  }
  const hasPerfectWeek = Array.from(daysByWeek.values()).some((s) => s.size >= 7);

  // Keep timezone referenced cleanly
  void timezone;

  const newlyAwarded: string[] = [];

  for (const ach of allAchievements) {
    if (unlockedSet.has(ach.id)) continue;

    let met = false;
    switch (ach.criteriaType) {
      case "JOURNALS_COUNT":
        met = journalsCount >= ach.criteriaValue;
        break;
      case "STREAK_DAYS":
        met = bestStreak >= ach.criteriaValue;
        break;
      case "LESSONS_STUDIED":
        met = uniqueLessonsCount >= ach.criteriaValue;
        break;
      case "TOTAL_LESSON_LOGS":
        met = totalLessonLogs >= ach.criteriaValue;
        break;
      case "STUDY_HOURS":
        met = totalHours >= ach.criteriaValue;
        break;
      case "PERFECT_WEEK":
        met = hasPerfectWeek;
        break;
      case "REVISIONS_COMPLETED":
        met = revisionsCompletedCount >= ach.criteriaValue;
        break;
      default:
        met = false;
    }

    if (met) {
      await tx.userAchievement.create({
        data: { userId, achievementId: ach.id },
      });
      newlyAwarded.push(ach.name);
    }
  }

  return newlyAwarded;
}
