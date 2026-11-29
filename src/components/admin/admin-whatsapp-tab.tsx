"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Loader2,
  MessageSquare,
  QrCode,
  RefreshCw,
  Save,
  Send,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { extractFormattedPasteText } from "@/lib/whatsapp-format";

export interface WhatsAppConfigPayload {
  groupId: string | null;
  groupName: string | null;
  reminderTime: string;
  followupTime: string;
  summaryTime: string;
  isEnabled: boolean;
  sendSummary: boolean;
  appBaseUrl: string;
}

export interface WhatsAppBotStatus {
  connected: boolean;
  state: string;
  qrDataUrl: string | null;
  phoneNumber: string | null;
  groups: Array<{ id: string; subject: string }>;
  error?: string;
}

export interface WhatsAppLogRow {
  id: string;
  messageType: string;
  recipientGroup: string;
  status: "SENT" | "FAILED" | "SKIPPED";
  sentAt: string;
  errorMessage: string | null;
}

export function AdminWhatsAppTab({
  initialConfig,
  initialStatus,
  initialLogs,
}: {
  initialConfig: WhatsAppConfigPayload;
  initialStatus: WhatsAppBotStatus;
  initialLogs: WhatsAppLogRow[];
}) {
  const [config, setConfig] = useState(initialConfig);
  const [botStatus, setBotStatus] = useState(initialStatus);
  const [logs, setLogs] = useState(initialLogs);
  const [testMessage, setTestMessage] = useState("");
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function refreshState() {
    setLoadingAction("refresh");
    const res = await fetch("/api/admin/whatsapp");
    if (res.ok) {
      const data = await res.json();
      setConfig(data.config);
      setBotStatus(data.botStatus);
      setLogs(data.logs);
    }
    setLoadingAction(null);
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setLoadingAction("save");
    setMsg(null);
    const res = await fetch("/api/admin/whatsapp", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    });
    const data = await res.json();
    if (res.ok) {
      setConfig(data.config);
      setMsg({ type: "ok", text: "WhatsApp reminder schedule saved and synced." });
    } else {
      setMsg({ type: "err", text: data.error || "Failed to save config." });
    }
    setLoadingAction(null);
  }

  async function triggerBotAction(action: string, extraBody?: Record<string, string>) {
    setLoadingAction(action);
    setMsg(null);
    const res = await fetch("/api/admin/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extraBody }),
    });
    const data = await res.json();
    if (res.ok) {
      setMsg({ type: "ok", text: data.message || `Action ${action} executed.` });
      await refreshState();
    } else {
      setMsg({ type: "err", text: data.error || `Action ${action} failed.` });
    }
    setLoadingAction(null);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200/90">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
        <div>
          <p className="font-semibold text-amber-950 dark:text-amber-200">
            Unofficial WhatsApp Web notice (Baileys)
          </p>
          <p className="mt-0.5">
            The standalone WhatsApp bot uses Baileys (WhatsApp Web protocol), which is not officially supported by Meta/WhatsApp, may disconnect occasionally, and carries account-ban risk if abused. For high-reliability official deployments, replace the bot transport with the approved WhatsApp Business Cloud API.
          </p>
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-md border px-4 py-3 text-sm ${
            msg.type === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Connection Status & QR Pairing */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                {botStatus.connected ? (
                  <Wifi className="h-4 w-4 text-emerald-500" />
                ) : (
                  <WifiOff className="h-4 w-4 text-amber-500" />
                )}
                WhatsApp bot connection
              </CardTitle>
              <CardDescription>
                State: <span className="font-mono">{botStatus.state}</span>
                {botStatus.phoneNumber ? ` · Paired: ${botStatus.phoneNumber}` : ""}
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={refreshState}>
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    loadingAction === "refresh" ? "animate-spin" : ""
                  }`}
                />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => triggerBotAction("reconnect")}
                disabled={loadingAction === "reconnect"}
              >
                Reconnect
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {botStatus.connected ? (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200">
                WhatsApp session is authenticated and ready to deliver scheduled reminders.
              </div>
            ) : botStatus.qrDataUrl ? (
              <div className="flex flex-col items-center gap-3 rounded-md border border-border bg-white p-4 text-slate-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={botStatus.qrDataUrl}
                  alt="Scan WhatsApp QR Code"
                  className="h-52 w-52"
                />
                <p className="text-xs font-medium text-center">
                  Open WhatsApp → Linked Devices → Link a Device and scan this QR code.
                </p>
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-border p-6 text-center space-y-2 text-sm text-muted-foreground">
                <QrCode className="h-7 w-7 mx-auto" />
                <p>
                  {botStatus.error ||
                    "Waiting for QR code or bot container connection..."}
                </p>
              </div>
            )}

            {/* Manual Message & Trigger */}
            <div className="space-y-3 pt-2 border-t border-border/60">
              <div className="space-y-1">
                <Label htmlFor="manual-whatsapp-message">Send manual message</Label>
                <p className="text-xs text-muted-foreground">
                  Supports multi-line announcements, indentation, and WhatsApp formatting (
                  <code className="font-mono">*bold*</code>,{" "}
                  <code className="font-mono">_italic_</code>,{" "}
                  <code className="font-mono">~strike~</code>). Leave empty to send the default connection test.
                </p>
              </div>
              <Textarea
                id="manual-whatsapp-message"
                rows={7}
                className="min-h-[176px] resize-y whitespace-pre-wrap leading-relaxed"
                placeholder={"Paste or write a formatted message for your WhatsApp group...\n\nLine breaks, spacing, bullets, and pasted rich-text formatting are preserved."}
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                onPaste={(e) => {
                  const html = e.clipboardData.getData("text/html");
                  const plain = e.clipboardData.getData("text/plain");
                  const converted = extractFormattedPasteText(plain, html);
                  if (converted === null) return;

                  e.preventDefault();
                  const el = e.currentTarget;
                  const start = el.selectionStart ?? testMessage.length;
                  const end = el.selectionEnd ?? testMessage.length;
                  const nextValue =
                    testMessage.slice(0, start) +
                    converted +
                    testMessage.slice(end);
                  setTestMessage(nextValue);

                  const nextCaret = start + converted.length;
                  requestAnimationFrame(() => {
                    el.selectionStart = nextCaret;
                    el.selectionEnd = nextCaret;
                  });
                }}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-[11px] font-mono text-muted-foreground">
                  <span>
                    {testMessage.length} chars ·{" "}
                    {testMessage ? testMessage.split(/\r\n?|\n/).length : 0} lines
                  </span>
                  {testMessage.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTestMessage("")}
                      className="font-sans text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <Button
                  type="button"
                  onClick={() => triggerBotAction("send_test", { message: testMessage })}
                  disabled={!botStatus.connected || loadingAction === "send_test"}
                >
                  {loadingAction === "send_test" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Send message
                </Button>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!botStatus.connected || loadingAction !== null}
                  onClick={() => triggerBotAction("trigger_reminder")}
                >
                  Trigger 8 PM Check-In
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!botStatus.connected || loadingAction !== null}
                  onClick={() => triggerBotAction("trigger_followup")}
                >
                  Trigger 9 PM Follow-Up
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!botStatus.connected || loadingAction !== null}
                  onClick={() => triggerBotAction("trigger_summary")}
                >
                  Trigger 10:30 PM Summary
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Reminder Schedule & Group Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquare className="h-4 w-4 text-primary" />
              Reminder Schedule &amp; Group Target
            </CardTitle>
            <CardDescription>
              All scheduled jobs run in Asia/Kolkata (IST).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveConfig} className="space-y-4">
              {botStatus.groups && botStatus.groups.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Select Discovered WhatsApp Group</Label>
                  <select
                    value={config.groupId || ""}
                    onChange={(e) => {
                      const g = botStatus.groups.find((x) => x.id === e.target.value);
                      setConfig({
                        ...config,
                        groupId: e.target.value || null,
                        groupName: g?.subject ?? config.groupName,
                      });
                    }}
                    className="h-10 w-full rounded-lg border border-input bg-background/80 px-3 text-sm"
                  >
                    <option value="">-- Choose a WhatsApp Group --</option>
                    {botStatus.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.subject} ({g.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Target WhatsApp Group ID (JID)</Label>
                <Input
                  placeholder="120363XXXXXXXXXX@g.us"
                  value={config.groupId ?? ""}
                  onChange={(e) =>
                    setConfig({ ...config, groupId: e.target.value || null })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label>Public App Base URL (for reminder links)</Label>
                <Input
                  type="url"
                  value={config.appBaseUrl}
                  onChange={(e) =>
                    setConfig({ ...config, appBaseUrl: e.target.value })
                  }
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>Daily Check-In</Label>
                  <Input
                    type="time"
                    value={config.reminderTime}
                    onChange={(e) =>
                      setConfig({ ...config, reminderTime: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>9 PM Follow-Up</Label>
                  <Input
                    type="time"
                    value={config.followupTime}
                    onChange={(e) =>
                      setConfig({ ...config, followupTime: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Daily Summary</Label>
                  <Input
                    type="time"
                    value={config.summaryTime}
                    onChange={(e) =>
                      setConfig({ ...config, summaryTime: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.isEnabled}
                    onChange={(e) =>
                      setConfig({ ...config, isEnabled: e.target.checked })
                    }
                    className="h-4 w-4"
                  />
                  <span>Enable automated WhatsApp reminders</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.sendSummary}
                    onChange={(e) =>
                      setConfig({ ...config, sendSummary: e.target.checked })
                    }
                    className="h-4 w-4"
                  />
                  <span>Send nightly group completion summary</span>
                </label>
              </div>

              <Button type="submit" disabled={loadingAction === "save"}>
                {loadingAction === "save" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save WhatsApp Config
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Delivery Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Message Delivery Logs</CardTitle>
          <CardDescription>
            Recent scheduled reminders, follow-ups, and delivery failures
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {logs.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No WhatsApp messages logged yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/70 text-left text-xs uppercase text-muted-foreground">
                    <th className="py-3 px-4">Time (IST)</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Recipient</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(l.sentAt).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs">{l.messageType}</td>
                      <td className="py-2.5 px-4 font-mono text-xs">{l.recipientGroup}</td>
                      <td className="py-2.5 px-4">
                        <Badge
                          variant={
                            l.status === "SENT"
                              ? "success"
                              : l.status === "FAILED"
                              ? "destructive"
                              : "outline"
                          }
                        >
                          {l.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-muted-foreground">
                        {l.errorMessage || "Delivered"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
