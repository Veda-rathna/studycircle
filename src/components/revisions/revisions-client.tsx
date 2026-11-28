"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { getSubjectTone } from "@/lib/subject-colors";
import { cn } from "@/lib/utils";

export interface RevisionItem {
  id: string;
  lessonId: string;
  lessonTitle: string;
  subjectId: string;
  subjectName: string;
  notes: string | null;
  scheduledDate: string;
  status: "PENDING" | "COMPLETED";
  isOverdue: boolean;
  completedAt: string | null;
}

export function RevisionsClient({
  initialRevisions,
  todayKey,
  subjects,
}: {
  initialRevisions: RevisionItem[];
  todayKey: string;
  subjects: Array<{
    id: string;
    name: string;
    lessons: Array<{ id: string; title: string }>;
  }>;
}) {
  const router = useRouter();
  const [revisions, setRevisions] = useState(initialRevisions);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "COMPLETED">(
    "PENDING"
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState(subjects[0]?.id ?? "");
  const availableLessons =
    subjects.find((s) => s.id === selectedSubjectId)?.lessons ?? [];
  const [lessonId, setLessonId] = useState(availableLessons[0]?.id ?? "");
  const [scheduledDate, setScheduledDate] = useState(todayKey);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return revisions.filter((r) => {
      if (subjectFilter && r.subjectId !== subjectFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      return true;
    });
  }, [revisions, subjectFilter, statusFilter]);

  const overdueCount = revisions.filter((r) => r.isOverdue).length;

  async function refreshList() {
    const res = await fetch("/api/revisions");
    if (res.ok) {
      const data = await res.json();
      setRevisions(data.revisions);
    }
    router.refresh();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!lessonId) return;
    setSaving(true);
    setFeedback(null);
    const res = await fetch("/api/revisions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId, scheduledDate, notes }),
    });
    if (res.ok) {
      setNotes("");
      setFeedback("Added to your revision queue.");
      await refreshList();
    }
    setSaving(false);
  }

  async function handleComplete(id: string, nextIntervalDays?: number) {
    setFeedback(null);
    const res = await fetch(`/api/revisions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "COMPLETED",
        ...(nextIntervalDays ? { nextIntervalDays } : {}),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const extra = nextIntervalDays
        ? ` Next review scheduled in ${nextIntervalDays} days.`
        : "";
      if (data.xpAwarded > 0) {
        setFeedback(`Revision completed! +${data.xpAwarded} XP earned.${extra}`);
      } else {
        setFeedback(`Revision marked completed.${extra}`);
      }
      await refreshList();
    }
  }

  async function handleReschedule(id: string, nextDate: string) {
    const res = await fetch(`/api/revisions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scheduledDate: nextDate }),
    });
    if (res.ok) {
      await refreshList();
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/revisions/${id}`, { method: "DELETE" });
    if (res.ok) {
      await refreshList();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Revision Queue</h1>
          <p className="text-sm text-muted-foreground">
            Schedule weak or difficult topics and earn XP when you complete revisions.
          </p>
        </div>
        {overdueCount > 0 && (
          <Badge variant="destructive" className="self-start sm:self-auto px-3 py-1">
            <AlertCircle className="h-3.5 w-3.5" />
            {overdueCount} Overdue
          </Badge>
        )}
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {/* Schedule a Revision */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-primary" />
            Schedule a Revision Task
          </CardTitle>
          <CardDescription>
            Pick any active lesson and set a target revision date.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label>Subject</Label>
              <select
                value={selectedSubjectId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setSelectedSubjectId(sid);
                  const first = subjects.find((s) => s.id === sid)?.lessons[0]?.id ?? "";
                  setLessonId(first);
                }}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Lesson</Label>
              <select
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {availableLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Target Date</Label>
              <Input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Focus Note (Optional)</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="e.g. Review pathways"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <Button type="submit" disabled={saving || !lessonId}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl border border-border bg-card p-1">
          {(["PENDING", "COMPLETED", "ALL"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === st
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {st === "ALL" ? "All" : st === "PENDING" ? "Pending" : "Completed"}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter revisions by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="h-9 rounded-lg border border-input bg-card px-3 text-xs"
        >
          <option value="">All Subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Queue List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="p-8 text-center space-y-2">
              <RotateCcw className="h-7 w-7 mx-auto text-muted-foreground" />
              <p className="text-sm font-medium">No revision tasks match this filter</p>
            </CardContent>
          </Card>
        ) : (
          filtered.map((task) => {
            const tone = getSubjectTone(task.subjectName);
            return (
              <Card
                key={task.id}
                className={cn(
                  task.isOverdue && "border-rose-300 bg-rose-50/40 dark:border-rose-500/35 dark:bg-rose-500/5"
                )}
              >
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-sm">{task.lessonTitle}</span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                          tone.pill
                        )}
                      >
                        {task.subjectName}
                      </span>
                      {task.status === "COMPLETED" ? (
                        <Badge variant="success">Completed</Badge>
                      ) : task.isOverdue ? (
                        <Badge variant="destructive">Overdue</Badge>
                      ) : (
                        <Badge variant="warning">Pending</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        Scheduled: {task.scheduledDate}
                      </span>
                      {task.notes && <span className="truncate">· {task.notes}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {task.status === "PENDING" && (
                      <>
                        <Input
                          type="date"
                          className="h-9 w-36 text-xs"
                          value={task.scheduledDate}
                          onChange={(e) => handleReschedule(task.id, e.target.value)}
                        />
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => handleComplete(task.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Done
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleComplete(task.id, 3)}
                          title="Complete and schedule next review in 3 days"
                        >
                          +3d
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleComplete(task.id, 7)}
                          title="Complete and schedule next review in 7 days"
                        >
                          +7d
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(task.id)}
                      title="Delete revision task"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-rose-600" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
