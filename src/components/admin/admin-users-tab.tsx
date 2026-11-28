"use client";

import React, { useState } from "react";
import { KeyRound, Loader2, Plus, Shield, UserCheck, UserX } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatMinutesToHoursText } from "@/lib/time";
import type { StudyGroupRow } from "./admin-groups-tab";

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  username: string;
  role: "ADMIN" | "STUDENT";
  groupId: string | null;
  groupName: string | null;
  isActive: boolean;
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
  journalsCount: number;
  lessonsStudied: number;
  totalStudyMinutes: number;
  createdAt: string;
}

export interface InviteRow {
  id: string;
  code: string;
  role: "ADMIN" | "STUDENT";
  groupId: string | null;
  groupName: string | null;
  maxUses: number;
  usageCount: number;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export function AdminUsersTab({
  initialUsers,
  initialInvites,
  groups,
}: {
  initialUsers: AdminUserRow[];
  initialInvites: InviteRow[];
  groups: StudyGroupRow[];
}) {
  const [users, setUsers] = useState(initialUsers);
  const [invites, setInvites] = useState(initialInvites);

  // Create user state
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"STUDENT" | "ADMIN">("STUDENT");
  const [groupId, setGroupId] = useState<string>(groups[0]?.id ?? "");
  const [creating, setCreating] = useState(false);

  // Invite code state
  const [inviteMaxUses, setInviteMaxUses] = useState(5);
  const [inviteExpiryDays, setInviteExpiryDays] = useState(14);
  const [inviteGroupId, setInviteGroupId] = useState<string>(groups[0]?.id ?? "");
  const [creatingInvite, setCreatingInvite] = useState(false);

  // Password reset inline modal/input
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function reloadUsersAndInvites() {
    const [uRes, iRes] = await Promise.all([
      fetch("/api/admin/users"),
      fetch("/api/admin/invites"),
    ]);
    if (uRes.ok) {
      const d = await uRes.json();
      setUsers(d.users);
    }
    if (iRes.ok) {
      const d = await iRes.json();
      setInvites(d.invites);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setMsg(null);

    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, username, email, password, role, groupId: groupId || null }),
    });
    const data = await res.json();
    if (res.ok) {
      setMsg({ type: "ok", text: `Created account for ${data.user.name} (@${data.user.username}).` });
      setName("");
      setUsername("");
      setEmail("");
      setPassword("");
      await reloadUsersAndInvites();
    } else {
      setMsg({ type: "err", text: data.error || "Failed to create user." });
    }
    setCreating(false);
  }

  async function handleToggleActive(u: AdminUserRow) {
    setMsg(null);
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    const data = await res.json();
    if (res.ok) {
      setMsg({
        type: "ok",
        text: `${u.name} has been ${!u.isActive ? "reactivated" : "deactivated"}.`,
      });
      await reloadUsersAndInvites();
    } else {
      setMsg({ type: "err", text: data.error || "Update failed." });
    }
  }

  async function handleRoleToggle(u: AdminUserRow) {
    const nextRole = u.role === "ADMIN" ? "STUDENT" : "ADMIN";
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    if (res.ok) {
      setMsg({ type: "ok", text: `Updated ${u.name}'s role to ${nextRole}.` });
      await reloadUsersAndInvites();
    }
  }

  async function handleChangeGroup(u: AdminUserRow, nextGroupId: string) {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId: nextGroupId || null }),
    });
    if (res.ok) {
      setMsg({ type: "ok", text: `Updated study group for ${u.name}.` });
      await reloadUsersAndInvites();
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetUserId || resetPasswordValue.length < 8) return;
    const res = await fetch(`/api/admin/users/${resetUserId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resetPassword: resetPasswordValue }),
    });
    const data = await res.json();
    if (res.ok) {
      setMsg({ type: "ok", text: "Password reset successfully." });
      setResetUserId(null);
      setResetPasswordValue("");
    } else {
      setMsg({ type: "err", text: data.error || "Password reset failed." });
    }
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    setCreatingInvite(true);
    const res = await fetch("/api/admin/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        maxUses: Number(inviteMaxUses),
        expiresInDays: Number(inviteExpiryDays),
        role: "STUDENT",
        groupId: inviteGroupId || null,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setMsg({ type: "ok", text: `Generated invite code: ${data.invite.code}` });
      await reloadUsersAndInvites();
    }
    setCreatingInvite(false);
  }

  async function handleDeactivateInvite(id: string) {
    await fetch(`/api/admin/invites?id=${id}`, { method: "DELETE" });
    await reloadUsersAndInvites();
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create Account */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4 text-primary" />
              Create User Account
            </CardTitle>
            <CardDescription>
              Provision a student or administrator account with assigned credentials.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Full Name</Label>
                  <Input
                    placeholder="Priya Nair"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Username</Label>
                  <Input
                    placeholder="priya"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase())}
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    placeholder="priya@med.in"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Role</Label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as "STUDENT" | "ADMIN")}
                    className="h-10 w-full rounded-lg border border-input bg-background/80 px-3 text-sm"
                  >
                    <option value="STUDENT">STUDENT</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Study Group</Label>
                  <select
                    value={groupId}
                    onChange={(e) => setGroupId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    <option value="">All / Unassigned</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Temporary Password (min 8 chars)</Label>
                  <Input
                    type="password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Account
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Invitation Codes */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-primary" />
              Invitation Codes
            </CardTitle>
            <CardDescription>
              Generate time-limited invite codes for new study group members.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleCreateInvite} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
              <div className="space-y-1 col-span-2 sm:col-span-1">
                <Label>Group</Label>
                <select
                  value={inviteGroupId}
                  onChange={(e) => setInviteGroupId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-input bg-background px-2 text-xs"
                >
                  <option value="">Any Group</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Max Uses</Label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={inviteMaxUses}
                  onChange={(e) => setInviteMaxUses(Number(e.target.value) || 1)}
                />
              </div>
              <div className="space-y-1">
                <Label>Days</Label>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  value={inviteExpiryDays}
                  onChange={(e) => setInviteExpiryDays(Number(e.target.value) || 7)}
                />
              </div>
              <Button type="submit" disabled={creatingInvite}>
                Generate
              </Button>
            </form>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-lg border border-border/70 bg-background/40 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-300">
                      {inv.code}
                    </span>
                    <span className="ml-2 text-muted-foreground">
                      {inv.usageCount}/{inv.maxUses} used{inv.groupName ? ` · ${inv.groupName}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={inv.isActive ? "success" : "outline"}>
                      {inv.isActive ? "Active" : "Inactive"}
                    </Badge>
                    {inv.isActive && (
                      <button
                        type="button"
                        onClick={() => handleDeactivateInvite(inv.id)}
                        className="text-red-400 hover:underline"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Password Reset Box */}
      {resetUserId && (
        <Card className="border-amber-500/40">
          <CardContent className="p-4">
            <form onSubmit={handleResetPassword} className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1 space-y-1 w-full">
                <Label>
                  Set New Password for{" "}
                  {users.find((u) => u.id === resetUserId)?.name}
                </Label>
                <Input
                  type="password"
                  minLength={8}
                  placeholder="Enter new password (min 8 chars)"
                  value={resetPasswordValue}
                  onChange={(e) => setResetPasswordValue(e.target.value)}
                  required
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" variant="default">
                  Save Password
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setResetUserId(null);
                    setResetPasswordValue("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Users Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registered Users ({users.length})</CardTitle>
          <CardDescription>
            Manage account status, roles, passwords, and inspect individual study progress.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/70 text-left text-xs uppercase text-muted-foreground">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Group</th>
                  <th className="py-3 px-4">Role / Status</th>
                  <th className="py-3 px-4 text-right">XP</th>
                  <th className="py-3 px-4 text-right">Streak</th>
                  <th className="py-3 px-4 text-right">Lessons / Hrs</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-secondary/20">
                    <td className="py-3 px-4">
                      <p className="font-medium">{u.name}</p>
                      <p className="text-xs text-muted-foreground">
                        @{u.username} · {u.email}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Study group for ${u.name}`}
                        value={u.groupId ?? ""}
                        onChange={(e) => handleChangeGroup(u, e.target.value)}
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="">All / Unassigned</option>
                        {groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={u.role === "ADMIN" ? "default" : "secondary"}>
                          {u.role}
                        </Badge>
                        <Badge variant={u.isActive ? "success" : "destructive"}>
                          {u.isActive ? "Active" : "Disabled"}
                        </Badge>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono">{u.totalXp}</td>
                    <td className="py-3 px-4 text-right">{u.currentStreak}d</td>
                    <td className="py-3 px-4 text-right text-xs text-muted-foreground">
                      {u.lessonsStudied} les · {formatMinutesToHoursText(u.totalStudyMinutes)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setResetUserId(u.id);
                            setResetPasswordValue("");
                          }}
                        >
                          Reset PW
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRoleToggle(u)}
                          title="Toggle role"
                        >
                          <Shield className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant={u.isActive ? "destructive" : "success"}
                          onClick={() => handleToggleActive(u)}
                        >
                          {u.isActive ? (
                            <UserX className="h-3.5 w-3.5" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
