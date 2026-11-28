-- CreateTable: StudyGroup
CREATE TABLE "StudyGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "description" TEXT,
    "whatsappGroupId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "StudyGroup_slug_key" ON "StudyGroup"("slug");
CREATE INDEX "StudyGroup_isActive_idx" ON "StudyGroup"("isActive");

-- Seed default Medical group so existing subjects & students stay linked seamlessly
INSERT INTO "StudyGroup" ("id", "name", "slug", "category", "description", "isActive", "updatedAt")
VALUES ('default-medical', 'Medical — Arise Lectures', 'medical-arise', 'Medical', 'Primary medical study accountability group', true, CURRENT_TIMESTAMP);

-- CreateTable: JournalAttachment
CREATE TABLE "JournalAttachment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "journalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "storedPath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JournalAttachment_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "StudyJournal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JournalAttachment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "JournalAttachment_journalId_idx" ON "JournalAttachment"("journalId");
CREATE INDEX "JournalAttachment_userId_idx" ON "JournalAttachment"("userId");

-- AlterTable: User (add groupId, examName, examDate)
ALTER TABLE "User" ADD COLUMN "groupId" TEXT REFERENCES "StudyGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "User" ADD COLUMN "examName" TEXT;
ALTER TABLE "User" ADD COLUMN "examDate" DATETIME;
CREATE INDEX "User_groupId_isActive_idx" ON "User"("groupId", "isActive");

UPDATE "User" SET "groupId" = 'default-medical' WHERE "role" = 'STUDENT' AND "groupId" IS NULL;

-- AlterTable: InvitationCode (add groupId)
ALTER TABLE "InvitationCode" ADD COLUMN "groupId" TEXT REFERENCES "StudyGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: Subject (add groupId)
ALTER TABLE "Subject" ADD COLUMN "groupId" TEXT REFERENCES "StudyGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Subject_groupId_isActive_displayOrder_idx" ON "Subject"("groupId", "isActive", "displayOrder");

UPDATE "Subject" SET "groupId" = 'default-medical' WHERE "groupId" IS NULL;
