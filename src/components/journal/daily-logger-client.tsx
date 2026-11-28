"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Flame,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Timer,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatMinutesToHoursText } from "@/lib/time";
import { getSubjectTone } from "@/lib/subject-colors";

export type LearningStatusType =
  | "STUDIED"
  | "UNDERSTOOD"
  | "PARTIALLY_UNDERSTOOD"
  | "DIFFICULT_NEEDS_REVISION";

export interface CurriculumLesson {
  id: string;
  subjectId: string;
  title: string;
  displayOrder: number;
  progress: {
    latestStatus: LearningStatusType;
    timesStudied: number;
  } | null;
}

export interface CurriculumSubject {
  id: string;
  name: string;
  description: string | null;
  totalLessons: number;
  completedLessons: number;
  lessons: CurriculumLesson[];
}

export interface AttachmentItem {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface EditableJournal {
  id: string;
  studyDate: string;
  totalStudyMinutes: number;
  sessionNotes: string | null;
  understoodNotes: string | null;
  difficultNotes: string | null;
  revisionNotes: string | null;
  additionalNotes: string | null;
  attachments?: AttachmentItem[];
  lessons: Array<{
    lessonId: string;
    title: string;
    subjectId: string;
    subjectName: string;
    learningStatus: LearningStatusType;
  }>;
}

const STATUS_OPTIONS: Array<{
  value: LearningStatusType;
  label: string;
  short: string;
  tone: string;
}> = [
  {
    value: "STUDIED",
    label: "Studied",
    short: "Studied",
    tone: "border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-500/40 dark:bg-slate-500/15 dark:text-slate-200",
  },
  {
    value: "UNDERSTOOD",
    label: "Understood",
    short: "Understood",
    tone: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  {
    value: "PARTIALLY_UNDERSTOOD",
    label: "Partially understood",
    short: "Partial",
    tone: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300",
  },
  {
    value: "DIFFICULT_NEEDS_REVISION",
    label: "Difficult / Needs Revision",
    short: "Needs Revision",
    tone: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300",
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DailyLoggerClient({
  todayKey,
  timezone,
  allowBackdating,
  courseName,
  subjects,
  editJournal,
}: {
  todayKey: string;
  timezone: string;
  allowBackdating: boolean;
  courseName: string;
  subjects: CurriculumSubject[];
  editJournal?: EditableJournal | null;
}) {
  const router = useRouter();
  const isEditing = Boolean(editJournal);

  const [studyDate, setStudyDate] = useState(editJournal?.studyDate ?? todayKey);
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<string>("ALL");
  const [expandedSubjects, setExpandedSubjects] = useState<Set<string>>(() => {
    if (editJournal && editJournal.lessons.length > 0) {
      return new Set(editJournal.lessons.map((l) => l.subjectId));
    }
    return new Set(subjects[0] ? [subjects[0].id] : []);
  });

  const [selectedLessons, setSelectedLessons] = useState<
    Map<string, { lessonId: string; title: string; subjectName: string; learningStatus: LearningStatusType }>
  >(() => {
    const map = new Map<
      string,
      { lessonId: string; title: string; subjectName: string; learningStatus: LearningStatusType }
    >();
    if (editJournal) {
      for (const l of editJournal.lessons) {
        map.set(l.lessonId, {
          lessonId: l.lessonId,
          title: l.title,
          subjectName: l.subjectName,
          learningStatus: l.learningStatus,
        });
      }
    }
    return map;
  });

  const [hours, setHours] = useState<number>(
    editJournal ? Math.floor(editJournal.totalStudyMinutes / 60) : 1
  );
  const [minutes, setMinutes] = useState<number>(
    editJournal ? editJournal.totalStudyMinutes % 60 : 30
  );
  const [sessionNotes, setSessionNotes] = useState(editJournal?.sessionNotes ?? "");
  const [understoodNotes, setUnderstoodNotes] = useState(
    editJournal?.understoodNotes ?? ""
  );
  const [difficultNotes, setDifficultNotes] = useState(
    editJournal?.difficultNotes ?? ""
  );
  const [revisionNotes, setRevisionNotes] = useState(
    editJournal?.revisionNotes ?? ""
  );
  const [additionalNotes, setAdditionalNotes] = useState(
    editJournal?.additionalNotes ?? ""
  );

  // Study Focus Timer (Stopwatch / Pomodoro)
  const [timerOpen, setTimerOpen] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  function applyTimerToDuration() {
    const totalMins = Math.max(1, Math.round(elapsedSeconds / 60));
    setHours(Math.floor(totalMins / 60));
    setMinutes(totalMins % 60);
    setTimerRunning(false);
  }

  // Attachments state (PDFs and images up to 4 files, 5MB each)
  const [existingAttachments, setExistingAttachments] = useState<AttachmentItem[]>(
    editJournal?.attachments ?? []
  );
  const [pendingFiles, setPendingFiles] = useState<
    Array<{ file: File; previewUrl: string | null }>
  >([]);

  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    xpEarned: number;
    totalXp: number;
    currentStreak: number;
    newlyUnlockedAchievements: string[];
    uploadedCount: number;
  } | null>(null);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects
      .filter((s) => subjectFilter === "ALL" || s.id === subjectFilter)
      .map((s) => {
        if (!q) return s;
        const subjectMatches = s.name.toLowerCase().includes(q);
        const matchingLessons = subjectMatches
          ? s.lessons
          : s.lessons.filter((l) => l.title.toLowerCase().includes(q));
        return {
          ...s,
          lessons: matchingLessons,
        };
      })
      .filter((s) => s.lessons.length > 0);
  }, [subjects, subjectFilter, searchQuery]);

  function toggleSubjectExpand(subjectId: string) {
    setExpandedSubjects((prev) => {
      const next = new Set(prev);
      if (next.has(subjectId)) next.delete(subjectId);
      else next.add(subjectId);
      return next;
    });
  }

  function toggleLesson(lesson: CurriculumLesson, subjectName: string) {
    setSelectedLessons((prev) => {
      const next = new Map(prev);
      if (next.has(lesson.id)) {
        next.delete(lesson.id);
      } else {
        next.set(lesson.id, {
          lessonId: lesson.id,
          title: lesson.title,
          subjectName,
          learningStatus: "UNDERSTOOD",
        });
      }
      return next;
    });
  }

  function setLessonStatus(lessonId: string, status: LearningStatusType) {
    setSelectedLessons((prev) => {
      const next = new Map(prev);
      const item = next.get(lessonId);
      if (item) {
        next.set(lessonId, { ...item, learningStatus: status });
      }
      return next;
    });
  }

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const totalCount =
      existingAttachments.length + pendingFiles.length + files.length;
    if (totalCount > 4) {
      setError("Maximum 4 attachments (PDF or image) allowed per entry.");
      return;
    }

    const validNext: Array<{ file: File; previewUrl: string | null }> = [];
    for (const file of files) {
      if (
        ![
          "image/jpeg",
          "image/png",
          "image/webp",
          "image/gif",
          "application/pdf",
        ].includes(file.type)
      ) {
        setError(`"${file.name}" is not a supported PDF or image file.`);
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError(`"${file.name}" exceeds the 5 MB per-file limit.`);
        return;
      }
      validNext.push({
        file,
        previewUrl: file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : null,
      });
    }

    setPendingFiles((prev) => [...prev, ...validNext]);
    e.target.value = "";
  }

