import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ATTACHMENTS_PER_JOURNAL = 4;

export const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
};

export function getUploadsRootDir(): string {
  if (process.env.UPLOADS_DIR) {
    return path.resolve(process.env.UPLOADS_DIR);
  }
  const dbUrl = process.env.DATABASE_URL || "";
  if (dbUrl.startsWith("file:/app/data/")) {
    return "/app/data/uploads";
  }
  return path.resolve(process.cwd(), "data", "uploads");
}

export function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name || "attachment");
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "attachment";
}

export async function saveUploadedFile(params: {
  userId: string;
  file: File;
}): Promise<{
  fileName: string;
  storedPath: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const { userId, file } = params;
  const ext = ALLOWED_MIME_TYPES[file.type];
  if (!ext) {
    throw new Error("Unsupported file type. Allowed: JPG, PNG, WEBP, GIF, PDF.");
  }
  if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error("File must be between 1 byte and 5 MB.");
  }

  const root = getUploadsRootDir();
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  const userDir = path.join(root, safeUser);
  await fs.mkdir(userDir, { recursive: true });

  const relativePath = path.join(safeUser, `${randomUUID()}${ext}`);
  const fullPath = path.join(root, relativePath);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(fullPath, buffer);

  return {
    fileName: sanitizeOriginalFilename(file.name),
    storedPath: relativePath,
    mimeType: file.type,
    sizeBytes: buffer.length,
  };
}

export async function readUploadedFile(storedPath: string): Promise<Buffer> {
  const root = getUploadsRootDir();
  const resolved = path.resolve(root, storedPath);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error("Invalid attachment path");
  }
  return fs.readFile(resolved);
}

export async function removeUploadedFile(storedPath: string): Promise<void> {
  try {
    const root = getUploadsRootDir();
    const resolved = path.resolve(root, storedPath);
    if (resolved.startsWith(root + path.sep)) {
      await fs.unlink(resolved);
    }
  } catch {
    // Ignore missing files on cleanup
  }
}
