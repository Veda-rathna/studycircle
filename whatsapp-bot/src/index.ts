import http from "node:http";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  WASocket,
} from "@whiskeysockets/baileys";
import cron, { ScheduledTask } from "node-cron";
import pino from "pino";
import QRCode from "qrcode";
import qrcodeTerminal from "qrcode-terminal";
import {
  buildDailyReminderMessage,
  buildDailySummaryMessage,
  buildFollowupReminderMessage,
  DailyStatsSummary,
} from "./messages";

const logger = pino({ level: process.env.LOG_LEVEL || "info" });

const APP_INTERNAL_URL = (
  process.env.APP_INTERNAL_URL || "http://localhost:3000"
).replace(/\/+$/, "");
const BOT_API_SECRET = process.env.BOT_API_SECRET || "";
const BOT_PORT = Number(process.env.BOT_PORT || 3001);
const AUTH_DIR = path.resolve(process.env.WHATSAPP_AUTH_DIR || "./auth_info");
const DEFAULT_TIMEZONE = process.env.WHATSAPP_TIMEZONE || "Asia/Kolkata";

interface AppWhatsAppPayload {
  timezone: string;
  todayKey: string;
  config: {
    groupId: string | null;
    groupName: string | null;
    reminderTime: string;
    followupTime: string;
    summaryTime: string;
    isEnabled: boolean;
    sendSummary: boolean;
    appBaseUrl: string;
  };
  stats: DailyStatsSummary;
}

let sock: WASocket | null = null;
let connectionState: "connecting" | "qr_ready" | "connected" | "disconnected" =
  "disconnected";
let currentQrDataUrl: string | null = null;
let connectedPhone: string | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;

let scheduledTasks: ScheduledTask[] = [];
let activeCronSignature = "";

function verifyAuth(req: http.IncomingMessage): boolean {
  if (!BOT_API_SECRET || BOT_API_SECRET.length < 8) return false;
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return false;
  const token = header.slice(7).trim();
  if (token.length !== BOT_API_SECRET.length) return false;
  return timingSafeEqual(Buffer.from(token), Buffer.from(BOT_API_SECRET));
}

