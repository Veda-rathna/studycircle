"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Save, User, Zap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export function ProfileClient({
  user,
  xpTransactions,
}: {
  user: {
    id: string;
    name: string;
    email: string;
    username: string;
    role: string;
    groupName?: string | null;
    bio: string | null;
    examName?: string | null;
    examDate?: string | null;
    weeklyGoalLessons: number;
    weeklyGoalHours: number;
    totalXp: number;
    currentStreak: number;
    longestStreak: number;
  };
  xpTransactions: Array<{
    id: string;
    points: number;
    transactionType: string;
    description: string;
    createdAt: string;
  }>;
}) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio ?? "");
  const [examName, setExamName] = useState(user.examName ?? "");
  const [examDate, setExamDate] = useState(user.examDate ?? "");
  const [weeklyGoalLessons, setWeeklyGoalLessons] = useState(user.weeklyGoalLessons);
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(user.weeklyGoalHours);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setMessage(null);

    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        bio,
        examName,
        examDate,
        weeklyGoalLessons: Number(weeklyGoalLessons),
        weeklyGoalHours: Number(weeklyGoalHours),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage({ type: "ok", text: "Profile and weekly goals updated." });
      router.refresh();
    } else {
      setMessage({ type: "err", text: data.error || "Update failed." });
    }
    setSavingProfile(false);
  }

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setSavingPassword(true);
    setMessage(null);

    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage({ type: "ok", text: "Password changed successfully." });
      setCurrentPassword("");
      setNewPassword("");
    } else {
      setMessage({ type: "err", text: data.error || "Password update failed." });
    }
    setSavingPassword(false);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Profile &amp; XP Ledger</h1>
        <p className="text-sm text-muted-foreground">
          Manage your weekly study goals, password, and inspect your transparent XP history.
        </p>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            message.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="h-4 w-4 text-primary" />
              Account &amp; Weekly Goals
            </CardTitle>
            <CardDescription>
              @{user.username} · {user.email} · {user.role}
              {user.groupName ? ` · ${user.groupName}` : ""}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Display Name</Label>
                <Input
                  id="profile-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-bio">Study Focus / Exam Target</Label>
                <Textarea
                  id="profile-bio"
                  placeholder="e.g. Preparing for NEET PG / FMGE with Arise Lectures"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="exam-name">Target Exam (Optional)</Label>
                  <Input
                    id="exam-name"
                    placeholder="e.g. NEET PG / GATE CS"
                    value={examName}
                    onChange={(e) => setExamName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="exam-date">Exam Date</Label>
                  <Input
                    id="exam-date"
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="goal-lessons">Weekly Lesson Goal</Label>
                  <Input
                    id="goal-lessons"
                    type="number"
                    min={1}
                    max={100}
                    value={weeklyGoalLessons}
                    onChange={(e) => setWeeklyGoalLessons(Number(e.target.value) || 1)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="goal-hours">Weekly Hour Goal</Label>
                  <Input
                    id="goal-hours"
                    type="number"
                    min={1}
                    max={120}
                    value={weeklyGoalHours}
                    onChange={(e) => setWeeklyGoalHours(Number(e.target.value) || 1)}
                  />
                </div>
              </div>

              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-primary" />
              Security &amp; Password
            </CardTitle>
            <CardDescription>
              Change your account password at any time.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="curr-pw">Current Password</Label>
                <Input
                  id="curr-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-pw">New Password (min 8 characters)</Label>
                <Input
                  id="new-pw"
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" variant="outline" disabled={savingPassword}>
                {savingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Auditable XP Transaction Ledger */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Zap className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Auditable XP Ledger
            </CardTitle>
            <CardDescription>
              Every point awarded is verified server-side and recorded here.
            </CardDescription>
          </div>
          <Badge variant="default" className="font-mono text-sm px-3 py-1">
            Total: {user.totalXp} XP
          </Badge>
        </CardHeader>
        <CardContent>
          {xpTransactions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No XP transactions yet. Submit your first daily study journal to earn XP.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {xpTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="py-3 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">{tx.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {tx.transactionType.replace(/_/g, " ")} ·{" "}
                      {new Date(tx.createdAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                    </p>
                  </div>
                  <Badge variant="success" className="font-mono shrink-0">
                    +{tx.points} XP
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
