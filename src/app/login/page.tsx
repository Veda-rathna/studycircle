"use client";

import React, { Suspense, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, Loader2, Lock, Mail, Moon, Sun, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { useTheme } from "@/components/providers";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
  const { theme, toggleTheme } = useTheme();

  const [mode, setMode] = useState<"login" | "invite">("login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const [inviteCode, setInviteCode] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await signIn("credentials", {
        identifier: identifier.trim(),
        password,
        redirect: false,
        callbackUrl,
      });

      if (res?.error) {
        setError(
          res.error === "CredentialsSignin"
            ? "Invalid credentials or account deactivated."
            : res.error
        );
        setLoading(false);
        return;
      }

      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: inviteCode,
          name,
          username,
          email,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
        setLoading(false);
        return;
      }

      setSuccessMsg("Account created! Signing you in...");
      const signInRes = await signIn("credentials", {
        identifier: username.trim().toLowerCase(),
        password: regPassword,
        redirect: false,
        callbackUrl,
      });

      if (!signInRes?.error) {
        router.push(callbackUrl);
        router.refresh();
      } else {
        setMode("login");
        setIdentifier(username);
        setLoading(false);
      }
    } catch {
      setError("Network error while creating account.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-5 sm:px-8 pt-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded border border-border bg-card text-[11px] font-mono font-semibold text-foreground">
            SC
          </div>
          <span className="font-display text-lg font-medium tracking-tight">StudyCircle</span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-md border border-border bg-card p-2 text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Toggle theme"
        >
          {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-8 py-10 lg:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Asymmetric editorial column */}
          <div className="lg:col-span-7 space-y-6 pt-1">
            <div className="space-y-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                Invite-only cohort logbook
              </p>
              <h1 className="text-3xl sm:text-4xl font-medium leading-[1.12] text-foreground">
                Keep daily study notes, lecture hours, and exam revisions in one quiet ledger.
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground max-w-xl leading-relaxed">
                Built for medical and engineering study cohorts tracking recorded lectures,
                spaced-repetition queues, and daily accountability without distraction.
              </p>
            </div>

            <div className="border-t border-border pt-5 space-y-3.5 max-w-lg">
              <div className="flex items-baseline gap-4">
                <span className="font-mono text-xs text-muted-foreground shrink-0">01</span>
                <p className="text-sm text-foreground/90">
                  Log completed modules, focus minutes, and PDF or image notes in under a minute.
                </p>
              </div>
              <div className="flex items-baseline gap-4">
                <span className="font-mono text-xs text-muted-foreground shrink-0">02</span>
                <p className="text-sm text-foreground/90">
                  Resurface weak topics on a +3d and +7d spaced-repetition cadence before exam dates.
                </p>
              </div>
              <div className="flex items-baseline gap-4">
                <span className="font-mono text-xs text-muted-foreground shrink-0">03</span>
                <p className="text-sm text-foreground/90">
                  Compare weekly consistency across separate cohort groups via WhatsApp or the web table.
                </p>
              </div>
            </div>
          </div>

          {/* Auth card column */}
          <div className="lg:col-span-5 w-full max-w-[440px] lg:max-w-none space-y-4">
            <Card>
              <CardHeader className="pb-4">
                <div className="flex rounded-md bg-secondary p-1 mb-2 border border-border">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setError(null);
                    }}
                    className={`flex-1 rounded py-1.5 text-xs font-medium transition-colors ${
                      mode === "login"
                        ? "bg-card text-foreground border border-border"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("invite");
                      setError(null);
                    }}
                    className={`flex-1 rounded py-1.5 text-xs font-medium transition-colors ${
                      mode === "invite"
                        ? "bg-card text-foreground border border-border"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Use invite code
                  </button>
                </div>
                <CardTitle className="text-lg">
                  {mode === "login" ? "Sign in to your cohort" : "Activate student account"}
                </CardTitle>
                <CardDescription>
                  {mode === "login"
                    ? "Enter your assigned username or email address."
                    : "Registration requires an admin-issued cohort invite code."}
                </CardDescription>
              </CardHeader>

              <CardContent>
                {error && (
                  <div className="mb-4 rounded-md border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
                    {error}
                  </div>
                )}
                {successMsg && (
                  <div className="mb-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
                    {successMsg}
                  </div>
                )}

                {mode === "login" ? (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="identifier">Username or email</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="identifier"
                          placeholder="e.g. aarav or aarav@med.in"
                          className="pl-9"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          required
                          autoComplete="username"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="password">Password</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="password"
                          type="password"
                          placeholder="Enter your password"
                          className="pl-9"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          autoComplete="current-password"
                        />
                      </div>
                    </div>

                    <Button type="submit" className="w-full" size="lg" disabled={loading}>
                      {loading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Signing in...
                        </>
                      ) : (
                        "Sign in"
                      )}
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleRegister} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="invite-code">Invitation code</Label>
                      <div className="relative">
                        <KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="invite-code"
                          placeholder="SC-XXXXXXXX"
                          className="pl-9 font-mono uppercase"
                          value={inviteCode}
                          onChange={(e) => setInviteCode(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-name">Full name</Label>
                      <Input
                        id="reg-name"
                        placeholder="Dr. Aarav Sharma"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-username">Username</Label>
                        <Input
                          id="reg-username"
                          placeholder="aarav"
                          value={username}
                          onChange={(e) => setUsername(e.target.value.toLowerCase())}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-email">Email</Label>
                        <Input
                          id="reg-email"
                          type="email"
                          placeholder="aarav@med.in"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-password">Password (min 8 chars)</Label>
                      <Input
                        id="reg-password"
                        type="password"
                        placeholder="Choose a password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        minLength={8}
                        required
                      />
                    </div>

                    <Button type="submit" className="w-full" size="lg" disabled={loading}>
                      {loading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Activating...
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-4 w-4" />
                          Create account
                        </>
                      )}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>

            <p className="text-xs text-muted-foreground">
              Private cohort access. Ask your coordinator for an invite code or password reset.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground">
          Loading...
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
