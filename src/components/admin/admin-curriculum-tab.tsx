"use client";

import React, { useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Download,
  Edit2,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { StudyGroupRow } from "./admin-groups-tab";

export interface AdminCurriculumSubject {
  id: string;
  groupId: string | null;
  groupName: string | null;
  name: string;
  description: string | null;
  displayOrder: number;
  isActive: boolean;
  lessons: Array<{
    id: string;
    subjectId: string;
    title: string;
    displayOrder: number;
    isActive: boolean;
    usageCount: number;
  }>;
}

export function AdminCurriculumTab({
  initialSubjects,
  groups,
}: {
  initialSubjects: AdminCurriculumSubject[];
  groups: StudyGroupRow[];
}) {
  const [subjects, setSubjects] = useState(initialSubjects);
  const [groupFilter, setGroupFilter] = useState<string>("ALL");
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectDesc, setNewSubjectDesc] = useState("");
  const [newSubjectGroupId, setNewSubjectGroupId] = useState<string>(
    groups[0]?.id ?? ""
  );

  const [newLessonTitle, setNewLessonTitle] = useState("");
  const [targetSubjectId, setTargetSubjectId] = useState(
    initialSubjects[0]?.id ?? ""
  );

  const [csvInput, setCsvInput] = useState("");
  const [csvGroupId, setCsvGroupId] = useState<string>(groups[0]?.id ?? "");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubjectName, setEditSubjectName] = useState("");
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [editLessonTitle, setEditLessonTitle] = useState("");
  const [editLessonSubjectId, setEditLessonSubjectId] = useState("");

  async function reloadCurriculum() {
    const res = await fetch("/api/admin/curriculum");
    if (res.ok) {
      const data = await res.json();
      setSubjects(data.subjects);
      if (!targetSubjectId && data.subjects[0]) {
        setTargetSubjectId(data.subjects[0].id);
      }
    }
  }

  async function handleCreateSubject(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_subject",
        name: newSubjectName,
        description: newSubjectDesc,
        groupId: newSubjectGroupId || null,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setNewSubjectName("");
      setNewSubjectDesc("");
      setMsg({ type: "ok", text: `Subject "${data.subject.name}" created.` });
      await reloadCurriculum();
    } else {
      setMsg({ type: "err", text: data.error || "Failed to add subject." });
    }
  }

  async function handleCreateLesson(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_lesson",
        subjectId: targetSubjectId,
        title: newLessonTitle,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setNewLessonTitle("");
      setMsg({ type: "ok", text: `Lesson "${data.lesson.title}" added.` });
      await reloadCurriculum();
    } else {
      setMsg({ type: "err", text: data.error || "Failed to add lesson." });
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "bulk_import_csv",
        csv: csvInput,
        groupId: csvGroupId || null,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setCsvInput("");
      setMsg({
        type: "ok",
        text: `Imported ${data.imported.lessonsCreated} new lessons across ${data.imported.subjectsCreated} new subjects.`,
      });
      await reloadCurriculum();
    } else {
      setMsg({ type: "err", text: data.error || "CSV import failed." });
    }
  }

  async function handleSaveSubjectEdit(id: string) {
    const res = await fetch(`/api/admin/curriculum/subjects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editSubjectName }),
    });
    if (res.ok) {
      setEditingSubjectId(null);
      await reloadCurriculum();
    }
  }

  async function handleToggleSubjectActive(s: AdminCurriculumSubject) {
    await fetch(`/api/admin/curriculum/subjects/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !s.isActive }),
    });
    await reloadCurriculum();
  }

  async function handleDeleteSubject(id: string) {
    setMsg(null);
    const res = await fetch(`/api/admin/curriculum/subjects/${id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: data.error });
    } else {
      await reloadCurriculum();
    }
  }

  async function handleMoveSubject(idx: number, dir: -1 | 1) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= subjects.length) return;
    const copy = [...subjects];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setSubjects(copy);
    await fetch("/api/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reorder_subjects",
        orderedIds: copy.map((s) => s.id),
      }),
    });
    await reloadCurriculum();
  }

  async function handleSaveLessonEdit(id: string) {
    const res = await fetch(`/api/admin/curriculum/lessons/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editLessonTitle,
        subjectId: editLessonSubjectId,
      }),
    });
    if (res.ok) {
      setEditingLessonId(null);
      await reloadCurriculum();
    }
  }

  async function handleToggleLessonActive(lessonId: string, isActive: boolean) {
    await fetch(`/api/admin/curriculum/lessons/${lessonId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !isActive }),
    });
    await reloadCurriculum();
  }

  async function handleDeleteLesson(lessonId: string) {
    setMsg(null);
    const res = await fetch(`/api/admin/curriculum/lessons/${lessonId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: data.error });
    } else {
      await reloadCurriculum();
    }
  }

  async function handleMoveLesson(
    subject: AdminCurriculumSubject,
    idx: number,
    dir: -1 | 1
  ) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= subject.lessons.length) return;
    const copy = [...subject.lessons];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    await fetch("/api/admin/curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reorder_lessons",
        orderedIds: copy.map((l) => l.id),
      }),
    });
    await reloadCurriculum();
  }

  const totalLessons = subjects.reduce((sum, s) => sum + s.lessons.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            Dynamic Curriculum ({subjects.length} Subjects · {totalLessons} Lessons)
          </h2>
          <p className="text-xs text-muted-foreground">
            Archiving keeps historical student study logs intact while hiding items from active selection.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter curriculum by study group"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="h-9 rounded-lg border border-input bg-card px-3 text-xs font-medium"
          >
            <option value="ALL">All Groups</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <a href="/api/admin/curriculum?export=csv">
            <Button variant="outline" size="sm">
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </a>
        </div>
      </div>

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

      {/* Creation & Import Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Add Subject</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateSubject} className="space-y-2.5">
              <select
                value={newSubjectGroupId}
                onChange={(e) => setNewSubjectGroupId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs"
              >
                <option value="">Shared (All Groups)</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <Input
                placeholder="Subject Name (e.g. DATA STRUCTURES)"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                required
              />
              <Input
                placeholder="Description (optional)"
                value={newSubjectDesc}
                onChange={(e) => setNewSubjectDesc(e.target.value)}
              />
              <Button type="submit" size="sm" className="w-full">
                <Plus className="h-3.5 w-3.5" />
                Add Subject
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Add Lesson</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateLesson} className="space-y-2.5">
              <select
                value={targetSubjectId}
                onChange={(e) => setTargetSubjectId(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background/80 px-3 text-sm"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Input
                placeholder="Exact Lesson Title"
                value={newLessonTitle}
                onChange={(e) => setNewLessonTitle(e.target.value)}
                required
              />
              <Button type="submit" size="sm" className="w-full">
                <Plus className="h-3.5 w-3.5" />
                Add Lesson
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Bulk Import CSV</CardTitle>
            <CardDescription className="text-xs">
              Format: Subject,Lesson per line
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleBulkImport} className="space-y-2.5">
              <select
                value={csvGroupId}
                onChange={(e) => setCsvGroupId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs"
              >
                <option value="">Shared (All Groups)</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <Textarea
                className="min-h-[76px] text-xs font-mono"
                placeholder={"Subject,Lesson\nANATOMY,Anatomy 5th Oct Part 1"}
                value={csvInput}
                onChange={(e) => setCsvInput(e.target.value)}
                required
              />
              <Button type="submit" size="sm" variant="secondary" className="w-full">
                <Upload className="h-3.5 w-3.5" />
                Import Rows
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Subjects & Lessons List */}
      <div className="space-y-4">
        {subjects
          .filter((s) => groupFilter === "ALL" || s.groupId === groupFilter)
          .map((subject, sIdx) => (
          <Card key={subject.id} className={!subject.isActive ? "opacity-70" : undefined}>
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              {editingSubjectId === subject.id ? (
                <div className="flex items-center gap-2 flex-1">
                  <Input
                    value={editSubjectName}
                    onChange={(e) => setEditSubjectName(e.target.value)}
                    className="max-w-xs"
                  />
                  <Button size="sm" onClick={() => handleSaveSubjectEdit(subject.id)}>
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditingSubjectId(null)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">{subject.name}</CardTitle>
                  {subject.groupName && (
                    <Badge variant="default">{subject.groupName}</Badge>
                  )}
                  <Badge variant={subject.isActive ? "success" : "outline"}>
                    {subject.isActive ? "Active" : "Archived"}
                  </Badge>
                  <Badge variant="secondary">{subject.lessons.length} lessons</Badge>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={sIdx === 0}
                  onClick={() => handleMoveSubject(sIdx, -1)}
                  title="Move up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={sIdx === subjects.length - 1}
                  onClick={() => handleMoveSubject(sIdx, 1)}
                  title="Move down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingSubjectId(subject.id);
                    setEditSubjectName(subject.name);
                  }}
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleToggleSubjectActive(subject)}
                >
                  {subject.isActive ? (
                    <>
                      <Archive className="h-3.5 w-3.5" />
                      Archive
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore
                    </>
                  )}
                </Button>
                {subject.lessons.length === 0 && (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleDeleteSubject(subject.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="pt-0">
              <div className="divide-y divide-border/50 rounded-lg border border-border/60">
                {subject.lessons.map((lesson, lIdx) => (
                  <div
                    key={lesson.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-3 py-2.5 text-sm"
                  >
                    {editingLessonId === lesson.id ? (
                      <div className="flex flex-wrap items-center gap-2 flex-1">
                        <Input
                          value={editLessonTitle}
                          onChange={(e) => setEditLessonTitle(e.target.value)}
                          className="max-w-sm h-8 text-xs"
                        />
                        <select
                          value={editLessonSubjectId}
                          onChange={(e) => setEditLessonSubjectId(e.target.value)}
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                        >
                          {subjects.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.name}
                            </option>
                          ))}
                        </select>
                        <Button size="sm" onClick={() => handleSaveLessonEdit(lesson.id)}>
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingLessonId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs text-muted-foreground w-6">
                          {lIdx + 1}.
                        </span>
                        <span
                          className={`truncate ${
                            !lesson.isActive ? "line-through text-muted-foreground" : ""
                          }`}
                        >
                          {lesson.title}
                        </span>
                        {!lesson.isActive && <Badge variant="outline">Archived</Badge>}
                        {lesson.usageCount > 0 && (
                          <span className="text-[11px] text-muted-foreground">
                            ({lesson.usageCount} logs)
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={lIdx === 0}
                        onClick={() => handleMoveLesson(subject, lIdx, -1)}
                      >
                        <ArrowUp className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={lIdx === subject.lessons.length - 1}
                        onClick={() => handleMoveLesson(subject, lIdx, 1)}
                      >
                        <ArrowDown className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingLessonId(lesson.id);
                          setEditLessonTitle(lesson.title);
                          setEditLessonSubjectId(lesson.subjectId);
                        }}
                      >
                        <Edit2 className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          handleToggleLessonActive(lesson.id, lesson.isActive)
                        }
                        title={lesson.isActive ? "Archive lesson" : "Restore lesson"}
                      >
                        {lesson.isActive ? (
                          <Archive className="h-3 w-3" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                      </Button>
                      {lesson.usageCount === 0 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteLesson(lesson.id)}
                          title="Delete unused lesson"
                        >
                          <Trash2 className="h-3 w-3 text-red-400" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
