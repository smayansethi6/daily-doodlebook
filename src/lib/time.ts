export const RESET_TIMEZONE = "Asia/Dubai";
export const RESET_LABEL = "00:00 GST (UTC+4)";

const DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: RESET_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const LABEL_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: RESET_TIMEZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Calendar date in Dubai, as YYYY-MM-DD. One shared "today" for every visitor. */
export function getDayKey(date: Date = new Date()): string {
  return DAY_FORMATTER.format(date);
}

export function getTodayDateKey(): string {
  return getDayKey();
}

export function getTodayDateLabel(): string {
  return LABEL_FORMATTER.format(new Date());
}

export function isToday(value: string | Date): boolean {
  const date = typeof value === "string" ? new Date(value) : value;
  return getDayKey(date) === getTodayDateKey();
}

export function msUntilNextReset(from: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: RESET_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(from);

  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const elapsed = (get("hour") % 24) * 3600_000 + get("minute") * 60_000 + get("second") * 1000;
  return 86_400_000 - elapsed;
}

/** "12h 25m": a duration that cannot be mistaken for a time of day. */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${String(minutes).padStart(2, "0")}m` : `${minutes}m`;
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

const LONG_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: RESET_TIMEZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: RESET_TIMEZONE,
  day: "numeric",
  month: "short",
});

/** "16 December 2026" for a YYYY-MM-DD day key, read as a calendar date. */
export function formatDayKey(dayKey: string): string {
  // Noon UTC keeps the calendar date the same in Dubai.
  return LONG_DATE_FORMATTER.format(new Date(`${dayKey}T12:00:00Z`));
}

export function formatLongDate(value: string | Date): string {
  return LONG_DATE_FORMATTER.format(typeof value === "string" ? new Date(value) : value);
}

const NOTE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** "Wed, 16 Dec" for a YYYY-MM-DD day key: the date as jotted in the margin. */
export function formatNoteDate(dayKey: string): string {
  const parts = NOTE_FORMATTER.formatToParts(new Date(`${dayKey}T12:00:00Z`));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("weekday")}, ${part("day")} ${part("month")}`;
}

/** The Dubai day before `dayKey`, as YYYY-MM-DD. */
export function previousDayKey(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** The Dubai day after `dayKey`, as YYYY-MM-DD. */
export function nextDayKey(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** Monday to Sunday of the week that holds `dayKey`, as YYYY-MM-DD keys. */
export function weekDayKeys(dayKey: string): string[] {
  const date = new Date(`${dayKey}T12:00:00Z`);
  const fromMonday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - fromMonday);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(date);
    day.setUTCDate(date.getUTCDate() + index);
    return day.toISOString().slice(0, 10);
  });
}

/** "just now", "12m", "5h", "3d", then "16 Dec". */
export function formatRelative(value: string, now: Date = new Date()): string {
  const seconds = Math.max(0, (now.getTime() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 7 * 86_400) return `${Math.floor(seconds / 86_400)}d`;
  return SHORT_DATE_FORMATTER.format(new Date(value));
}
