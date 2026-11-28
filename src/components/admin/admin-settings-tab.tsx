"use client";

import React, { useState } from "react";
import { Award, Loader2, Save, Settings2, Zap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export interface SystemSettingsPayload {
  courseName: string;
  timezone: string;
  dailyCutoffHour: number;
  dailyCutoffMinute: number;
  allowBackdating: boolean;
  editWindowHours: number;
  leaderboardMetric: "XP" | "LESSONS" | "STREAK" | "STUDY_HOURS";
  xpDailySubmission: number;
  xpNewLesson: number;
  xpMeaningfulReflection: number;
  xpRevisionCompleted: number;
  xpStreak7Bonus: number;
  xpStreak30Bonus: number;
  minReflectionLength: number;
  weeklyReportDay: number;
}

export function AdminSettingsTab({
  initialSettings,
  achievements,
}: {
  initialSettings: SystemSettingsPayload;
  achievements: Array<{
    id: string;
    name: string;
    description: string;
    criteriaType: string;
    criteriaValue: number;
    unlockedCount: number;
  }>;
}) {
  const [form, setForm] = useState<SystemSettingsPayload>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);

    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.ok) {
      setForm(data.settings);
      setMsg({ type: "ok", text: "Gamification & system settings updated." });
    } else {
      setMsg({ type: "err", text: data.error || "Failed to save settings." });
    }
    setSaving(false);
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          }`}
        >
          {msg.text}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Gamification XP Rules */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Zap className="h-4 w-4 text-indigo-400" />
                Gamification &amp; XP Rules
              </CardTitle>
              <CardDescription>
                Server-calculated XP rewards. Anti-abuse rules prevent duplicate farming.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <Label>Daily Submission XP</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.xpDailySubmission}
                  onChange={(e) =>
                    setForm({ ...form, xpDailySubmission: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Newly Studied Lesson XP</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.xpNewLesson}
                  onChange={(e) =>
                    setForm({ ...form, xpNewLesson: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Meaningful Reflection XP</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.xpMeaningfulReflection}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      xpMeaningfulReflection: Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Revision Completed XP</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.xpRevisionCompleted}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      xpRevisionCompleted: Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>7-Day Streak Bonus XP</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.xpStreak7Bonus}
                  onChange={(e) =>
                    setForm({ ...form, xpStreak7Bonus: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>30-Day Streak Bonus XP</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.xpStreak30Bonus}
                  onChange={(e) =>
                    setForm({ ...form, xpStreak30Bonus: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Min Characters for Meaningful Reflection Bonus</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.minReflectionLength}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      minReflectionLength: Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
            </CardContent>
          </Card>

          {/* System & Streak Settings */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Settings2 className="h-4 w-4 text-primary" />
                System &amp; Streak Rules
              </CardTitle>
              <CardDescription>
                Configure timezone, daily cutoffs, edit window, and primary leaderboard metric.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Course Name</Label>
                  <Input
                    value={form.courseName}
                    onChange={(e) => setForm({ ...form, courseName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Timezone</Label>
                  <Input
                    value={form.timezone}
                    onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>Cutoff Hour</Label>
                  <Input
                    type="number"
                    min={0}
                    max={23}
                    value={form.dailyCutoffHour}
                    onChange={(e) =>
                      setForm({ ...form, dailyCutoffHour: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Cutoff Minute</Label>
                  <Input
                    type="number"
                    min={0}
                    max={59}
                    value={form.dailyCutoffMinute}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        dailyCutoffMinute: Number(e.target.value) || 0,
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Edit Window (h)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={168}
                    value={form.editWindowHours}
                    onChange={(e) =>
                      setForm({ ...form, editWindowHours: Number(e.target.value) || 24 })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Primary Leaderboard Metric</Label>
                  <select
                    value={form.leaderboardMetric}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        leaderboardMetric: e.target
                          .value as SystemSettingsPayload["leaderboardMetric"],
                      })
                    }
                    className="h-10 w-full rounded-lg border border-input bg-background/80 px-3 text-sm"
                  >
                    <option value="XP">Total XP</option>
                    <option value="LESSONS">Lessons Studied</option>
                    <option value="STREAK">Current Streak</option>
                    <option value="STUDY_HOURS">Study Hours</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Weekly Report Day</Label>
                  <select
                    value={form.weeklyReportDay}
                    onChange={(e) =>
                      setForm({ ...form, weeklyReportDay: Number(e.target.value) })
                    }
                    className="h-10 w-full rounded-lg border border-input bg-background/80 px-3 text-sm"
                  >
                    <option value={0}>Sunday</option>
                    <option value={1}>Monday</option>
                    <option value={5}>Friday</option>
                    <option value={6}>Saturday</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.allowBackdating}
                  onChange={(e) =>
                    setForm({ ...form, allowBackdating: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-border"
                />
                <span>Allow students to backdate past study entries</span>
              </label>
            </CardContent>
          </Card>
        </div>

        <Button type="submit" disabled={saving}>
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save All Settings
        </Button>
      </form>

      {/* Achievements Reference */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="h-4 w-4 text-indigo-400" />
            Configured Achievements ({achievements.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {achievements.map((a) => (
            <div
              key={a.id}
              className="rounded-lg border border-border/70 bg-background/40 p-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{a.name}</p>
                <p className="text-xs text-muted-foreground truncate">{a.description}</p>
              </div>
              <Badge variant="outline" className="shrink-0">
                {a.unlockedCount} earned
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
