"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  BookOpen,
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
  { href: "/daily-log", label: "Daily Journal", shortLabel: "Log", icon: PenSquare },
  { href: "/journal", label: "Study History", shortLabel: "History", icon: CalendarDays },
  { href: "/revisions", label: "Revision Queue", shortLabel: "Revise", icon: RotateCcw },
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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <span className="text-[15px] font-semibold tracking-tight block leading-tight">
                StudyCircle
              </span>
              <span className="text-[11px] text-muted-foreground">
                Arise Tracker
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Streak & XP Pill */}
        <div className="px-4 pt-4 pb-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 dark:border-amber-500/25 dark:bg-amber-500/10">
              <Flame className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <div>
                <span className="text-xs font-semibold tabular-nums block leading-none text-amber-900 dark:text-amber-200">
                  {user.currentStreak}d
                </span>
                <span className="text-[10px] text-amber-700/80 dark:text-amber-300/70">
                  Streak
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 dark:border-blue-500/25 dark:bg-blue-500/10">
              <Zap className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <div>
                <span className="text-xs font-semibold font-mono tabular-nums block leading-none text-blue-900 dark:text-blue-200">
                  {user.totalXp}
                </span>
                <span className="text-[10px] text-blue-700/80 dark:text-blue-300/70">
                  Total XP
                </span>
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-3 overflow-y-auto">
          {STUDENT_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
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
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              isActive("/profile")
                ? "bg-primary/10 text-primary font-semibold"
                : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
            )}
          >
            <User className={cn("h-4 w-4 shrink-0", isActive("/profile") && "text-primary")} />
            Profile &amp; XP
          </Link>

          {user.role === "ADMIN" && (
            <div className="pt-3 mt-3 border-t border-border">
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Administration
              </div>
              <Link
                href="/admin"
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive("/admin")
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
                )}
              >
                <ShieldCheck
                  className={cn("h-4 w-4 shrink-0", isActive("/admin") && "text-primary")}
                />
                Admin Console
              </Link>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-border">
          <div className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-secondary/50 transition-colors">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-200">
              {getInitials(user.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium leading-tight">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                @{user.username}
              </p>
            </div>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              title="Sign out"
              className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-border bg-card/95 backdrop-blur-md px-4 py-2.5">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <BookOpen className="h-4 w-4" />
          </div>
          <span className="font-semibold text-sm tracking-tight">StudyCircle</span>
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
            className="rounded-lg p-1.5 border border-border text-muted-foreground hover:text-foreground"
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
                "rounded-lg p-1.5 border border-border",
                isActive("/admin")
                  ? "bg-primary/10 text-primary border-primary/30"
                  : "text-muted-foreground"
              )}
              title="Admin Console"
            >
              <ShieldCheck className="h-4 w-4" />
            </Link>
          )}
          <Link
            href="/profile"
            className={cn(
              "rounded-lg p-1.5 border border-border",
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
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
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
                    "flex items-center justify-center rounded-full px-3.5 py-1 transition-colors",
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
      return <Badge variant="destructive">Needs Revision</Badge>;
    default:
      return <Badge variant="secondary">Studied</Badge>;
  }
}
