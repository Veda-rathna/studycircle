"use client";

import React, { useState } from "react";
import { Award, BookCheck, Crown, Flame, History, Loader2, Trophy, Zap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn, getInitials } from "@/lib/utils";
import { formatMinutesToHoursText } from "@/lib/time";
import type { LeaderboardEntry, LeaderboardPeriod } from "@/lib/leaderboard-service";

const TABS: Array<{ id: LeaderboardPeriod; label: string }> = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "all-time", label: "All-Time" },
  { id: "streaks", label: "Streaks" },
  { id: "lessons", label: "Total Lessons" },
];

export interface HistoricalSnapshot {
  id: string;
  periodType: string;
  periodKey: string;
  rankings: LeaderboardEntry[];
  updatedAt: string;
}

export function LeaderboardClient({
  initialPeriod,
  initialPeriodKey,
  initialMetric,
  initialEntries,
  currentUserId,
  groups,
  initialGroupId,
  initialSnapshots,
}: {
  initialPeriod: LeaderboardPeriod;
  initialPeriodKey: string;
  initialMetric: string;
  initialEntries: LeaderboardEntry[];
  currentUserId: string;
  groups: Array<{ id: string; name: string; category: string }>;
  initialGroupId: string;
  initialSnapshots: HistoricalSnapshot[];
}) {
  const [period, setPeriod] = useState<LeaderboardPeriod>(initialPeriod);
  const [groupId, setGroupId] = useState<string>(initialGroupId);
  const [periodKey, setPeriodKey] = useState(initialPeriodKey);
  const [metric, setMetric] = useState(initialMetric);
  const [entries, setEntries] = useState<LeaderboardEntry[]>(initialEntries);
  const [snapshots, setSnapshots] = useState<HistoricalSnapshot[]>(initialSnapshots);
  const [loading, setLoading] = useState(false);

  async function fetchBoard(nextPeriod: LeaderboardPeriod, nextGroupId: string) {
    setPeriod(nextPeriod);
    setGroupId(nextGroupId);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/leaderboard?period=${nextPeriod}&groupId=${encodeURIComponent(nextGroupId)}`
      );
      if (res.ok) {
        const data = await res.json();
        setEntries(data.entries);
        setPeriodKey(data.periodKey);
        setMetric(data.metric);
        setSnapshots(data.historicalSnapshots ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  const topThree = entries.slice(0, 3);
  const podiumDisplay =
    topThree.length === 3
      ? [topThree[1], topThree[0], topThree[2]]
      : topThree;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Leaderboard</h1>
          <p className="text-sm text-muted-foreground">
            Peer accountability · Period: <span className="font-mono text-foreground">{periodKey}</span> · Metric: {metric}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {groups.length > 0 && (
            <select
              aria-label="Filter leaderboard by study group"
              value={groupId}
              onChange={(e) => fetchBoard(period, e.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-3 text-xs font-medium"
            >
              <option value="ALL">All Circles</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
          <Badge variant="outline">
            IST Calendar
          </Badge>
        </div>
      </div>

      {/* Period Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-card p-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => fetchBoard(t.id, groupId)}
            className={cn(
              "rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors",
              period === t.id
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Card>
          <CardContent className="p-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Calculating rankings...
          </CardContent>
        </Card>
      ) : entries.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center space-y-2">
            <Trophy className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="text-sm font-medium">No active students ranked yet</p>
            <p className="text-xs text-muted-foreground">
              Once students begin logging study journals, rankings will populate automatically.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            {podiumDisplay.map((student) => {
              const isFirst = student.rank === 1;
              const isMe = student.userId === currentUserId;
              return (
                <Card
                  key={student.userId}
                  className={cn(
                    "relative overflow-hidden transition-all",
                    isFirst
                      ? "border-amber-300 bg-amber-50/50 dark:border-amber-500/40 dark:bg-amber-500/10 sm:order-2 sm:pb-3"
                      : student.rank === 2
                      ? "border-slate-300 bg-slate-50/60 dark:border-slate-500/40 dark:bg-card sm:order-1"
                      : "border-orange-200 bg-orange-50/40 dark:border-orange-700/40 dark:bg-card sm:order-3",
                    isMe && "ring-2 ring-primary/50"
                  )}
                >
                  <CardContent className="p-5 text-center space-y-3">
                    <div className="flex items-center justify-center">
                      <Badge
                        variant={
                          isFirst ? "warning" : student.rank === 2 ? "secondary" : "outline"
                        }
                        className="px-3 py-1"
                      >
                        {isFirst ? (
                          <Crown className="h-3.5 w-3.5" />
                        ) : (
                          <Award className="h-3.5 w-3.5" />
                        )}
                        Rank #{student.rank}
                      </Badge>
                    </div>

                    <div
                      className={cn(
                        "mx-auto flex h-14 w-14 items-center justify-center rounded-full text-base font-semibold border",
                        isFirst
                          ? "bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-500/20 dark:border-amber-400/50 dark:text-amber-200"
                          : "bg-blue-100 border-blue-200 text-blue-700 dark:bg-blue-500/20 dark:border-blue-400/40 dark:text-blue-200"
                      )}
                    >
                      {getInitials(student.name)}
                    </div>

                    <div>
                      <p className="font-semibold truncate">
                        {student.name} {isMe && "(You)"}
                      </p>
                      <p className="text-xs text-muted-foreground">@{student.username}</p>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-border text-xs">
                      <div>
                        <span className="text-muted-foreground block">XP</span>
                        <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                          {student.xp}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Lessons</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {student.lessonsStudied}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Streak</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          {student.currentStreak}d
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Full Standings Table */}
          <Card>
            <CardHeader>
              <CardTitle>Full Standings</CardTitle>
              <CardDescription>
                Private notes and reflections are never displayed on leaderboards.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground bg-secondary/40">
                      <th className="py-3 px-4">Rank</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4 text-right">XP</th>
                      <th className="py-3 px-4 text-right">Lessons</th>
                      <th className="py-3 px-4 text-right hidden sm:table-cell">Study Time</th>
                      <th className="py-3 px-4 text-right">Streak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {entries.map((row) => {
                      const isMe = row.userId === currentUserId;
                      return (
                        <tr
                          key={row.userId}
                          className={cn(
                            "transition-colors hover:bg-secondary/40",
                            isMe && "bg-blue-50/70 dark:bg-blue-500/10"
                          )}
                        >
                          <td className="py-3 px-4 font-mono font-semibold tabular-nums">
                            #{row.rank}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold">
                                {getInitials(row.name)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium truncate">
                                  {row.name}
                                  {isMe && (
                                    <span className="ml-1.5 text-xs font-semibold text-primary">
                                      (You)
                                    </span>
                                  )}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  @{row.username}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-blue-700 dark:text-blue-300 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Zap className="h-3.5 w-3.5" />
                              {row.xp}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums">
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-medium">
                              <BookCheck className="h-3.5 w-3.5" />
                              {row.lessonsStudied}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right text-muted-foreground hidden sm:table-cell tabular-nums">
                            {formatMinutesToHoursText(row.studyMinutes)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums">
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
                              <Flame className="h-3.5 w-3.5" />
                              {row.currentStreak}d
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Historical Leaderboard Snapshots */}
          {snapshots.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <History className="h-4 w-4 text-primary" />
                  Historical Snapshots
                </CardTitle>
                <CardDescription>
                  Saved top finishers from daily, weekly, and monthly periods
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {snapshots.slice(0, 6).map((snap) => (
                  <div
                    key={snap.id}
                    className="rounded-xl border border-border bg-background/60 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant="outline">{snap.periodType}</Badge>
                      <span className="text-xs font-mono text-muted-foreground">
                        {snap.periodKey}
                      </span>
                    </div>
                    <div className="space-y-1 text-xs">
                      {(snap.rankings || []).slice(0, 3).map((r) => (
                        <div key={r.userId} className="flex items-center justify-between">
                          <span className="truncate pr-2">
                            #{r.rank} {r.name}
                          </span>
                          <span className="font-mono font-medium text-blue-700 dark:text-blue-300">
                            {r.xp} XP
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
