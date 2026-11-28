import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { INITIAL_ACHIEVEMENTS, INITIAL_CURRICULUM } from "../src/lib/seed-data";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding StudyCircle database...");

  await prisma.systemSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      courseName: "Arise Recorded Lectures",
      timezone: "Asia/Kolkata",
      dailyCutoffHour: 23,
      dailyCutoffMinute: 59,
      allowBackdating: false,
      editWindowHours: 24,
      leaderboardMetric: "XP",
      xpDailySubmission: 10,
      xpNewLesson: 5,
      xpMeaningfulReflection: 5,
      xpRevisionCompleted: 5,
      xpStreak7Bonus: 25,
      xpStreak30Bonus: 100,
      minReflectionLength: 20,
      weeklyReportDay: 0,
    },
  });

  await prisma.whatsAppConfiguration.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      groupId: process.env.WHATSAPP_GROUP_ID || null,
      reminderTime: "20:00",
      followupTime: "21:00",
      summaryTime: "22:30",
      isEnabled: true,
      sendSummary: true,
      appBaseUrl: process.env.APP_BASE_URL || "http://localhost:3000",
    },
  });

  const defaultMedicalGroup = await prisma.studyGroup.upsert({
    where: { slug: "medical-arise" },
    update: {},
    create: {
      id: "default-medical",
      name: "Medical — Arise Lectures",
      slug: "medical-arise",
      category: "Medical",
      description: "Primary medical study accountability group",
      isActive: true,
    },
  });

  const existingAdmin = await prisma.user.findFirst({
    where: { role: Role.ADMIN },
  });

  if (!existingAdmin) {
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || "ChangeMeAdmin123!";
    const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@studycircle.local";
    const adminUsername = process.env.SEED_ADMIN_USERNAME || "admin";
    const adminName = process.env.SEED_ADMIN_NAME || "StudyCircle Admin";
    const passwordHash = await bcrypt.hash(adminPassword, 12);

    await prisma.user.create({
      data: {
        name: adminName,
        email: adminEmail.toLowerCase(),
        username: adminUsername.toLowerCase(),
        passwordHash,
        role: Role.ADMIN,
        isActive: true,
      },
    });
    console.log(`Created initial admin account (${adminUsername} / ${adminEmail}).`);
  }

  for (const ach of INITIAL_ACHIEVEMENTS) {
    await prisma.achievement.upsert({
      where: { slug: ach.slug },
      update: {
        name: ach.name,
        description: ach.description,
        icon: ach.icon,
        criteriaType: ach.criteriaType,
        criteriaValue: ach.criteriaValue,
      },
      create: ach,
    });
  }

  const existingSubjectCount = await prisma.subject.count();
  if (existingSubjectCount === 0) {
    let totalLessons = 0;
    for (let sIdx = 0; sIdx < INITIAL_CURRICULUM.length; sIdx++) {
      const subjectData = INITIAL_CURRICULUM[sIdx];
      const subject = await prisma.subject.create({
        data: {
          groupId: defaultMedicalGroup.id,
          name: subjectData.name,
          description: subjectData.description,
          displayOrder: sIdx + 1,
          isActive: true,
        },
      });

      for (let lIdx = 0; lIdx < subjectData.lessons.length; lIdx++) {
        await prisma.lesson.create({
          data: {
            subjectId: subject.id,
            title: subjectData.lessons[lIdx],
            displayOrder: lIdx + 1,
            isActive: true,
          },
        });
        totalLessons++;
      }
    }
    console.log(
      `Seeded ${INITIAL_CURRICULUM.length} subjects and ${totalLessons} lessons.`
    );
  } else {
    // Ensure any existing unassigned subjects belong to the default group
    await prisma.subject.updateMany({
      where: { groupId: null },
      data: { groupId: defaultMedicalGroup.id },
    });
  }

  console.log("Database seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Error seeding database:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
