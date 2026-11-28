-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'STUDENT',
    "avatar" TEXT,
    "bio" TEXT,
    "weeklyGoalLessons" INTEGER NOT NULL DEFAULT 10,
    "weeklyGoalHours" INTEGER NOT NULL DEFAULT 14,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "totalXp" INTEGER NOT NULL DEFAULT 0,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "longestStreak" INTEGER NOT NULL DEFAULT 0,
    "lastStreakDate" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "InvitationCode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'STUDENT',
    "expiresAt" DATETIME,
    "maxUses" INTEGER NOT NULL DEFAULT 1,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Subject" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Lesson" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "subjectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Lesson_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StudyJournal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "studyDate" DATETIME NOT NULL,
    "totalStudyMinutes" INTEGER NOT NULL DEFAULT 0,
    "sessionNotes" TEXT,
    "understoodNotes" TEXT,
    "difficultNotes" TEXT,
    "revisionNotes" TEXT,
    "additionalNotes" TEXT,
    "countsForStreak" BOOLEAN NOT NULL DEFAULT true,
    "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StudyJournal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JournalLesson" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "journalId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "learningStatus" TEXT NOT NULL DEFAULT 'STUDIED',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JournalLesson_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "StudyJournal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JournalLesson_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StudentLessonProgress" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "latestStatus" TEXT NOT NULL,
    "timesStudied" INTEGER NOT NULL DEFAULT 1,
    "firstStudiedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastStudiedAt" DATETIME NOT NULL,
    CONSTRAINT "StudentLessonProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StudentLessonProgress_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RevisionTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "notes" TEXT,
    "scheduledDate" DATETIME NOT NULL,
    "completedAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RevisionTask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RevisionTask_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "XPTransaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "transactionType" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "XPTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Achievement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "criteriaType" TEXT NOT NULL,
    "criteriaValue" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "UserAchievement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "achievementId" TEXT NOT NULL,
    "awardedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserAchievement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "UserAchievement_achievementId_fkey" FOREIGN KEY ("achievementId") REFERENCES "Achievement" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WhatsAppConfiguration" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "groupId" TEXT,
    "groupName" TEXT,
    "reminderTime" TEXT NOT NULL DEFAULT '20:00',
    "followupTime" TEXT NOT NULL DEFAULT '21:00',
    "summaryTime" TEXT NOT NULL DEFAULT '22:30',
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "sendSummary" BOOLEAN NOT NULL DEFAULT true,
    "appBaseUrl" TEXT NOT NULL DEFAULT 'http://localhost:3000',
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "WhatsAppMessageLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "messageType" TEXT NOT NULL,
    "recipientGroup" TEXT NOT NULL,
    "messageBody" TEXT,
    "status" TEXT NOT NULL,
    "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "errorMessage" TEXT
);

-- CreateTable
CREATE TABLE "SystemSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "courseName" TEXT NOT NULL DEFAULT 'Arise Recorded Lectures',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "dailyCutoffHour" INTEGER NOT NULL DEFAULT 23,
    "dailyCutoffMinute" INTEGER NOT NULL DEFAULT 59,
    "allowBackdating" BOOLEAN NOT NULL DEFAULT false,
    "editWindowHours" INTEGER NOT NULL DEFAULT 24,
    "leaderboardMetric" TEXT NOT NULL DEFAULT 'XP',
    "xpDailySubmission" INTEGER NOT NULL DEFAULT 10,
    "xpNewLesson" INTEGER NOT NULL DEFAULT 5,
    "xpMeaningfulReflection" INTEGER NOT NULL DEFAULT 5,
    "xpRevisionCompleted" INTEGER NOT NULL DEFAULT 5,
    "xpStreak7Bonus" INTEGER NOT NULL DEFAULT 25,
    "xpStreak30Bonus" INTEGER NOT NULL DEFAULT 100,
    "minReflectionLength" INTEGER NOT NULL DEFAULT 20,
    "weeklyReportDay" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "details" JSONB,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LeaderboardSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "periodType" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "rankings" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "User_role_isActive_idx" ON "User"("role", "isActive");

-- CreateIndex
CREATE INDEX "User_totalXp_idx" ON "User"("totalXp" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "InvitationCode_code_key" ON "InvitationCode"("code");

-- CreateIndex
CREATE INDEX "Subject_isActive_displayOrder_idx" ON "Subject"("isActive", "displayOrder");

-- CreateIndex
CREATE INDEX "Lesson_subjectId_displayOrder_idx" ON "Lesson"("subjectId", "displayOrder");

-- CreateIndex
CREATE INDEX "Lesson_isActive_idx" ON "Lesson"("isActive");

-- CreateIndex
CREATE INDEX "StudyJournal_userId_studyDate_idx" ON "StudyJournal"("userId", "studyDate" DESC);

-- CreateIndex
CREATE INDEX "StudyJournal_studyDate_idx" ON "StudyJournal"("studyDate");

-- CreateIndex
CREATE INDEX "JournalLesson_lessonId_idx" ON "JournalLesson"("lessonId");

-- CreateIndex
CREATE UNIQUE INDEX "JournalLesson_journalId_lessonId_key" ON "JournalLesson"("journalId", "lessonId");

-- CreateIndex
CREATE INDEX "StudentLessonProgress_userId_latestStatus_idx" ON "StudentLessonProgress"("userId", "latestStatus");

-- CreateIndex
CREATE UNIQUE INDEX "StudentLessonProgress_userId_lessonId_key" ON "StudentLessonProgress"("userId", "lessonId");

-- CreateIndex
CREATE INDEX "RevisionTask_userId_status_scheduledDate_idx" ON "RevisionTask"("userId", "status", "scheduledDate");

-- CreateIndex
CREATE INDEX "XPTransaction_userId_createdAt_idx" ON "XPTransaction"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "XPTransaction_createdAt_idx" ON "XPTransaction"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "XPTransaction_userId_transactionType_referenceId_key" ON "XPTransaction"("userId", "transactionType", "referenceId");

-- CreateIndex
CREATE UNIQUE INDEX "Achievement_slug_key" ON "Achievement"("slug");

-- CreateIndex
CREATE INDEX "UserAchievement_userId_awardedAt_idx" ON "UserAchievement"("userId", "awardedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "UserAchievement_userId_achievementId_key" ON "UserAchievement"("userId", "achievementId");

-- CreateIndex
CREATE INDEX "WhatsAppMessageLog_sentAt_idx" ON "WhatsAppMessageLog"("sentAt" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "LeaderboardSnapshot_periodType_periodKey_key" ON "LeaderboardSnapshot"("periodType", "periodKey");