async function fetchAppState(): Promise<AppWhatsAppPayload | null> {
  try {
    const res = await fetch(`${APP_INTERNAL_URL}/api/internal/whatsapp`, {
      headers: { Authorization: `Bearer ${BOT_API_SECRET}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      logger.error({ status: res.status }, "Failed to fetch app WhatsApp state");
      return null;
    }
    return (await res.json()) as AppWhatsAppPayload;
  } catch (err) {
    logger.error({ err }, "Error contacting StudyCircle web app");
    return null;
  }
}

async function reportDeliveryLog(payload: {
  messageType:
    | "DAILY_REMINDER"
    | "FOLLOWUP_REMINDER"
    | "DAILY_SUMMARY"
    | "TEST_MESSAGE";
  recipientGroup: string;
  messageBody?: string;
  status: "SENT" | "FAILED" | "SKIPPED";
  errorMessage?: string;
}) {
  try {
    await fetch(`${APP_INTERNAL_URL}/api/internal/whatsapp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${BOT_API_SECRET}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    logger.error({ err }, "Failed to report delivery log to web app");
  }
}

async function sendGroupMessage(
  messageType:
    | "DAILY_REMINDER"
    | "FOLLOWUP_REMINDER"
    | "DAILY_SUMMARY"
    | "TEST_MESSAGE",
  groupId: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  if (!sock || connectionState !== "connected") {
    const errMsg = "WhatsApp client is not connected";
    await reportDeliveryLog({
      messageType,
      recipientGroup: groupId || "unconfigured",
      messageBody: text,
      status: "FAILED",
      errorMessage: errMsg,
    });
    return { ok: false, error: errMsg };
  }

  try {
    await sock.sendMessage(groupId, { text });
    await reportDeliveryLog({
      messageType,
      recipientGroup: groupId,
      messageBody: text,
      status: "SENT",
    });
    logger.info({ messageType, groupId }, "WhatsApp message sent");
    return { ok: true };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unknown send error";
    logger.error({ err, messageType, groupId }, "Failed to send WhatsApp message");
    await reportDeliveryLog({
      messageType,
      recipientGroup: groupId,
      messageBody: text,
      status: "FAILED",
      errorMessage: errMsg,
    });
    return { ok: false, error: errMsg };
  }
}

async function runDailyReminder(manual = false) {
  const data = await fetchAppState();
  if (!data) return { ok: false, error: "Web app unreachable" };
  if (!manual && !data.config.isEnabled) {
    return { ok: true, skipped: true };
  }
  const groupId = data.config.groupId || process.env.WHATSAPP_GROUP_ID;
  if (!groupId) {
    await reportDeliveryLog({
      messageType: "DAILY_REMINDER",
      recipientGroup: "unconfigured",
      status: "FAILED",
      errorMessage: "No WhatsApp target group ID configured",
    });
    return { ok: false, error: "No WhatsApp target group ID configured" };
  }
  const text = buildDailyReminderMessage(data.config.appBaseUrl);
  return sendGroupMessage("DAILY_REMINDER", groupId, text);
}

async function runFollowupReminder(manual = false) {
  const data = await fetchAppState();
  if (!data) return { ok: false, error: "Web app unreachable" };
  if (!manual && !data.config.isEnabled) {
    return { ok: true, skipped: true };
  }
  const groupId = data.config.groupId || process.env.WHATSAPP_GROUP_ID;
  if (!groupId) {
    return { ok: false, error: "No WhatsApp target group ID configured" };
  }

  const text = buildFollowupReminderMessage(
    data.config.appBaseUrl,
    data.stats.pendingStudents
  );
  if (!text) {
    await reportDeliveryLog({
      messageType: "FOLLOWUP_REMINDER",
      recipientGroup: groupId,
      status: "SKIPPED",
      errorMessage: "All active students already submitted today",
    });
    return { ok: true, message: "Skipped: all students already submitted today." };
  }

  return sendGroupMessage("FOLLOWUP_REMINDER", groupId, text);
}

async function runDailySummary(manual = false) {
  const data = await fetchAppState();
  if (!data) return { ok: false, error: "Web app unreachable" };
  if (!manual && (!data.config.isEnabled || !data.config.sendSummary)) {
    return { ok: true, skipped: true };
  }
  const groupId = data.config.groupId || process.env.WHATSAPP_GROUP_ID;
  if (!groupId) {
    return { ok: false, error: "No WhatsApp target group ID configured" };
  }

  const text = buildDailySummaryMessage(data.todayKey, data.stats);
  return sendGroupMessage("DAILY_SUMMARY", groupId, text);
}

function timeToCron(hhmm: string, fallback: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm || "");
  if (!m) return fallback;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return fallback;
  return `${minute} ${hour} * * *`;
}

async function syncSchedules() {
  const data = await fetchAppState();
  const tz = data?.timezone || DEFAULT_TIMEZONE;
  const reminderCron = data
    ? timeToCron(data.config.reminderTime, "0 20 * * *")
    : process.env.WHATSAPP_REMINDER_CRON || "0 20 * * *";
  const followupCron = data
    ? timeToCron(data.config.followupTime, "0 21 * * *")
    : process.env.WHATSAPP_FOLLOWUP_CRON || "0 21 * * *";
  const summaryCron = data
    ? timeToCron(data.config.summaryTime, "30 22 * * *")
    : process.env.WHATSAPP_SUMMARY_CRON || "30 22 * * *";

  const signature = `${tz}|${reminderCron}|${followupCron}|${summaryCron}`;
  if (signature === activeCronSignature) return;

  for (const task of scheduledTasks) {
    task.stop();
  }
  scheduledTasks = [];

  scheduledTasks.push(
    cron.schedule(
      reminderCron,
      () => {
        void runDailyReminder(false);
      },
      { timezone: tz }
    ),
    cron.schedule(
      followupCron,
      () => {
        void runFollowupReminder(false);
      },
      { timezone: tz }
    ),
    cron.schedule(
      summaryCron,
      () => {
        void runDailySummary(false);
      },
      { timezone: tz }
    )
  );

  activeCronSignature = signature;
  logger.info(
    { tz, reminderCron, followupCron, summaryCron },
    "Configured IST WhatsApp reminder schedules"
  );
}

async function startBaileys() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  connectionState = "connecting";
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: "silent" }),
    printQRInTerminal: false,
    browser: ["StudyCircle", "Chrome", "1.0.0"],
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      connectionState = "qr_ready";
      qrcodeTerminal.generate(qr, { small: true });
      try {
        currentQrDataUrl = await QRCode.toDataURL(qr, { width: 260, margin: 1 });
      } catch {
        currentQrDataUrl = null;
      }
      logger.info("New WhatsApp QR code generated. Scan from Admin Console or logs.");
    }

    if (connection === "open") {
      connectionState = "connected";
      currentQrDataUrl = null;
      connectedPhone = sock?.user?.id?.split(":")[0] ?? null;
      logger.info({ phone: connectedPhone }, "WhatsApp Bot connected");
    }

    if (connection === "close") {
      connectionState = "disconnected";
      const statusCode = (
        lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
      )?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;
      logger.warn({ statusCode, loggedOut }, "WhatsApp connection closed");

      if (!loggedOut) {
        reconnectTimer = setTimeout(() => {
          void startBaileys();
        }, 5000);
      }
    }
  });
}

