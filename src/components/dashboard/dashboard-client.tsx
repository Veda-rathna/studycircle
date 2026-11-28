"use client";

import React from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  BookCheck,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Flame,
  PenSquare,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/layout/app-shell";
import { formatMinutesToHoursText } from "@/lib/time";
import { getSubjectTone } from "@/lib/subject-colors";
import { cn } from "@/lib/utils";

export interface DashboardPayload {
  todayKey: string;
  timezone: string;
  group?: { id: string; name: string; category: string } | null;
  exam?: { name: string; date: string; daysLeft: number | null } | null;
  stats: {
    currentStreak: number;
    longestStreak: number;
    totalLessonsStudied: number;
    totalActiveLessons: number;
    totalLessonsUnderstood: number;
    totalLessonsDifficult: number;
    totalStudyMinutes: number;
    totalJournals: number;
    totalXp: number;
    weeklyCompletionPercent: number;
    weeklyLessonsDone: number;
    weeklyGoalLessons: number;
    weeklyMinutesDone: number;
    weeklyGoalHours: number;
    weeklyActiveDays: number;
    personalRank: number | null;
    totalStudents: number;
  };
  today: {
    submittedToday: boolean;
    lessonsCount: number;
    studyMinutes: number;
    subjectsStudied: string[];
  };
  charts: {
    dailyActivity: Array<{ date: string; fullDate: string; hours: number; lessons: number }>;
    weeklyHours: Array<{ week: string; hours: number; lessons: number }>;
    monthlyCompletion: Array<{ day: string; lessons: number; hours: number }>;
    subjectProgress: Array<{
      subjectId: string;
      subjectName: string;
      totalLessons: number;
      studiedLessons: number;
      understoodLessons: number;
      difficultLessons: number;
      percentage: number;
    }>;
    heatmap: Array<{ date: string; minutes: number; lessons: number; level: number }>;
  };
  recentJournals: Array<{
    id: string;
    studyDate: string;
    totalStudyMinutes: number;
    submittedAt: string;
    lessons: Array<{
      id: string;
      lessonId: string;
      title: string;
      subjectName: string;
      learningStatus: string;
    }>;
  }>;
  revisionQueue: Array<{
    id: string;
    lessonId: string;
    lessonTitle: string;
    subjectName: string;
    scheduledDate: string;
    isOverdue: boolean;
    notes: string | null;
  }>;
  achievements: Array<{
    id: string;
    slug: string;
    name: string;
    description: string;
    icon: string;
    unlocked: boolean;
    awardedAt: string | null;
  }>;
}

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "hsl(var(--card))",
  borderColor: "hsl(var(--border))",
  color: "hsl(var(--foreground))",
  borderRadius: "10px",
  fontSize: "12px",
  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
};

