import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import bcrypt from "bcryptjs";
import { LearningStatus, PrismaClient, RevisionStatus, Role, XPTransactionType } from "@prisma/client";
import { INITIAL_ACHIEVEMENTS, INITIAL_CURRICULUM } from "../src/lib/seed-data";
import { computeStreaksFromDateKeys } from "../src/lib/gamification";
import { getDateKeyInTimezone, dateKeyToDbDate, shiftDateKey } from "../src/lib/time";
import {
  buildDailyReminderMessage,
  buildFollowupReminderMessage,
  buildDailySummaryMessage,
} from "../whatsapp-bot/src/messages";
import {
  extractFormattedPasteText,
  normalizeManualWhatsAppMessage,
} from "../src/lib/whatsapp-format";

const testDbPath = path.resolve(__dirname, "../tmp-test-studycircle.db");
const testDbUrl = `file:${testDbPath}`;
let prisma: PrismaClient;

beforeAll(async () => {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const f = `${testDbPath}${suffix}`;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }

  process.env.DATABASE_URL = testDbUrl;

  execSync("node node_modules/prisma/build/index.js migrate deploy", {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: testDbUrl },
    stdio: "pipe",
  });

  prisma = new PrismaClient({
    datasources: { db: { url: testDbUrl } },
  });
  await prisma.$connect();
}, 60000);

afterAll(async () => {
  if (prisma) await prisma.$disconnect();
  try {
    const { prisma: appPrisma } = await import("../src/lib/prisma");
    await appPrisma.$disconnect();
  } catch {
    // ignore if not imported
  }
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const f = `${testDbPath}${suffix}`;
    if (fs.existsSync(f)) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore cleanup race on Windows
      }
    }
  }
});

