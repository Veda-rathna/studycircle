"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  BookCheck,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface AdminOverviewData {
  todayKey: string;
  summary: {
    totalStudents: number;
    activeStudents: number;
    todaySubmissionsCount: number;
    notSubmittedCount: number;
    totalLessonsCompleted: number;
    totalActiveLessons: number;
    averageStudyHours: number;
    totalGroupHours: number;
  };
  notSubmittedToday: Array<{
    id: string;
    name: string;
    username: string;
    currentStreak: number;
  }>;
  weeklyActivity: Array<{
    date: string;
    fullDate: string;
    activeStudents: number;
    submissions: number;
    hours: number;
    lessonsLogged: number;
    submissionRate: number;
  }>;
  subjectPopularity: Array<{
    subjectId: string;
    subjectName: string;
    totalLessons: number;
    totalStudyLogs: number;
  }>;
  leaderboard: Array<{
    rank: number;
    userId: string;
    name: string;
    username: string;
    xp: number;
    lessonsStudied: number;
    currentStreak: number;
  }>;
}

export function AdminOverviewTab({ data }: { data: AdminOverviewData }) {
  const { summary, notSubmittedToday, weeklyActivity, subjectPopularity, leaderboard } =
    data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Group Accountability Overview</h2>
          <p className="text-xs text-muted-foreground">
            Live metrics for {data.todayKey} (Asia/Kolkata). Private student reflections are never shown here.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => window.location.assign("/api/admin/overview?export=csv")}
        >
          <Download className="h-4 w-4" />
          Export Group CSV
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Active Students</span>
              <Users className="h-4 w-4 text-primary" />
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              {summary.activeStudents} / {summary.totalStudents}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              Registered accounts
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Today&apos;s Submissions</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {summary.todaySubmissionsCount}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {summary.notSubmittedCount} pending check-in
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Group Lesson Logs</span>
              <BookCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              {summary.totalLessonsCompleted}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              Across {summary.totalActiveLessons} active lessons
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Average Study Hours</span>
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              {summary.averageStudyHours}h
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              Total group: {summary.totalGroupHours}h
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pending Submissions + Weekly Activity Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              Not Submitted Today ({notSubmittedToday.length})
            </CardTitle>
            <CardDescription>
              Targeted by the 9:00 PM IST follow-up reminder.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 max-h-72 overflow-y-auto">
            {notSubmittedToday.length === 0 ? (
              <p className="text-sm text-emerald-700 dark:text-emerald-300 py-4 text-center">
                All active students have logged today!
              </p>
            ) : (
              notSubmittedToday.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium">{s.name}</p>
                    <p className="text-xs text-muted-foreground">@{s.username}</p>
                  </div>
                  <Badge variant="outline">
                    <Flame className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                    {s.currentStreak}d
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Group-Wide Weekly Activity</CardTitle>
            <CardDescription>
              Daily active students &amp; study hours over the last 7 days
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    color: "hsl(var(--foreground))",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="activeStudents"
                  name="Active Students"
                  fill="#10b981"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="hours"
                  name="Group Hours"
                  fill="#3b82f6"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Subject Popularity & Group Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Subject Popularity</CardTitle>
            <CardDescription>Cumulative study logs per subject</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {subjectPopularity.map((sp) => (
              <div
                key={sp.subjectId}
                className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-3 py-2 text-sm"
              >
                <span className="font-medium">{sp.subjectName}</span>
                <span className="text-xs font-mono text-muted-foreground">
                  {sp.totalStudyLogs} logs · {sp.totalLessons} lessons
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top Students (All-Time)</CardTitle>
            <CardDescription>Group accountability standings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {leaderboard.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No student accounts yet.
              </p>
            ) : (
              leaderboard.slice(0, 8).map((row) => (
                <div
                  key={row.userId}
                  className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-xs text-muted-foreground w-6">
                      #{row.rank}
                    </span>
                    <span className="font-medium truncate">{row.name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono shrink-0">
                    <span className="text-blue-700 dark:text-blue-300">{row.xp} XP</span>
                    <span className="text-amber-700 dark:text-amber-300">{row.currentStreak}d</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
