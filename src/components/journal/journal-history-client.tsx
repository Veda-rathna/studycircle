"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Filter,
  List,
  Paperclip,
  Search,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/layout/app-shell";
import { formatMinutesToHoursText } from "@/lib/time";
import { getSubjectTone } from "@/lib/subject-colors";
import { cn } from "@/lib/utils";

export interface JournalItem {
  id: string;
  studyDate: string;
  totalStudyMinutes: number;
  sessionNotes: string | null;
  understoodNotes: string | null;
  difficultNotes: string | null;
  revisionNotes: string | null;
  additionalNotes: string | null;
  countsForStreak: boolean;
  submittedAt: string;
  canEdit: boolean;
  attachments?: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
  lessons: Array<{
    id: string;
    lessonId: string;
    title: string;
    subjectId: string;
    subjectName: string;
    learningStatus: string;
  }>;
}

export function JournalHistoryClient({
  initialJournals,
  subjects,
  studentName,
}: {
  initialJournals: JournalItem[];
  subjects: Array<{ id: string; name: string }>;
  studentName: string;
}) {
  const [viewMode, setViewMode] = useState<"timeline" | "calendar">("timeline");
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [calendarMonth, setCalendarMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialJournals.filter((j) => {
      if (dateFilter && j.studyDate !== dateFilter) return false;
      if (
        subjectFilter &&
        !j.lessons.some((l) => l.subjectId === subjectFilter)
      ) {
        return false;
      }
      if (
        statusFilter &&
        !j.lessons.some((l) => l.learningStatus === statusFilter)
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          j.understoodNotes,
          j.difficultNotes,
          j.revisionNotes,
          j.additionalNotes,
          j.sessionNotes,
          ...j.lessons.map((l) => `${l.title} ${l.subjectName}`),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [initialJournals, search, subjectFilter, statusFilter, dateFilter]);

  async function handleExportPdf() {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    let y = 44;
    const pageHeight = doc.internal.pageSize.getHeight();
    const maxWidth = 515;

    doc.setFontSize(16);
    doc.text(`StudyCircle Personal Study Journal — ${studentName}`, 40, y);
    y += 22;
    doc.setFontSize(10);
    doc.text(`Exported ${filtered.length} entries`, 40, y);
    y += 20;

    for (const entry of filtered) {
      if (y > pageHeight - 110) {
        doc.addPage();
        y = 44;
      }
      const subjectsText = Array.from(
        new Set(entry.lessons.map((l) => l.subjectName))
      ).join(", ");

      doc.setFontSize(12);
      doc.text(
        `${entry.studyDate}  |  ${formatMinutesToHoursText(entry.totalStudyMinutes)}  |  ${subjectsText}`,
        40,
        y
      );
      y += 16;
      doc.setFontSize(9.5);

      const lessonLine = `Lessons: ${entry.lessons
        .map((l) => `${l.title} [${l.learningStatus.replace(/_/g, " ")}]`)
        .join("; ")}`;
      const blocks = [
        lessonLine,
        entry.understoodNotes ? `What I Understood: ${entry.understoodNotes}` : "",
        entry.difficultNotes ? `What I Found Difficult: ${entry.difficultNotes}` : "",
        entry.revisionNotes ? `What I Need to Revise: ${entry.revisionNotes}` : "",
        entry.additionalNotes ? `Additional Notes: ${entry.additionalNotes}` : "",
      ].filter(Boolean);

      for (const block of blocks) {
        const lines = doc.splitTextToSize(block, maxWidth) as string[];
        for (const line of lines) {
          if (y > pageHeight - 50) {
            doc.addPage();
            y = 44;
          }
          doc.text(line, 40, y);
          y += 13;
        }
      }
      y += 12;
    }

    doc.save(`studycircle-journal-${calendarMonth}.pdf`);
  }

  const calendarDays = useMemo(() => {
    const [yearStr, monthStr] = calendarMonth.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();

    const byDate = new Map<string, JournalItem[]>();
    for (const j of initialJournals) {
      if (j.studyDate.startsWith(calendarMonth)) {
        if (!byDate.has(j.studyDate)) byDate.set(j.studyDate, []);
        byDate.get(j.studyDate)!.push(j);
      }
    }

    const cells: Array<{ day: number | null; dateKey: string | null; entries: JournalItem[] }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, dateKey: null, entries: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${calendarMonth}-${String(d).padStart(2, "0")}`;
      cells.push({ day: d, dateKey: key, entries: byDate.get(key) ?? [] });
    }
    return cells;
  }, [calendarMonth, initialJournals]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Personal Study Journal
          </h1>
          <p className="text-sm text-muted-foreground">
            Private archive of your lessons, reflections, and daily study sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              window.location.assign("/api/journals/export");
            }}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportPdf}>
            <FileText className="h-4 w-4" />
            Export PDF
          </Button>
          <div className="flex rounded-lg border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("timeline")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium",
                viewMode === "timeline"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground"
              )}
            >
              <List className="h-3.5 w-3.5" />
              Timeline
            </button>
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium",
                viewMode === "calendar"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground"
              )}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Calendar
            </button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search notes or lessons..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by understanding status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">All Learning Statuses</option>
            <option value="STUDIED">Studied</option>
            <option value="UNDERSTOOD">Understood</option>
            <option value="PARTIALLY_UNDERSTOOD">Partially understood</option>
            <option value="DIFFICULT_NEEDS_REVISION">Difficult / Needs Revision</option>
          </select>
          <div className="flex gap-2">
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by specific date"
            />
            {(search || subjectFilter || statusFilter || dateFilter) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setSubjectFilter("");
                  setStatusFilter("");
                  setDateFilter("");
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {viewMode === "calendar" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Study Calendar</CardTitle>
              <CardDescription>Tap a highlighted day to view its logs</CardDescription>
            </div>
            <Input
              type="month"
              value={calendarMonth}
              onChange={(e) => setCalendarMonth(e.target.value)}
              className="w-40"
            />
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-muted-foreground mb-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1 font-medium">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((cell, idx) =>
                cell.day === null ? (
                  <div key={`empty-${idx}`} className="h-16 sm:h-20 rounded-xl" />
                ) : (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => {
                      if (cell.entries.length > 0 && cell.dateKey) {
                        setDateFilter(cell.dateKey);
                        setViewMode("timeline");
                      }
                    }}
                    className={cn(
                      "h-16 sm:h-20 rounded-xl border p-1.5 text-left flex flex-col justify-between transition-colors",
                      cell.entries.length > 0
                        ? "border-emerald-300 bg-emerald-50 hover:bg-emerald-100/80 dark:border-emerald-500/40 dark:bg-emerald-500/15"
                        : "border-border bg-secondary/20 text-muted-foreground"
                    )}
                  >
                    <span className="text-xs font-medium">{cell.day}</span>
                    {cell.entries.length > 0 && (
                      <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 truncate">
                        {cell.entries.reduce((s, e) => s + e.lessons.length, 0)} les
                      </span>
                    )}
                  </button>
                )
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Timeline Entries */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="p-8 text-center space-y-2">
              <Filter className="h-7 w-7 mx-auto text-muted-foreground" />
              <p className="text-sm font-medium">No matching journal entries</p>
              <p className="text-xs text-muted-foreground">
                Log a new study session or adjust your active filters.
              </p>
            </CardContent>
          </Card>
        ) : (
          filtered.map((entry) => {
            const subjectNames = Array.from(
              new Set(entry.lessons.map((l) => l.subjectName))
            );
            return (
              <Card key={entry.id}>
                <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">{entry.studyDate}</CardTitle>
                      <Badge variant="outline">
                        <Clock className="h-3 w-3" />
                        {formatMinutesToHoursText(entry.totalStudyMinutes)}
                      </Badge>
                      {entry.countsForStreak && (
                        <Badge variant="success">Streak Day</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {subjectNames.map((name) => {
                        const tone = getSubjectTone(name);
                        return (
                          <span
                            key={name}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                              tone.pill
                            )}
                          >
                            <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} />
                            {name}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  {entry.canEdit && (
                    <Link href={`/daily-log?edit=${entry.id}`}>
                      <Button variant="outline" size="sm">
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit (24h window)
                      </Button>
                    </Link>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Lessons ({entry.lessons.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {entry.lessons.map((l) => (
                        <div
                          key={l.id}
                          className="flex items-center gap-2 rounded-lg border border-border bg-background/70 px-2.5 py-1.5 text-xs"
                        >
                          <span className="font-medium">{l.title}</span>
                          <StatusPill status={l.learningStatus} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    {entry.understoodNotes && (
                      <ReflectionBlock
                        title="What I Understood"
                        text={entry.understoodNotes}
                        tone="emerald"
                      />
                    )}
                    {entry.difficultNotes && (
                      <ReflectionBlock
                        title="What I Found Difficult"
                        text={entry.difficultNotes}
                        tone="amber"
                      />
                    )}
                    {entry.revisionNotes && (
                      <ReflectionBlock
                        title="What I Need to Revise"
                        text={entry.revisionNotes}
                        tone="blue"
                      />
                    )}
                    {entry.additionalNotes && (
                      <ReflectionBlock
                        title="Additional Notes"
                        text={entry.additionalNotes}
                        tone="slate"
                      />
                    )}
                  </div>

                  {entry.attachments && entry.attachments.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-border">
                      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        <Paperclip className="h-3.5 w-3.5" />
                        Attachments ({entry.attachments.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {entry.attachments.map((att) =>
                          att.mimeType.startsWith("image/") ? (
                            <a
                              key={att.id}
                              href={`/api/attachments/${att.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="group rounded-xl border border-border overflow-hidden bg-background hover:border-primary/50 transition-colors"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/attachments/${att.id}`}
                                alt={att.fileName}
                                className="h-28 w-full object-cover"
                              />
                              <div className="px-2.5 py-1.5 text-[11px] font-medium truncate flex items-center justify-between gap-1">
                                <span className="truncate">{att.fileName}</span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground group-hover:text-primary" />
                              </div>
                            </a>
                          ) : (
                            <a
                              key={att.id}
                              href={`/api/attachments/${att.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/70 px-3 py-2.5 text-xs hover:border-primary/50 transition-colors"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText className="h-4 w-4 text-rose-600 shrink-0" />
                                <span className="truncate font-medium">{att.fileName}</span>
                              </div>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            </a>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

function ReflectionBlock({
  title,
  text,
  tone,
}: {
  title: string;
  text: string;
  tone: "emerald" | "amber" | "blue" | "slate";
}) {
  const toneClass = {
    emerald:
      "border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/25 dark:bg-emerald-950/20",
    amber:
      "border-amber-200 bg-amber-50/60 dark:border-amber-500/25 dark:bg-amber-950/20",
    blue:
      "border-blue-200 bg-blue-50/60 dark:border-blue-500/25 dark:bg-blue-950/20",
    slate: "border-border bg-secondary/40",
  }[tone];

  return (
    <div className={cn("rounded-xl border p-3.5 space-y-1", toneClass)}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      <p className="text-sm whitespace-pre-wrap text-foreground/90">{text}</p>
    </div>
  );
}
