import { supabase } from "@/lib/supabase";
import { getTodayDateKey, previousDayKey } from "@/lib/time";

/**
 * Streaks count the days someone answers, in ThinkPhil's day (00:00 GST). The
 * database records a day when an answer arrives from a browser that has a
 * disguised name (see 20261217_answer_streaks.sql); the words are never tied
 * to the name.
 */
export interface StreakStats {
  /** Consecutive days ending today, or yesterday while today is still open. */
  current_streak: number;
  best_streak: number;
  /** Days answered in the last 30, today included. */
  days_30: number;
  total_days: number;
  /** The last 14 days as bits: bit 0 is today, bit 13 is 13 days ago. */
  recent: number;
}

export interface StreakRow extends StreakStats {
  rank: number;
  handle: string;
  slug: string;
  is_me: boolean;
}

export const STREAK_WINDOW = 14;

export interface StreakDay {
  key: string;
  answered: boolean;
  isToday: boolean;
}

/** The last `count` days, oldest first, read from the `recent` bits. */
export function streakDays(recent: number, today = getTodayDateKey(), count = STREAK_WINDOW): StreakDay[] {
  const days: StreakDay[] = [];
  let key = today;
  for (let back = 0; back < count; back += 1) {
    days.unshift({ key, answered: ((recent >> back) & 1) === 1, isToday: back === 0 });
    key = previousDayKey(key);
  }
  return days;
}

/** True when the streak is alive but today has not been answered yet. */
export function streakAtRisk(stats: Pick<StreakStats, "current_streak" | "recent">): boolean {
  return stats.current_streak > 0 && (stats.recent & 1) === 0;
}

const num = (value: unknown) => Number(value ?? 0);

function toStats<T extends StreakStats>(row: T): T {
  return {
    ...row,
    current_streak: num(row.current_streak),
    best_streak: num(row.best_streak),
    days_30: num(row.days_30),
    total_days: num(row.total_days),
    recent: num(row.recent),
  };
}

export async function fetchStreakLeaderboard(): Promise<StreakRow[]> {
  const { data, error } = await supabase.rpc("streak_leaderboard", { p_limit: 50 });
  if (error) throw error;
  return ((data as StreakRow[] | null) ?? []).map((row) => ({ ...toStats(row), rank: num(row.rank) }));
}

export async function fetchProfileStreak(slug: string): Promise<StreakStats | null> {
  const { data, error } = await supabase.rpc("profile_streak", { p_slug: slug });
  if (error) throw error;
  const row = (data as StreakStats[] | null)?.[0];
  return row ? toStats(row) : null;
}