  function removePendingFile(idx: number) {
    setPendingFiles((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(idx, 1);
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
      return copy;
    });
  }

  async function removeExistingAttachment(attId: string) {
    const res = await fetch(`/api/attachments/${attId}`, { method: "DELETE" });
    if (res.ok) {
      setExistingAttachments((prev) => prev.filter((a) => a.id !== attId));
    }
  }

  const selectedArray = Array.from(selectedLessons.values());
  const totalMinutes = hours * 60 + minutes;

  function handleOpenConfirm(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (selectedArray.length === 0) {
      setError("Please select at least one lesson from the curriculum before submitting.");
      return;
    }
    setShowConfirm(true);
  }

  async function handleConfirmSave() {
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        ...(isEditing ? {} : { studyDate }),
        lessons: selectedArray.map((l) => ({
          lessonId: l.lessonId,
          learningStatus: l.learningStatus,
        })),
        hours: Number(hours),
        minutes: Number(minutes),
        sessionNotes,
        understoodNotes,
        difficultNotes,
        revisionNotes,
        additionalNotes,
      };

      const url = isEditing ? `/api/journals/${editJournal!.id}` : "/api/journals";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save study journal.");
        setSubmitting(false);
        setShowConfirm(false);
        return;
      }

      const targetJournalId = isEditing ? editJournal!.id : data.journal.id;

      // Upload attached PDFs / images if any
      let uploadedCount = 0;
      if (pendingFiles.length > 0 && targetJournalId) {
        const fd = new FormData();
        fd.append("journalId", targetJournalId);
        for (const item of pendingFiles) {
          fd.append("files", item.file);
        }
        const upRes = await fetch("/api/attachments", {
          method: "POST",
          body: fd,
        });
        if (!upRes.ok) {
          const upErr = await upRes.json().catch(() => ({}));
          setError(
            upErr.error ||
              "Journal saved, but some attachments failed to upload. You can re-attach them from Study History."
          );
        } else {
          uploadedCount = pendingFiles.length;
        }
      }

      if (isEditing) {
        router.push("/journal");
        router.refresh();
        return;
      }

      setSubmittedResult({
        xpEarned: data.xpEarned ?? 0,
        totalXp: data.totalXp ?? 0,
        currentStreak: data.currentStreak ?? 0,
        newlyUnlockedAchievements: data.newlyUnlockedAchievements ?? [],
        uploadedCount,
      });
      setShowConfirm(false);
      setSubmitting(false);
      router.refresh();
    } catch {
      setError("Network error while saving journal. Please retry.");
      setSubmitting(false);
    }
  }

  if (submittedResult) {
    return (
      <div className="max-w-xl mx-auto py-8 space-y-6">
        <Card className="border-emerald-200 dark:border-emerald-500/30 shadow-md">
          <CardContent className="p-6 sm:p-8 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight">
                Study Journal Saved
              </h1>
              <p className="text-sm text-muted-foreground">
                Logged {selectedArray.length} lesson{selectedArray.length === 1 ? "" : "s"} ({formatMinutesToHoursText(totalMinutes)})
                {submittedResult.uploadedCount > 0
                  ? ` + ${submittedResult.uploadedCount} attachment${submittedResult.uploadedCount === 1 ? "" : "s"}`
                  : ""}{" "}
                for {studyDate}.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-500/30 dark:bg-blue-500/10">
                <div className="text-xs text-muted-foreground">XP Earned</div>
                <div className="mt-1 text-2xl font-mono font-semibold text-blue-700 dark:text-blue-300">
                  +{submittedResult.xpEarned} XP
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  Total: {submittedResult.totalXp} XP
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                <div className="text-xs text-muted-foreground">Active Streak</div>
                <div className="mt-1 flex items-center justify-center gap-1.5 text-2xl font-semibold text-amber-700 dark:text-amber-300">
                  <Flame className="h-5 w-5" />
                  {submittedResult.currentStreak}d
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  Asia/Kolkata
                </div>
              </div>
            </div>

            {submittedResult.newlyUnlockedAchievements.length > 0 && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-left space-y-2 dark:border-blue-500/30 dark:bg-blue-500/10">
                <div className="flex items-center gap-2 text-sm font-medium text-blue-800 dark:text-blue-200">
                  <Award className="h-4 w-4" />
                  New Achievement Unlocked!
                </div>
                <div className="flex flex-wrap gap-2">
                  {submittedResult.newlyUnlockedAchievements.map((name) => (
                    <Badge key={name} variant="default">
                      <Sparkles className="h-3 w-3" />
                      {name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <Link href="/dashboard" className="flex-1">
                <Button className="w-full" size="lg">
                  Dashboard
                </Button>
              </Link>
              <Link href="/leaderboard" className="flex-1">
                <Button variant="outline" className="w-full" size="lg">
                  Leaderboard
                </Button>
              </Link>
              <Link href="/journal" className="flex-1">
                <Button variant="secondary" className="w-full" size="lg">
                  History
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const timerHrs = String(Math.floor(elapsedSeconds / 3600)).padStart(2, "0");
  const timerMins = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, "0");
  const timerSecs = String(elapsedSeconds % 60).padStart(2, "0");

  return (
    <form onSubmit={handleOpenConfirm} className="space-y-5 pb-20 md:pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {isEditing ? "Edit Study Journal" : "Daily Journal"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {courseName} · Log lessons studied, reflections, and attach notes.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            type="button"
            variant={timerOpen ? "default" : "outline"}
            size="sm"
            onClick={() => setTimerOpen((v) => !v)}
          >
            <Timer className="h-3.5 w-3.5" />
            {timerRunning ? `${timerMins}:${timerSecs}` : "Focus Timer"}
          </Button>
          <Badge variant="default" className="px-3 py-1">
            <BookOpen className="h-3.5 w-3.5" />
            {selectedArray.length} selected
          </Badge>
        </div>
      </div>

      {/* Collapsible Built-In Focus Timer */}
      {timerOpen && (
        <Card className="border-blue-200 bg-blue-50/50 dark:border-blue-500/30 dark:bg-blue-500/10">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="font-mono text-2xl font-semibold tabular-nums text-blue-800 dark:text-blue-200">
                {timerHrs}:{timerMins}:{timerSecs}
              </div>
              <span className="text-xs text-muted-foreground">
                Track active study time &amp; apply straight to your log
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={timerRunning ? "outline" : "default"}
                onClick={() => setTimerRunning((r) => !r)}
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {timerRunning ? "Pause" : "Start"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSeconds(0);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              <Button
                type="button"
                size="sm"
                variant="success"
                disabled={elapsedSeconds < 60}
                onClick={applyTimerToDuration}
              >
                Use Duration
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1 & 2: Study Date & Duration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Calendar className="h-4 w-4 text-primary" />
                1. Study Date
              </CardTitle>
              <Badge variant="outline">{timezone}</Badge>
            </div>
            <CardDescription>
              Defaults to today in IST ({todayKey}).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Input
              id="study-date"
              type="date"
              value={studyDate}
              max={todayKey}
              disabled={isEditing || !allowBackdating}
              onChange={(e) => setStudyDate(e.target.value)}
            />
            {!allowBackdating && !isEditing && (
              <p className="text-xs text-muted-foreground mt-1.5">
                Backdating is disabled to keep streaks fair.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              2. Study Duration
            </CardTitle>
            <CardDescription>
              Focused time spent on today&apos;s lectures.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="study-hours" className="text-xs">Hours</Label>
              <Input
                id="study-hours"
                type="number"
                min={0}
                max={24}
                value={hours}
                onChange={(e) => setHours(Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="study-minutes" className="text-xs">Minutes</Label>
              <Input
                id="study-minutes"
                type="number"
                min={0}
                max={59}
                value={minutes}
                onChange={(e) => setMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="session-notes" className="text-xs">Session Tag</Label>
              <Input
                id="session-notes"
                placeholder="Morning"
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* STEP 3: Curriculum Selection */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-sm">
                3. Select Subjects &amp; Lessons
              </CardTitle>
              <CardDescription>
                Pick lessons across any subjects you studied today.
              </CardDescription>
            </div>
            <Badge variant={selectedArray.length > 0 ? "success" : "secondary"}>
              {selectedArray.length} Selected
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search lessons..."
                className="pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <select
              aria-label="Filter by subject"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="ALL">All Subjects ({subjects.length})</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5">
            {filteredSubjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No lessons match your search filter.
              </div>
            ) : (
              filteredSubjects.map((subject, idx) => {
                const tone = getSubjectTone(idx);
                const isOpen =
                  expandedSubjects.has(subject.id) || searchQuery.trim().length > 0;
                const selectedInSubject = subject.lessons.filter((l) =>
                  selectedLessons.has(l.id)
                ).length;

                return (
                  <div
                    key={subject.id}
                    className="rounded-xl border border-border bg-background/50 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSubjectExpand(subject.id)}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-secondary/60 transition-colors min-h-[52px]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-primary" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                        <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", tone.dot)} />
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">
                            {subject.name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {subject.completedLessons}/{subject.totalLessons} completed
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {selectedInSubject > 0 && (
                          <Badge variant="default">{selectedInSubject} picked</Badge>
                        )}
                        <Badge variant="outline" className="hidden sm:inline-flex">
                          {subject.lessons.length}
                        </Badge>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-border divide-y divide-border/60 bg-card">
                        {subject.lessons.map((lesson) => {
                          const checked = selectedLessons.has(lesson.id);
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => toggleLesson(lesson, subject.name)}
                              className={cn(
                                "w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors min-h-[46px]",
                                checked
                                  ? "bg-blue-50/70 hover:bg-blue-50 dark:bg-blue-500/10 dark:hover:bg-blue-500/15"
                                  : "hover:bg-secondary/40"
                              )}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={cn(
                                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                                    checked
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-slate-300 dark:border-slate-600 bg-background"
                                  )}
                                >
                                  {checked && <Check className="h-3.5 w-3.5" />}
                                </div>
                                <span className={cn("text-sm truncate", checked && "font-medium")}>
                                  {lesson.title}
                                </span>
                              </div>
                              {lesson.progress && (
                                <Badge variant="outline" className="shrink-0 text-[11px]">
                                  {lesson.progress.timesStudied}×
                                </Badge>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* STEP 4: Understanding Status */}
      {selectedArray.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">4. Rate Understanding</CardTitle>
            <CardDescription>
              Lessons marked &quot;Difficult / Needs Revision&quot; are automatically added to your Revision Queue.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {selectedArray.map((item) => (
              <div
                key={item.lessonId}
                className="rounded-xl border border-border bg-background/60 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.subjectName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedLessons((prev) => {
                        const next = new Map(prev);
                        next.delete(item.lessonId);
                        return next;
                      })
                    }
                    className="text-xs text-muted-foreground hover:text-rose-600 px-2 py-1"
                  >
                    Remove
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STATUS_OPTIONS.map((opt) => {
                    const active = item.learningStatus === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setLessonStatus(item.lessonId, opt.value)}
                        className={cn(
                          "rounded-lg border px-2.5 py-2.5 text-xs font-medium text-center transition-all min-h-[40px]",
                          active
                            ? opt.tone
                            : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* STEP 5: Personal Reflections & PDF/Image Attachments */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">5. Personal Reflections &amp; Attachments (Private)</CardTitle>
          <CardDescription>
            Attach handwritten notes, diagrams, mindmaps, or PDFs (up to 4 files, 5 MB each). Private to you.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="understood-notes">What I Understood</Label>
              <Textarea
                id="understood-notes"
                placeholder="What concepts did you understand today?"
                value={understoodNotes}
                onChange={(e) => setUnderstoodNotes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="difficult-notes">What I Found Difficult</Label>
              <Textarea
                id="difficult-notes"
                placeholder="What topics, concepts, or explanations were challenging?"
                value={difficultNotes}
                onChange={(e) => setDifficultNotes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="revision-notes">What I Need to Revise</Label>
              <Textarea
                id="revision-notes"
                placeholder="What should you revisit in the future?"
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="additional-notes">Additional Notes</Label>
              <Textarea
                id="additional-notes"
                placeholder="Any other observations or reminders?"
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
              />
            </div>
          </div>

          {/* File Attachments */}
          <div className="space-y-3 pt-2 border-t border-border">
            <div className="flex items-center justify-between gap-2">
              <Label className="flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-primary" />
                Attach PDFs or Images ({existingAttachments.length + pendingFiles.length}/4)
              </Label>
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                  multiple
                  className="hidden"
                  onChange={handleFilePick}
                />
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/70 px-3 py-1.5 text-xs font-medium hover:bg-secondary transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  Choose Files
                </span>
              </label>
            </div>

            {(existingAttachments.length > 0 || pendingFiles.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {existingAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/70 p-2.5 text-xs"
                  >
                    <a
                      href={`/api/attachments/${att.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2.5 min-w-0 hover:underline"
                    >
                      {att.mimeType === "application/pdf" ? (
                        <FileText className="h-4 w-4 text-rose-600 shrink-0" />
                      ) : (
                        <ImageIcon className="h-4 w-4 text-blue-600 shrink-0" />
                      )}
                      <span className="truncate font-medium">{att.fileName}</span>
                      <span className="text-muted-foreground shrink-0">
                        ({formatBytes(att.sizeBytes)})
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() => removeExistingAttachment(att.id)}
                      className="p-1 text-muted-foreground hover:text-rose-600"
                      title="Delete attachment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                {pendingFiles.map((item, idx) => (
                  <div
                    key={`${item.file.name}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/50 dark:border-blue-500/30 dark:bg-blue-500/10 p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-8 w-8 rounded object-cover border border-border shrink-0"
                        />
                      ) : (
                        <FileText className="h-4 w-4 text-rose-600 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-medium">{item.file.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatBytes(item.file.size)} · Ready to upload
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removePendingFile(idx)}
                      className="p-1 text-muted-foreground hover:text-rose-600"
                      title="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* STEP 6: Review & Confirm */}
      {showConfirm ? (
        <Card className="border-primary/40 shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg">Confirm Study Journal</CardTitle>
            <CardDescription>
              Review your selections before saving.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-sm">
              <div className="rounded-xl bg-secondary/60 p-3">
                <span className="text-xs text-muted-foreground block">Date</span>
                <span className="font-semibold">{studyDate}</span>
              </div>
              <div className="rounded-xl bg-secondary/60 p-3">
                <span className="text-xs text-muted-foreground block">Lessons</span>
                <span className="font-semibold">{selectedArray.length} selected</span>
              </div>
              <div className="rounded-xl bg-secondary/60 p-3">
                <span className="text-xs text-muted-foreground block">Duration</span>
                <span className="font-semibold">{formatMinutesToHoursText(totalMinutes)}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {selectedArray.map((l) => (
                <Badge key={l.lessonId} variant="outline" className="py-1 px-2.5">
                  {l.title} · {STATUS_OPTIONS.find((s) => s.value === l.learningStatus)?.short}
                </Badge>
              ))}
            </div>

            {pendingFiles.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Attachments to upload: {pendingFiles.map((f) => f.file.name).join(", ")}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <Button
                type="button"
                variant="success"
                size="lg"
                className="flex-1"
                disabled={submitting}
                onClick={handleConfirmSave}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    {isEditing ? "Save Changes" : "Confirm & Submit"}
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={submitting}
                onClick={() => setShowConfirm(false)}
              >
                Back to Edit
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="sticky bottom-20 md:bottom-4 z-20">
          <div className="rounded-2xl border border-border bg-card p-3 shadow-md flex items-center justify-between gap-3">
            <div className="text-xs sm:text-sm px-1">
              <span className="font-semibold">{selectedArray.length}</span> lesson{selectedArray.length === 1 ? "" : "s"} ·{" "}
              <span className="font-semibold">{formatMinutesToHoursText(totalMinutes)}</span>
              {pendingFiles.length > 0 && (
                <span className="text-muted-foreground"> · {pendingFiles.length} file{pendingFiles.length === 1 ? "" : "s"}</span>
              )}
            </div>
            <Button type="submit" size="lg" className="px-6">
              Review &amp; Submit
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
