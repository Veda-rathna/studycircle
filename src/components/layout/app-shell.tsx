"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  CalendarDays,
  CheckCircle2,
  Flame,
  LayoutDashboard,
  LogOut,
  Moon,
  PenSquare,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trophy,
  User,
  Zap,
} from "lucide-react";
import { cn, getInitials } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "@/components/providers";

export interface ShellUser {
  id: string;
  name: string;
  username: string;
  email: string;
  role: "ADMIN" | "STUDENT";
  totalXp: number;
  currentStreak: number;
}

const STUDENT_NAV = [
  { href: "/dashboard", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  { href: "/daily-log", label: "Daily journal", shortLabel: "Log", icon: PenSquare },
  { href: "/journal", label: "Study history", shortLabel: "History", icon: CalendarDays },
  { href: "/revisions", label: "Revision queue", shortLabel: "Revise", icon: RotateCcw },
  { href: "/leaderboard", label: "Leaderboard", shortLabel: "Ranks", icon: Trophy },
];

export function AppShell({
  user,
  children,
}: {
  user: ShellUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-border bg-card z-30">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-secondary text-xs font-mono font-semibold tracking-tight text-foreground">
              SC
            </div>
            <div>
              <span className="font-display text-lg font-medium tracking-tight block leading-none">
                StudyCircle
              </span>
              <span className="text-[11px] text-muted-foreground">
                Cohort logbook
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Streak & XP Strip */}
        <div className="px-4 pt-4 pb-2">
          <div className="grid grid-cols-2 divide-x divide-border rounded-md border border-border bg-secondary/35">
            <div className="px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                <Flame className="h-3 w-3 text-amber-500 shrink-0" />
                <span>Streak</span>
              </div>
              <span className="mt-1 block font-mono text-sm font-semibold tabular-nums leading-none">
                {user.currentStreak}d
              </span>
            </div>
            <div className="px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                <Zap className="h-3 w-3 text-primary shrink-0" />
                <span>Total XP</span>
              </div>
              <span className="mt-1 block font-mono text-sm font-semibold tabular-nums leading-none">
                {user.totalXp}
              </span>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 px-3 py-3 overflow-y-auto">
          {STUDENT_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", active && "text-primary")} />
                {item.label}
              </Link>
            );
          })}

          <Link
            href="/profile"
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
              isActive("/profile")
                ? "bg-primary/10 text-primary font-medium"
                : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
            )}
          >
            <User className={cn("h-4 w-4 shrink-0", isActive("/profile") && "text-primary")} />
            Profile &amp; XP
          </Link>

          {user.role === "ADMIN" && (
            <div className="pt-3 mt-3 border-t border-border">
              <div className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Administration
              </div>
              <Link
                href="/admin"
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  isActive("/admin")
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                )}
              >
                <ShieldCheck
                  className={cn("h-4 w-4 shrink-0", isActive("/admin") && "text-primary")}
                />
                Admin console
              </Link>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-border">
          <div className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-secondary/50 transition-colors">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-xs font-mono font-medium text-foreground">
              {getInitials(user.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium leading-tight">{user.name}</p>
              <p className="truncate text-xs font-mono text-muted-foreground">
                @{user.username}
              </p>
            </div>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              title="Sign out"
              className="rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-border bg-card px-4 py-2.5">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded border border-border bg-secondary text-[11px] font-mono font-semibold text-foreground">
            SC
          </div>
          <span className="font-display text-base font-medium tracking-tight">StudyCircle</span>
        </Link>

        <div className="flex items-center gap-1.5">
          <Badge variant="warning" className="text-[11px] px-2 py-0.5 tabular-nums">
            <Flame className="h-3 w-3" />
            {user.currentStreak}d
          </Badge>
          <Badge variant="default" className="text-[11px] px-2 py-0.5 font-mono tabular-nums">
            {user.totalXp} XP
          </Badge>
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-md p-1.5 border border-border text-muted-foreground hover:text-foreground"
            aria-label="Toggle theme"
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>
          {user.role === "ADMIN" && (
            <Link
              href="/admin"
              className={cn(
                "rounded-md p-1.5 border border-border",
                isActive("/admin")
                  ? "bg-primary/10 text-primary border-primary/30"
                  : "text-muted-foreground"
              )}
              title="Admin console"
            >
              <ShieldCheck className="h-4 w-4" />
            </Link>
          )}
          <Link
            href="/profile"
            className={cn(
              "rounded-md p-1.5 border border-border",
              isActive("/profile")
                ? "bg-primary/10 text-primary border-primary/30"
                : "text-muted-foreground"
            )}
            title="Profile"
          >
            <User className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-10">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-16">
          {STUDENT_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                  active ? "text-primary font-semibold" : "text-muted-foreground"
                )}
              >
                <div
                  className={cn(
                    "flex items-center justify-center rounded-md px-3.5 py-1 transition-colors",
                    active && "bg-primary/12"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  switch (status) {
    case "UNDERSTOOD":
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          Understood
        </Badge>
      );
    case "PARTIALLY_UNDERSTOOD":
      return <Badge variant="warning">Partial</Badge>;
    case "DIFFICULT_NEEDS_REVISION":
      return <Badge variant="destructive">Needs revision</Badge>;
    default:
      return <Badge variant="secondary">Studied</Badge>;
  }
}
