export interface PendingStudentInfo {
  name: string;
  username: string;
  currentStreak: number;
}

export interface DailyStatsSummary {
  totalActiveStudents: number;
  submittedCount: number;
  pendingCount: number;
  totalLessonsLoggedToday: number;
  totalMinutesToday: number;
  pendingStudents: PendingStudentInfo[];
  submittedStudents: PendingStudentInfo[];
}

export function buildDailyReminderMessage(appBaseUrl: string): string {
  const cleanBase = appBaseUrl.replace(/\/+$/, "");
  return `📚 STUDYCIRCLE – DAILY CHECK-IN

Good evening, everyone!

Time to record today's study progress.

Please log:
✓ Lessons studied
✓ What you understood
✓ What you found difficult
✓ Topics to revise

Don't forget your daily streak!

🔗 Submit your journal:
${cleanBase}/daily-log

Study consistently. Every lesson counts!`;
}

export function buildFollowupReminderMessage(
  appBaseUrl: string,
  pendingStudents: PendingStudentInfo[]
): string | null {
  if (pendingStudents.length === 0) {
    return null;
  }

  const cleanBase = appBaseUrl.replace(/\/+$/, "");
  const namesList = pendingStudents
    .map(
      (s) =>
        `• ${s.name}${s.currentStreak > 0 ? ` (${s.currentStreak}d streak at risk!)` : ""}`
    )
    .join("\n");

  return `⏰ STUDYCIRCLE – 9:00 PM FOLLOW-UP

Reminder for those who haven't submitted today's study journal yet:

${namesList}

Log before midnight IST to protect your streak:
🔗 ${cleanBase}/daily-log`;
}

export function buildDailySummaryMessage(
  todayKey: string,
  stats: DailyStatsSummary
): string {
  const hours = (stats.totalMinutesToday / 60).toFixed(1);
  return `📊 STUDYCIRCLE – NIGHTLY SUMMARY (${todayKey})

✅ Checked in today: ${stats.submittedCount} / ${stats.totalActiveStudents} students
📖 Lessons logged: ${stats.totalLessonsLoggedToday}
⏱️ Combined study time: ${hours} hours

Great work staying accountable today. Rest well and keep the momentum going tomorrow!`;
}