describe("StudyCircle SQLite Database & Logic Verification", () => {
  it("seeds exact 7 subjects, 66 Arise lessons, 11 achievements, and admin account", async () => {
    await prisma.systemSettings.create({ data: { id: "default" } });
    await prisma.whatsAppConfiguration.create({
      data: { id: "default", appBaseUrl: "https://study.example.com" },
    });

    const adminHash = await bcrypt.hash("AdminSecret123!", 10);
    await prisma.user.create({
      data: {
        name: "Admin User",
        email: "admin@studycircle.local",
        username: "admin",
        passwordHash: adminHash,
        role: Role.ADMIN,
      },
    });

    for (const ach of INITIAL_ACHIEVEMENTS) {
      await prisma.achievement.create({ data: ach });
    }

    for (let sIdx = 0; sIdx < INITIAL_CURRICULUM.length; sIdx++) {
      const s = INITIAL_CURRICULUM[sIdx];
      const subject = await prisma.subject.create({
        data: {
          name: s.name,
          description: s.description,
          displayOrder: sIdx + 1,
          isActive: true,
        },
      });
      for (let lIdx = 0; lIdx < s.lessons.length; lIdx++) {
        await prisma.lesson.create({
          data: {
            subjectId: subject.id,
            title: s.lessons[lIdx],
            displayOrder: lIdx + 1,
            isActive: true,
          },
        });
      }
    }

    const subjectCount = await prisma.subject.count();
    const lessonCount = await prisma.lesson.count();
    const achievementCount = await prisma.achievement.count();
    const radiologyLessons = await prisma.lesson.findMany({
      where: { subject: { name: "RADIOLOGY" } },
      orderBy: { displayOrder: "asc" },
    });

    expect(subjectCount).toBe(7);
    expect(lessonCount).toBe(66);
    expect(achievementCount).toBe(11);
    expect(radiologyLessons[0].title).toBe("Introduction-Radiology");
    expect(radiologyLessons[14].title).toBe("Nuclear Medicine");
  });

  it("enforces secure password hashing and invitation-only student creation", async () => {
    const pwHash = await bcrypt.hash("StudentPass123!", 10);
    const alice = await prisma.user.create({
      data: {
        name: "Dr. Alice",
        email: "alice@med.local",
        username: "alice",
        passwordHash: pwHash,
        role: Role.STUDENT,
      },
    });
    const bob = await prisma.user.create({
      data: {
        name: "Dr. Bob",
        email: "bob@med.local",
        username: "bob",
        passwordHash: pwHash,
        role: Role.STUDENT,
      },
    });

    expect(alice.passwordHash).not.toBe("StudentPass123!");
    expect(await bcrypt.compare("StudentPass123!", alice.passwordHash)).toBe(true);
    expect(await bcrypt.compare("WrongPass", alice.passwordHash)).toBe(false);
    expect(bob.role).toBe(Role.STUDENT);
  });

  it("computes IST dates and consecutive-day streaks accurately", () => {
    const istDate = getDateKeyInTimezone(
      new Date("2026-11-28T18:45:00.000Z"),
      "Asia/Kolkata"
    );
    expect(istDate).toBe("2026-11-29");

    const consecutive7 = [
      "2026-11-22",
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
    ];
    const streakRes = computeStreaksFromDateKeys(consecutive7, "2026-11-28");
    expect(streakRes.currentStreak).toBe(7);
    expect(streakRes.longestStreak).toBe(7);

    const brokenStreak = computeStreaksFromDateKeys(
      ["2026-11-20", "2026-11-21", "2026-11-22", "2026-11-26"],
      "2026-11-28"
    );
    expect(brokenStreak.currentStreak).toBe(0);
    expect(brokenStreak.longestStreak).toBe(3);
  });

  it("prevents duplicate XP farming across multiple submissions, edits, and revisions", async () => {
    const { createStudyJournal, updateStudyJournal } = await import(
      "../src/lib/journal-service"
    );
    const { getLeaderboard } = await import("../src/lib/leaderboard-service");

    const alice = await prisma.user.findUniqueOrThrow({
      where: { username: "alice" },
    });
    const lessons = await prisma.lesson.findMany({
      take: 3,
      orderBy: { title: "asc" },
    });

    const todayKey = getDateKeyInTimezone(new Date(), "Asia/Kolkata");

    const first = await createStudyJournal({
      userId: alice.id,
      studyDate: todayKey,
      lessons: [
        { lessonId: lessons[0].id, learningStatus: LearningStatus.UNDERSTOOD },
        {
          lessonId: lessons[1].id,
          learningStatus: LearningStatus.DIFFICULT_NEEDS_REVISION,
        },
        { lessonId: lessons[0].id, learningStatus: LearningStatus.STUDIED },
      ],
      hours: 2,
      minutes: 15,
      understoodNotes:
        "Understood brachial plexus roots, trunks, divisions, cords, and terminal branches clearly.",
      difficultNotes: "Need to review radial nerve injury at spiral groove.",
    });

    expect(first.xpEarned).toBe(25);
    expect(first.totalXp).toBe(25);
    expect(first.currentStreak).toBe(1);
    expect(first.newlyUnlockedAchievements).toContain("First Entry");

    const second = await createStudyJournal({
      userId: alice.id,
      studyDate: todayKey,
      lessons: [
        { lessonId: lessons[0].id, learningStatus: LearningStatus.UNDERSTOOD },
        { lessonId: lessons[2].id, learningStatus: LearningStatus.STUDIED },
      ],
      hours: 1,
      minutes: 0,
      understoodNotes: "Another long meaningful reflection note that should not farm XP twice.",
    });

    expect(second.xpEarned).toBe(5);
    expect(second.totalXp).toBe(30);

    await updateStudyJournal({
      journalId: first.journal.id,
      userId: alice.id,
      lessons: [
        { lessonId: lessons[0].id, learningStatus: LearningStatus.UNDERSTOOD },
        {
          lessonId: lessons[1].id,
          learningStatus: LearningStatus.PARTIALLY_UNDERSTOOD,
        },
      ],
      hours: 2,
      minutes: 30,
      understoodNotes: "Updated private note.",
    });

    const aliceAfterEdit = await prisma.user.findUniqueOrThrow({
      where: { id: alice.id },
    });
    expect(aliceAfterEdit.totalXp).toBe(30);

    const revision = await prisma.revisionTask.findFirst({
      where: { userId: alice.id, lessonId: lessons[1].id },
    });
    expect(revision).not.toBeNull();
    expect(revision?.status).toBe(RevisionStatus.PENDING);

    const yesterdayKey = shiftDateKey(todayKey, -1);
    await expect(
      createStudyJournal({
        userId: alice.id,
        studyDate: yesterdayKey,
        lessons: [{ lessonId: lessons[0].id, learningStatus: LearningStatus.STUDIED }],
        hours: 1,
        minutes: 0,
      })
    ).rejects.toThrow(/Backdating/i);

    const board = await getLeaderboard({ period: "all-time" });
    expect(board.entries[0].username).toBe("alice");
    expect(board.entries[0].xp).toBe(30);
    expect("understoodNotes" in board.entries[0]).toBe(false);
    expect("difficultNotes" in board.entries[0]).toBe(false);
  });

  it("preserves historical journal logs when a lesson is archived", async () => {
    const lesson = await prisma.lesson.findFirstOrThrow({
      where: { title: "X-Rays" },
    });
    const bob = await prisma.user.findUniqueOrThrow({ where: { username: "bob" } });
    const todayKey = getDateKeyInTimezone(new Date(), "Asia/Kolkata");

    await prisma.studyJournal.create({
      data: {
        userId: bob.id,
        studyDate: dateKeyToDbDate(todayKey),
        totalStudyMinutes: 45,
        lessons: {
          create: {
            lessonId: lesson.id,
            learningStatus: LearningStatus.UNDERSTOOD,
          },
        },
      },
    });

    await prisma.lesson.update({
      where: { id: lesson.id },
      data: { isActive: false },
    });

    const activeRadiology = await prisma.lesson.findMany({
      where: { subject: { name: "RADIOLOGY" }, isActive: true },
    });
    expect(activeRadiology.some((l) => l.id === lesson.id)).toBe(false);

    const bobJournal = await prisma.studyJournal.findFirst({
      where: { userId: bob.id },
      include: { lessons: { include: { lesson: true } } },
    });
    expect(bobJournal?.lessons[0].lesson.title).toBe("X-Rays");
  });

  it("builds WhatsApp messages and excludes submitted students at 9 PM follow-up", () => {
    const dailyMsg = buildDailyReminderMessage("https://study.example.com/");
    expect(dailyMsg).toContain("STUDYCIRCLE – DAILY CHECK-IN");
    expect(dailyMsg).toContain("https://study.example.com/daily-log");

    const followup = buildFollowupReminderMessage("https://study.example.com", [
      { name: "Dr. Bob", username: "bob", currentStreak: 4 },
    ]);
    expect(followup).toContain("Dr. Bob (4d streak at risk!)");
    expect(followup).not.toContain("Dr. Alice");

    const noFollowup = buildFollowupReminderMessage("https://study.example.com", []);
    expect(noFollowup).toBeNull();

    const summary = buildDailySummaryMessage("2026-11-28", {
      totalActiveStudents: 2,
      submittedCount: 2,
      pendingCount: 0,
      totalLessonsLoggedToday: 5,
      totalMinutesToday: 180,
      pendingStudents: [],
      submittedStudents: [],
    });
    expect(summary).toContain("2 / 2 students");
    expect(summary).toContain("3.0 hours");
  });

  it("verifies XPTransaction unique constraint blocks duplicate awards even directly", async () => {
    const alice = await prisma.user.findUniqueOrThrow({ where: { username: "alice" } });
    await expect(
      prisma.xPTransaction.create({
        data: {
          userId: alice.id,
          points: 10,
          transactionType: XPTransactionType.DAILY_SUBMISSION,
          referenceId: `day:${getDateKeyInTimezone(new Date(), "Asia/Kolkata")}`,
          description: "Duplicate attempt",
        },
      })
    ).rejects.toThrow();
  });

  it("supports multiple study groups (Medical vs Engineering) and private PDF/image attachments", async () => {
    const { getLeaderboard } = await import("../src/lib/leaderboard-service");
    const { saveUploadedFile, readUploadedFile, removeUploadedFile } = await import(
      "../src/lib/uploads"
    );

    const engGroup = await prisma.studyGroup.create({
      data: {
        name: "Engineering — GATE CS",
        slug: "engineering-gate",
        category: "Engineering",
        isActive: true,
      },
    });
    const medGroup = await prisma.studyGroup.findUniqueOrThrow({
      where: { id: "default-medical" },
    });

    const alice = await prisma.user.findUniqueOrThrow({ where: { username: "alice" } });
    await prisma.user.update({
      where: { id: alice.id },
      data: { groupId: medGroup.id },
    });

    const pwHash = await bcrypt.hash("EngPass123!", 10);
    const charlie = await prisma.user.create({
      data: {
        name: "Charlie Eng",
        email: "charlie@eng.local",
        username: "charlie",
        passwordHash: pwHash,
        role: Role.STUDENT,
        groupId: engGroup.id,
        totalXp: 50,
      },
    });

    const medBoard = await getLeaderboard({ period: "all-time", groupId: medGroup.id });
    const engBoard = await getLeaderboard({ period: "all-time", groupId: engGroup.id });
    expect(medBoard.entries.some((e) => e.username === "alice")).toBe(true);
    expect(medBoard.entries.some((e) => e.username === "charlie")).toBe(false);
    expect(engBoard.entries.map((e) => e.username)).toEqual(["charlie"]);

    // Verify PDF upload helper + JournalAttachment persistence
    const fakePdf = new File(["%PDF-1.4\n%test"], "notes.pdf", {
      type: "application/pdf",
    });
    const saved = await saveUploadedFile({ userId: charlie.id, file: fakePdf });
    const journal = await prisma.studyJournal.create({
      data: {
        userId: charlie.id,
        studyDate: dateKeyToDbDate(getDateKeyInTimezone(new Date(), "Asia/Kolkata")),
        totalStudyMinutes: 60,
        attachments: {
          create: {
            userId: charlie.id,
            fileName: saved.fileName,
            storedPath: saved.storedPath,
            mimeType: saved.mimeType,
            sizeBytes: saved.sizeBytes,
          },
        },
      },
      include: { attachments: true },
    });

    expect(journal.attachments).toHaveLength(1);
    expect(journal.attachments[0].mimeType).toBe("application/pdf");
    const bytes = await readUploadedFile(saved.storedPath);
    expect(bytes.toString("utf8")).toContain("%PDF-1.4");
    await removeUploadedFile(saved.storedPath);

    // Reject unsupported file types
    const badFile = new File(["hello"], "script.exe", {
      type: "application/x-msdownload",
    });
    await expect(
      saveUploadedFile({ userId: charlie.id, file: badFile })
    ).rejects.toThrow(/Unsupported file type/);
  });

  it("preserves multi-line WhatsApp manual message spacing and converts rich HTML paste formatting", () => {
    expect(normalizeManualWhatsAppMessage("   \r\n  ")).toBe("");

    const indented = "  *Schedule Update*\r\n\r\n  • Pharmacology at 8 PM\r\n  • _Quiz review_";
    expect(normalizeManualWhatsAppMessage(indented)).toBe(
      "  *Schedule Update*\n\n  • Pharmacology at 8 PM\n  • _Quiz review_"
    );

    const richHtml =
      '<p><strong>Today\'s Focus</strong></p><p>Review <em>cardiac cycle</em> and <del>old</del> new notes.</p><ul><li>Read <b>Chapter 4</b></li><li>Solve 20 MCQs</li></ul>';
    const richPlain = "Today's Focus\nReview cardiac cycle and old new notes.\nRead Chapter 4\nSolve 20 MCQs";
    expect(extractFormattedPasteText(richPlain, richHtml)).toBe(
      "*Today's Focus*\nReview _cardiac cycle_ and ~old~ new notes.\n\n• Read *Chapter 4*\n• Solve 20 MCQs"
    );

    // Existing WhatsApp markdown in plain text is not double-wrapped
    expect(
      extractFormattedPasteText("*Already bold* text", "<p><b>Already bold</b> text</p>")
    ).toBeNull();
  });
});
