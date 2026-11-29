import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { whatsappConfigSchema } from "@/lib/validations";
import { normalizeManualWhatsAppMessage } from "@/lib/whatsapp-format";

export const dynamic = "force-dynamic";

async function queryBot(
  path: string,
  options?: { method?: string; body?: unknown }
) {
  const botUrl = process.env.WHATSAPP_BOT_URL || "http://localhost:3001";
  const secret = process.env.BOT_API_SECRET || "";

  try {
    const res = await fetch(`${botUrl}${path}`, {
      method: options?.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
      },
      body: options?.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(6000),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: {
        status: "unreachable",
        error: err instanceof Error ? err.message : "Bot service unreachable",
      },
    };
  }
}

export async function GET() {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [config, logs, botStatus] = await Promise.all([
    prisma.whatsAppConfiguration.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        appBaseUrl: process.env.APP_BASE_URL || "http://localhost:3000",
      },
    }),
    prisma.whatsAppMessageLog.findMany({
      orderBy: { sentAt: "desc" },
      take: 30,
    }),
    queryBot("/status"),
  ]);

  return NextResponse.json({
    config,
    logs: logs.map((l) => ({
      ...l,
      sentAt: l.sentAt.toISOString(),
    })),
    botStatus: botStatus.ok
      ? botStatus.data
      : {
          connected: false,
          state: "unreachable",
          qrDataUrl: null,
          phoneNumber: null,
          groups: [],
          error: botStatus.data?.error ?? "WhatsApp bot service is offline",
        },
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = whatsappConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid WhatsApp configuration" },
        { status: 400 }
      );
    }

    const updated = await prisma.whatsAppConfiguration.upsert({
      where: { id: "default" },
      update: {
        groupId: parsed.data.groupId || null,
        groupName: parsed.data.groupName || null,
        reminderTime: parsed.data.reminderTime,
        followupTime: parsed.data.followupTime,
        summaryTime: parsed.data.summaryTime,
        isEnabled: parsed.data.isEnabled,
        sendSummary: parsed.data.sendSummary,
        appBaseUrl: parsed.data.appBaseUrl,
      },
      create: {
        id: "default",
        groupId: parsed.data.groupId || null,
        groupName: parsed.data.groupName || null,
        reminderTime: parsed.data.reminderTime,
        followupTime: parsed.data.followupTime,
        summaryTime: parsed.data.summaryTime,
        isEnabled: parsed.data.isEnabled,
        sendSummary: parsed.data.sendSummary,
        appBaseUrl: parsed.data.appBaseUrl,
      },
    });

    // Notify bot to reload schedules immediately
    await queryBot("/reload-config", { method: "POST" });

    return NextResponse.json({ config: updated });
  } catch (err) {
    console.error("Update WhatsApp config error:", err);
    return NextResponse.json(
      { error: "Failed to save WhatsApp configuration" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();
  const action = body?.action as string;

  if (action === "send_test") {
    const message =
      typeof body?.message === "string"
        ? normalizeManualWhatsAppMessage(body.message)
        : "";
    const res = await queryBot("/send-test", {
      method: "POST",
      body: { message },
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: res.data?.error || "Failed to send test message via bot" },
        { status: res.status }
      );
    }
    return NextResponse.json(res.data);
  }

  if (action === "trigger_reminder" || action === "trigger_followup" || action === "trigger_summary") {
    const res = await queryBot(`/${action}`, { method: "POST" });
    if (!res.ok) {
      return NextResponse.json(
        { error: res.data?.error || "Bot action failed" },
        { status: res.status }
      );
    }
    return NextResponse.json(res.data);
  }

  if (action === "reconnect") {
    const res = await queryBot("/reconnect", { method: "POST" });
    return NextResponse.json(res.data, { status: res.ok ? 200 : res.status });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