export function DashboardClient({
  userName,
  data,
}: {
  userName: string;
  data: DashboardPayload;
}) {
  const { stats, today, charts, recentJournals, revisionQueue, achievements } = data;
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Hi, {userName}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <p className="text-sm text-muted-foreground">
              {data.todayKey} ({data.timezone})
            </p>
            {data.group && (
              <Badge variant="outline" className="text-[11px]">
                {data.group.name}
              </Badge>
            )}
            {data.exam && data.exam.daysLeft !== null && data.exam.daysLeft >= 0 && (
              <Badge variant="default" className="text-[11px]">
                {data.exam.daysLeft}d to {data.exam.name}
              </Badge>
            )}
          </div>
        </div>
        <Link href="/daily-log">
          <Button size="lg" className="w-full sm:w-auto">
            <PenSquare className="h-4 w-4" />
            {today.submittedToday ? "Log Additional Study" : "Log Today's Study"}
          </Button>
        </Link>
      </div>

      {/* Today's Check-in Banner */}
      <Card
        className={cn(
          "border-l-4",
          today.submittedToday
            ? "border-l-emerald-500 bg-emerald-50/50 dark:bg-emerald-500/10"
            : "border-l-amber-500 bg-amber-50/50 dark:bg-amber-500/10"
        )}
      >
        <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {today.submittedToday ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Checked In Today
                </Badge>
              ) : (
                <Badge variant="warning">
                  <Clock className="h-3.5 w-3.5" />
                  Pending Today&apos;s Log
                </Badge>
              )}
              {stats.personalRank !== null && (
                <Badge variant="default">
                  <Trophy className="h-3 w-3" />
                  Rank #{stats.personalRank} of {stats.totalStudents}
                </Badge>
              )}
            </div>
            <p className="text-sm text-foreground/90">
              {today.submittedToday
                ? `Logged ${today.lessonsCount} lesson${today.lessonsCount === 1 ? "" : "s"} (${formatMinutesToHoursText(today.studyMinutes)}) across ${today.subjectsStudied.join(", ") || "your subjects"}.`
                : "Submit today's study journal before 11:59 PM IST to keep your streak alive."}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="rounded-xl border border-border bg-card px-4 py-2 text-center min-w-[86px]">
              <div className="text-[11px] text-muted-foreground">Lessons</div>
              <div className="text-lg font-semibold tabular-nums">{today.lessonsCount}</div>
            </div>
            <div className="rounded-xl border border-border bg-card px-4 py-2 text-center min-w-[86px]">
              <div className="text-[11px] text-muted-foreground">Duration</div>
              <div className="text-lg font-semibold tabular-nums">
                {formatMinutesToHoursText(today.studyMinutes)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Current Streak"
          value={`${stats.currentStreak} days`}
          sub={`Longest: ${stats.longestStreak} days`}
          iconBg="bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
          icon={<Flame className="h-4 w-4" />}
        />
        <StatCard
          label="Total XP"
          value={`${stats.totalXp}`}
          sub={`${unlockedCount}/${achievements.length} badges`}
          iconBg="bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
          icon={<Zap className="h-4 w-4" />}
        />
        <StatCard
          label="Lessons Studied"
          value={`${stats.totalLessonsStudied}/${stats.totalActiveLessons}`}
          sub={`${stats.totalLessonsUnderstood} understood`}
          iconBg="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
          icon={<BookCheck className="h-4 w-4" />}
        />
        <StatCard
          label="Study Time"
          value={formatMinutesToHoursText(stats.totalStudyMinutes)}
          sub={`Weekly goal: ${stats.weeklyCompletionPercent}%`}
          iconBg="bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300"
          icon={<Clock className="h-4 w-4" />}
        />
      </div>

      {/* Empty State */}
      {stats.totalJournals === 0 && (
        <Card className="border-dashed border-2 border-primary/30 bg-blue-50/40 dark:bg-blue-500/5">
          <CardContent className="p-6 text-center space-y-3">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold">Log your first lecture session</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Once you record your first Arise lecture, your progress bars, study heatmap, XP, and streaks will appear here.
            </p>
            <Link href="/daily-log" className="inline-block pt-1">
              <Button>Create First Journal</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Weekly Goals & Subject Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Weekly Goals
            </CardTitle>
            <CardDescription>
              Active {stats.weeklyActiveDays} / 7 days this week
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <GoalProgressBar
              label="Lessons Target"
              current={stats.weeklyLessonsDone}
              target={stats.weeklyGoalLessons}
              unit="lessons"
              color="bg-blue-600"
            />
            <GoalProgressBar
              label="Hours Target"
              current={Number((stats.weeklyMinutesDone / 60).toFixed(1))}
              target={stats.weeklyGoalHours}
              unit="hrs"
              color="bg-emerald-600"
            />
            <div className="pt-2 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <span>Adjust weekly goals</span>
              <Link href="/profile" className="font-medium text-primary hover:underline">
                Profile →
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Subject Progress</CardTitle>
            <CardDescription>
              Coverage across active Arise Recorded Lectures
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {charts.subjectProgress.map((subj, idx) => {
              const tone = getSubjectTone(idx);
              return (
                <div key={subj.subjectId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="flex items-center gap-2 font-medium truncate pr-2">
                      <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", tone.dot)} />
                      {subj.subjectName}
                    </span>
                    <span className="text-muted-foreground font-mono tabular-nums shrink-0 text-xs">
                      {subj.studiedLessons}/{subj.totalLessons} ({subj.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                    <div
                      className={cn("h-full rounded-full transition-all duration-300", tone.bar)}
                      style={{ width: `${subj.percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Daily Study Activity (14 Days)</CardTitle>
            <CardDescription>Hours logged per day (IST)</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.dailyActivity}>
                <defs>
                  <linearGradient id="studyHoursGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="hours"
                  name="Hours"
                  stroke="#3b82f6"
                  fill="url(#studyHoursGrad)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Weekly Hours &amp; Lessons</CardTitle>
            <CardDescription>6-week overview</CardDescription>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.weeklyHours}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="week" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="hours" name="Hours" fill="#3b82f6" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="lessons" name="Lessons" fill="#10b981" radius={[5, 5, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Consistency Heatmap & Monthly Completion */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Consistency Heatmap (84 Days)
            </CardTitle>
            <CardDescription>Daily study intensity over 12 weeks</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-12 sm:grid-cols-14 gap-1.5">
              {charts.heatmap.map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${formatMinutesToHoursText(cell.minutes)} (${cell.lessons} lessons)`}
                  className={cn(
                    "aspect-square rounded-[4px] border transition-colors",
                    cell.level === 0 && "bg-slate-100 border-slate-200/70 dark:bg-secondary/50 dark:border-border/40",
                    cell.level === 1 && "bg-emerald-200 border-emerald-300 dark:bg-emerald-950 dark:border-emerald-800/60",
                    cell.level === 2 && "bg-emerald-400 border-emerald-500/40 dark:bg-emerald-800 dark:border-emerald-600/50",
                    cell.level === 3 && "bg-emerald-500 border-emerald-600/40 dark:bg-emerald-600 dark:border-emerald-400/50",
                    cell.level === 4 && "bg-emerald-600 border-emerald-700/40 dark:bg-emerald-400 dark:border-emerald-200/60"
                  )}
                />
              ))}
            </div>
            <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground">
              <span>Less</span>
              <span className="h-3 w-3 rounded-sm bg-slate-100 border border-slate-200 dark:bg-secondary/50 inline-block" />
              <span className="h-3 w-3 rounded-sm bg-emerald-200 inline-block" />
              <span className="h-3 w-3 rounded-sm bg-emerald-400 inline-block" />
              <span className="h-3 w-3 rounded-sm bg-emerald-500 inline-block" />
              <span className="h-3 w-3 rounded-sm bg-emerald-600 inline-block" />
              <span>More</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Lesson Completion</CardTitle>
            <CardDescription>Daily lessons completed this month</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlyCompletion}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="lessons" name="Lessons" fill="#14b8a6" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Journals & Revision Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Journals</CardTitle>
              <CardDescription>Your latest study sessions</CardDescription>
            </div>
            <Link href="/journal" className="text-xs font-medium text-primary hover:underline">
              View All →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentJournals.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No journal entries yet.
              </p>
            ) : (
              recentJournals.map((j) => (
                <div
                  key={j.id}
                  className="rounded-xl border border-border bg-background/60 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">{j.studyDate}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatMinutesToHoursText(j.totalStudyMinutes)} · {j.lessons.length} lessons
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {j.lessons.slice(0, 3).map((l) => (
                      <div key={l.id} className="flex items-center gap-1.5 text-xs">
                        <span className="text-muted-foreground truncate max-w-[160px]">
                          {l.title}
                        </span>
                        <StatusPill status={l.learningStatus} />
                      </div>
                    ))}
                    {j.lessons.length > 3 && (
                      <Badge variant="outline">+{j.lessons.length - 3} more</Badge>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Revision Queue
              </CardTitle>
              <CardDescription>Topics due for review</CardDescription>
            </div>
            <Link href="/revisions" className="text-xs font-medium text-primary hover:underline">
              Manage →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {revisionQueue.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                All caught up on revisions.
              </p>
            ) : (
              revisionQueue.map((rev) => (
                <div
                  key={rev.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{rev.lessonTitle}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {rev.subjectName} · Due {rev.scheduledDate}
                    </p>
                  </div>
                  <Badge variant={rev.isOverdue ? "destructive" : "warning"}>
                    {rev.isOverdue ? "Overdue" : "Due"}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Achievements */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            Achievements ({unlockedCount}/{achievements.length})
          </CardTitle>
          <CardDescription>
            Automatically unlocked through study consistency and completed lessons
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {achievements.map((ach) => (
            <div
              key={ach.id}
              className={cn(
                "rounded-xl border p-3.5 flex items-start gap-3 transition-colors",
                ach.unlocked
                  ? "border-blue-200 bg-blue-50/70 dark:border-blue-500/35 dark:bg-blue-500/10"
                  : "border-border bg-secondary/30 opacity-65"
              )}
            >
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  ach.unlocked
                    ? "bg-blue-600 text-white"
                    : "bg-secondary text-muted-foreground"
                )}
              >
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium">{ach.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {ach.description}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  icon,
  iconBg,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  iconBg: string;
}) {
  return (
    <Card className="hover:shadow-sm transition-shadow">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          <div className={cn("flex h-7 w-7 items-center justify-center rounded-lg", iconBg)}>
            {icon}
          </div>
        </div>
        <div className="mt-2.5 text-xl sm:text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </div>
        <div className="mt-1 text-xs text-muted-foreground">{sub}</div>
      </CardContent>
    </Card>
  );
}

function GoalProgressBar({
  label,
  current,
  target,
  unit,
  color,
}: {
  label: string;
  current: number;
  target: number;
  unit: string;
  color: string;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-xs font-mono tabular-nums text-muted-foreground">
          {current}/{target} {unit} ({pct}%)
        </span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-secondary overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all duration-300", color)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
