import { z } from "zod";
import { LearningStatus, LeaderboardMetric, Role } from "@prisma/client";

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Email or username is required"),
  password: z.string().min(1, "Password is required"),
});

export const registerWithInviteSchema = z.object({
  code: z.string().trim().min(4, "Invitation code is required"),
  name: z.string().trim().min(2, "Full name must be at least 2 characters").max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.-]{3,30}$/, "Username must be 3-30 lowercase alphanumeric characters"),
  email: z.string().trim().toLowerCase().email("Valid email is required"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const journalLessonInputSchema = z.object({
  lessonId: z.string().min(1),
  learningStatus: z.nativeEnum(LearningStatus),
});

export const createJournalSchema = z.object({
  studyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)"),
  lessons: z
    .array(journalLessonInputSchema)
    .min(1, "Select at least one lesson you studied"),
  hours: z.number().int().min(0).max(24),
  minutes: z.number().int().min(0).max(59),
  sessionNotes: z.string().max(1500).optional().default(""),
  understoodNotes: z.string().max(4000).optional().default(""),
  difficultNotes: z.string().max(4000).optional().default(""),
  revisionNotes: z.string().max(4000).optional().default(""),
  additionalNotes: z.string().max(4000).optional().default(""),
});

export const updateJournalSchema = z.object({
  lessons: z
    .array(journalLessonInputSchema)
    .min(1, "Select at least one lesson you studied"),
  hours: z.number().int().min(0).max(24),
  minutes: z.number().int().min(0).max(59),
  sessionNotes: z.string().max(1500).optional().default(""),
  understoodNotes: z.string().max(4000).optional().default(""),
  difficultNotes: z.string().max(4000).optional().default(""),
  revisionNotes: z.string().max(4000).optional().default(""),
  additionalNotes: z.string().max(4000).optional().default(""),
});

export const createRevisionSchema = z.object({
  lessonId: z.string().min(1),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(1000).optional().default(""),
});

export const updateRevisionSchema = z.object({
  status: z.enum(["PENDING", "COMPLETED"]).optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(1000).optional(),
  nextIntervalDays: z.number().int().min(1).max(90).optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  bio: z.string().max(300).optional().default(""),
  avatar: z.string().max(255).optional().nullable(),
  examName: z.string().max(100).optional().default(""),
  examDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .or(z.literal(""))
    .optional()
    .default(""),
  weeklyGoalLessons: z.number().int().min(1).max(100),
  weeklyGoalHours: z.number().int().min(1).max(120),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const studyGroupSchema = z.object({
  name: z.string().trim().min(2, "Group name is required").max(80),
  category: z.string().trim().min(2).max(40).default("General"),
  description: z.string().max(300).optional().default(""),
  whatsappGroupId: z.string().max(120).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.-]{3,30}$/),
  password: z.string().min(8).max(128),
  role: z.nativeEnum(Role).default(Role.STUDENT),
  groupId: z.string().optional().nullable(),
});

export const adminUpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  role: z.nativeEnum(Role).optional(),
  groupId: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
  resetPassword: z.string().min(8).max(128).optional(),
});

export const createInviteSchema = z.object({
  maxUses: z.number().int().min(1).max(100).default(1),
  expiresInDays: z.number().int().min(1).max(90).optional(),
  role: z.nativeEnum(Role).default(Role.STUDENT),
  groupId: z.string().optional().nullable(),
});

export const subjectInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  groupId: z.string().optional().nullable(),
  description: z.string().max(500).optional().default(""),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const lessonInputSchema = z.object({
  subjectId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const systemSettingsSchema = z.object({
  courseName: z.string().trim().min(2).max(120),
  timezone: z.string().trim().min(2).max(60),
  dailyCutoffHour: z.number().int().min(0).max(23),
  dailyCutoffMinute: z.number().int().min(0).max(59),
  allowBackdating: z.boolean(),
  editWindowHours: z.number().int().min(1).max(168),
  leaderboardMetric: z.nativeEnum(LeaderboardMetric),
  xpDailySubmission: z.number().int().min(0).max(500),
  xpNewLesson: z.number().int().min(0).max(500),
  xpMeaningfulReflection: z.number().int().min(0).max(500),
  xpRevisionCompleted: z.number().int().min(0).max(500),
  xpStreak7Bonus: z.number().int().min(0).max(1000),
  xpStreak30Bonus: z.number().int().min(0).max(5000),
  minReflectionLength: z.number().int().min(0).max(500),
  weeklyReportDay: z.number().int().min(0).max(6),
});

export const whatsappConfigSchema = z.object({
  groupId: z.string().trim().max(150).nullable().optional(),
  groupName: z.string().trim().max(150).nullable().optional(),
  reminderTime: z.string().regex(/^\d{2}:\d{2}$/),
  followupTime: z.string().regex(/^\d{2}:\d{2}$/),
  summaryTime: z.string().regex(/^\d{2}:\d{2}$/),
  isEnabled: z.boolean(),
  sendSummary: z.boolean(),
  appBaseUrl: z.string().url(),
});
