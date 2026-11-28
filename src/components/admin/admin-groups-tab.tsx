"use client";

import React, { useState } from "react";
import { Layers, Loader2, Plus, Archive, RotateCcw, Trash2, Edit2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export interface StudyGroupRow {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  whatsappGroupId: string | null;
  isActive: boolean;
  usersCount: number;
  subjectsCount: number;
  createdAt: string;
}

const PRESET_CATEGORIES = ["Medical", "Engineering", "Competitive Exams", "General"];

export function AdminGroupsTab({
  initialGroups,
  onGroupsChanged,
}: {
  initialGroups: StudyGroupRow[];
  onGroupsChanged?: (groups: StudyGroupRow[]) => void;
}) {
  const [groups, setGroups] = useState(initialGroups);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Engineering");
  const [description, setDescription] = useState("");
  const [whatsappGroupId, setWhatsappGroupId] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editWaId, setEditWaId] = useState("");

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function reloadGroups() {
    const res = await fetch("/api/admin/groups");
    if (res.ok) {
      const data = await res.json();
      setGroups(data.groups);
      onGroupsChanged?.(data.groups);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setMsg(null);
    const res = await fetch("/api/admin/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        category,
        description,
        whatsappGroupId: whatsappGroupId.trim() || null,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setName("");
      setDescription("");
      setWhatsappGroupId("");
      setMsg({ type: "ok", text: `Created study group "${data.group.name}".` });
      await reloadGroups();
    } else {
      setMsg({ type: "err", text: data.error || "Failed to create study group." });
    }
    setCreating(false);
  }

  async function handleSaveEdit(id: string) {
    const res = await fetch(`/api/admin/groups/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editName,
        category: editCategory,
        whatsappGroupId: editWaId.trim() || null,
      }),
    });
    if (res.ok) {
      setEditingId(null);
      setMsg({ type: "ok", text: "Group updated." });
      await reloadGroups();
    }
  }

  async function handleToggleActive(g: StudyGroupRow) {
    await fetch(`/api/admin/groups/${g.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !g.isActive }),
    });
    await reloadGroups();
  }

  async function handleDelete(id: string) {
    setMsg(null);
    const res = await fetch(`/api/admin/groups/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: data.error });
    } else {
      await reloadGroups();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Study Groups &amp; Cohorts</h2>
        <p className="text-xs text-muted-foreground">
          Create separate study circles (e.g. Medical, Engineering, GATE) with their own subjects, invite codes, and leaderboards.
        </p>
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-primary" />
            Create New Study Group
          </CardTitle>
          <CardDescription>
            Students assigned to a group see that group&apos;s curriculum and group leaderboard.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label>Group Name</Label>
              <Input
                placeholder="e.g. Engineering — Semester 5"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Category</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {PRESET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Description (Optional)</Label>
              <Input
                placeholder="Track details"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>WhatsApp Group JID (Optional)</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="120363...@g.us"
                  value={whatsappGroupId}
                  onChange={(e) => setWhatsappGroupId(e.target.value)}
                />
                <Button type="submit" disabled={creating}>
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create"}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {groups.map((g) => (
          <Card key={g.id} className={!g.isActive ? "opacity-65" : undefined}>
            <CardContent className="p-5 space-y-3">
              {editingId === g.id ? (
                <div className="space-y-2.5">
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Group name"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="h-9 rounded-lg border border-input bg-background px-2 text-xs"
                    >
                      {PRESET_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <Input
                      value={editWaId}
                      onChange={(e) => setEditWaId(e.target.value)}
                      placeholder="WhatsApp JID"
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => handleSaveEdit(g.id)}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-primary shrink-0" />
                        <h3 className="font-semibold text-base truncate">{g.name}</h3>
                      </div>
                      {g.description && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {g.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant="default">{g.category}</Badge>
                      <Badge variant={g.isActive ? "success" : "outline"}>
                        {g.isActive ? "Active" : "Archived"}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-xs text-muted-foreground">
                    <span>
                      {g.usersCount} members · {g.subjectsCount} subjects
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingId(g.id);
                          setEditName(g.name);
                          setEditCategory(g.category);
                          setEditWaId(g.whatsappGroupId ?? "");
                        }}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleActive(g)}
                      >
                        {g.isActive ? (
                          <Archive className="h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      {g.usersCount === 0 && g.subjectsCount === 0 && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleDelete(g.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
