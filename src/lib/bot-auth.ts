import { timingSafeEqual } from "crypto";

/**
 * Verifies the shared bearer secret between the Next.js app and the WhatsApp bot service.
 */
export function verifyBotSecret(request: Request): boolean {
  const secret = process.env.BOT_API_SECRET;
  if (!secret || secret.length < 8) return false;

  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return false;

  const token = authHeader.slice(7).trim();
  if (token.length !== secret.length) return false;

  return timingSafeEqual(Buffer.from(token), Buffer.from(secret));
}
