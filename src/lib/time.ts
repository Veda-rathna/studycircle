export const DEFAULT_TIMEZONE = "Asia/Kolkata";

/**
 * Formats a Date into YYYY-MM-DD in the specified IANA timezone (defaults to Asia/Kolkata).
 */
export function getDateKeyInTimezone(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  // en-CA yields YYYY-MM-DD
  return formatter.format(date);
}

/**
 * Returns current hour and minute in the given timezone.
 */
export function getTimePartsInTimezone(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): { hour: number; minute: number; dateKey: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }

  return {
    hour: Number(map.hour ?? 0) % 24,
    minute: Number(map.minute ?? 0),
    dateKey: `${map.year}-${map.month}-${map.day}`,
  };
}

/**
 * Converts a YYYY-MM-DD date key into a UTC midnight Date object for PostgreSQL DATE storage.
 */
export function dateKeyToDbDate(dateKey: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    throw new Error(`Invalid date key format: ${dateKey}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

/**
 * Converts a Date stored as @db.Date back to YYYY-MM-DD.
 */
export function dbDateToDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Shifts a YYYY-MM-DD date key by `deltaDays`.
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const d = dateKeyToDbDate(dateKey);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return dbDateToDateKey(d);
}

/**
 * Returns the difference in whole calendar days between two YYYY-MM-DD keys (b - a).
 */
export function diffDateKeys(aKey: string, bKey: string): number {
  const a = dateKeyToDbDate(aKey).getTime();
  const b = dateKeyToDbDate(bKey).getTime();
  return Math.round((b - a) / 86_400_000);
}

/**
 * Returns the Monday..Sunday week range containing `dateKey`.
 */
export function getWeekBounds(dateKey: string): {
  startKey: string;
  endKey: string;
  weekKey: string;
} {
  const d = dateKeyToDbDate(dateKey);
  const dayOfWeek = d.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const startKey = shiftDateKey(dateKey, offsetToMonday);
  const endKey = shiftDateKey(startKey, 6);

  // ISO-like week identifier using Thursday of the week
  const thursday = dateKeyToDbDate(shiftDateKey(startKey, 3));
  const year = thursday.getUTCFullYear();
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const dayOfYear = Math.floor((thursday.getTime() - jan1.getTime()) / 86_400_000) + 1;
  const weekNum = Math.ceil(dayOfYear / 7);
  const weekKey = `${year}-W${String(weekNum).padStart(2, "0")}`;

  return { startKey, endKey, weekKey };
}

/**
 * Returns the first and last YYYY-MM-DD keys of the month containing `dateKey`.
 */
export function getMonthBounds(dateKey: string): {
  startKey: string;
  endKey: string;
  monthKey: string;
} {
  const [yearStr, monthStr] = dateKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const startKey = `${yearStr}-${monthStr}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const endKey = `${yearStr}-${monthStr}-${String(lastDay).padStart(2, "0")}`;
  return {
    startKey,
    endKey,
    monthKey: `${yearStr}-${monthStr}`,
  };
}

export function formatMinutesToHoursText(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatDateKeyReadable(dateKey: string): string {
  const d = dateKeyToDbDate(dateKey);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}
