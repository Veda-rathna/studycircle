import { NextResponse } from "next/server";
import {
  MessageDeliveryStatus,
  Role,
  WhatsAppMessageType,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyBotSecret } from "@/lib/bot-auth";
import { dateKeyToDbDate, getDateKeyInTimezone } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!verifyBotSecret(request)) {
    return NextResponse.json({ error: "Unauthorized bot request" }, { status: 401 });
  }

  const [config, settings] = await Promise.all([
    prisma.whatsAppConfiguration.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        appBaseUrl: process.env.APP_BASE_URL || "http://localhost:3000",
      },
    }),
    prisma.systemSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    }),
  ]);

  const timezone = settings.timezone || "Asia/Kolkata";
  const todayKey = getDateKeyInTimezone(new Date(), timezone);
  const todayDbDate = dateKeyToDbDate(todayKey);

  const [activeStudents, todayJournals] = await Promise.all([
    prisma.user.findMany({
      where: { isActive: true, role: Role.STUDENT },
      select: {
        id: true,
        name: true,
        username: true,
        currentStreak: true,
        totalXp: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.studyJournal.findMany({
      where: { studyDate: todayDbDate },
      select: {
        userId: true,
        totalStudyMinutes: true,
        lessons: { select: { lessonId: true } },
      },
    }),
  ]);

  const submittedIds = new Set(todayJournals.map((j) => j.userId));
  const pendingStudents = activeStudents.filter((s) => !submittedIds.has(s.id));
  const submittedStudents = activeStudents.filter((s) => submittedIds.has(s.id));

  const totalLessonsLoggedToday = todayJournals.reduce(
    (sum, j) => sum + j.lessons.length,
    0
  );
  const totalMinutesToday = todayJournals.reduce(
    (sum, j) => sum + j.totalStudyMinutes,
    0
  );

  return NextResponse.json({
    timezone,
    todayKey,
    config,
    stats: {
      totalActiveStudents: activeStudents.length,
      submittedCount: submittedStudents.length,
      pendingCount: pendingStudents.length,
      totalLessonsLoggedToday,
      totalMinutesToday,
      submittedStudents: submittedStudents.map((s) => ({
        name: s.name,
        username: s.username,
        currentStreak: s.currentStreak,
      })),
      pendingStudents: pendingStudents.map((s) => ({
        name: s.name,
        username: s.username,
        currentStreak: s.currentStreak,
      })),
    },
  });
}

export async function POST(request: Request) {
  if (!verifyBotSecret(request)) {
    return NextResponse.json({ error: "Unauthorized bot request" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const messageType = body?.messageType as WhatsAppMessageType;
    const status = body?.status as MessageDeliveryStatus;

    if (
      !(messageType in WhatsAppMessageType) ||
      !(status in MessageDeliveryStatus)
    ) {
      return NextResponse.json({ error: "Invalid log enum values" }, { status: 400 });
    }

    const log = await prisma.whatsAppMessageLog.create({
      data: {
        messageType,
        recipientGroup: String(body?.recipientGroup || "unconfigured"),
        messageBody: body?.messageBody ? String(body.messageBody) : null,
        status,
        errorMessage: body?.errorMessage ? String(body.errorMessage) : null,
      },
    });

    return NextResponse.json({ log }, { status: 201 });
  } catch (err) {
    console.error("Bot log POST error:", err);
    return NextResponse.json({ error: "Failed to save log" }, { status: 500 });
  }
}