async function getJoinedGroups(): Promise<Array<{ id: string; subject: string }>> {
  if (!sock || connectionState !== "connected") return [];
  try {
    const groupsMap = await sock.groupFetchAllParticipating();
    return Object.values(groupsMap).map((g) => ({
      id: g.id,
      subject: g.subject,
    }));
  } catch {
    return [];
  }
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function startControlServer() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://localhost:${BOT_PORT}`);

    if (url.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", state: connectionState }));
      return;
    }

    if (!verifyAuth(req)) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/status") {
      const groups = await getJoinedGroups();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          connected: connectionState === "connected",
          state: connectionState,
          qrDataUrl: currentQrDataUrl,
          phoneNumber: connectedPhone,
          groups,
        })
      );
      return;
    }

    if (req.method === "POST" && url.pathname === "/reload-config") {
      await syncSchedules();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ reloaded: true }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/reconnect") {
      void startBaileys();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ reconnecting: true }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/send-test") {
      const body = await readJsonBody(req);
      const data = await fetchAppState();
      const groupId = data?.config.groupId || process.env.WHATSAPP_GROUP_ID;
      if (!groupId) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "No WhatsApp group ID configured." }));
        return;
      }
      const normalizedMessage =
        typeof body.message === "string"
          ? body.message.replace(/\r\n?/g, "\n")
          : "";
      const customText =
        normalizedMessage.trim().length > 0
          ? normalizedMessage
          : `✅ StudyCircle Test Message\n\nWhatsApp bot connection verified. Daily logger link:\n${(
              data?.config.appBaseUrl || "http://localhost:3000"
            ).replace(/\/+$/, "")}/daily-log`;

      const result = await sendGroupMessage("TEST_MESSAGE", groupId, customText);
      res.writeHead(result.ok ? 200 : 500, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify(
          result.ok
            ? { ok: true, message: "Test message sent to WhatsApp group." }
            : { error: result.error }
        )
      );
      return;
    }

    if (req.method === "POST" && url.pathname === "/trigger_reminder") {
      const result = await runDailyReminder(true);
      res.writeHead(result.ok ? 200 : 400, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
      return;
    }

    if (req.method === "POST" && url.pathname === "/trigger_followup") {
      const result = await runFollowupReminder(true);
      res.writeHead(result.ok ? 200 : 400, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
      return;
    }

    if (req.method === "POST" && url.pathname === "/trigger_summary") {
      const result = await runDailySummary(true);
      res.writeHead(result.ok ? 200 : 400, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  server.listen(BOT_PORT, "0.0.0.0", () => {
    logger.info({ port: BOT_PORT }, "WhatsApp bot control server listening");
  });
}

async function main() {
  if (!BOT_API_SECRET || BOT_API_SECRET.length < 8) {
    logger.warn(
      "BOT_API_SECRET is not set or too short; internal HTTP calls will fail until configured."
    );
  }

  startControlServer();
  await syncSchedules();
  // Periodically resync schedule configuration from web app every 5 minutes
  setInterval(() => {
    void syncSchedules();
  }, 5 * 60 * 1000);

  await startBaileys();
}

main().catch((err) => {
  logger.error({ err }, "Fatal WhatsApp bot error");
  process.exit(1);
});
