import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchMyActivity } from "@/lib/discussions";
import type { MyProfile } from "@/lib/identity";
import { loadLocalResponseHistory } from "@/lib/localResponses";
import { getDayKey, getTodayDateKey, weekDayKeys } from "@/lib/time";

// Small pieces of state, kept in this browser, that bring people back: what
// they have already seen in the inbox, the title they last held, and where
// they moved after reading a discussion.

const INBOX_SEEN_KEY = "thinkphil-inbox-seen";
const INBOX_SEEN_EVENT = "thinkphil-inbox-seen";
const RANK_KEY = "thinkphil-rank";
const MIND_KEY = "thinkphil-mind-changes";

export const INBOX_QUERY_KEY = ["inbox"] as const;

export function getInboxSeen(): string {
  return window.localStorage.getItem(INBOX_SEEN_KEY) ?? "";
}

export function markInboxSeen(at = new Date().toISOString()) {
  window.localStorage.setItem(INBOX_SEEN_KEY, at);
  window.dispatchEvent(new Event(INBOX_SEEN_EVENT));
}

/** Replies and Δs for the visitor, refreshed every minute, and whether any are new. */
export function useInbox(me: MyProfile | null | undefined) {
  const [seen, setSeen] = useState(getInboxSeen);

  useEffect(() => {
    const update = () => setSeen(getInboxSeen());
    window.addEventListener(INBOX_SEEN_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(INBOX_SEEN_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  const query = useQuery({
    queryKey: INBOX_QUERY_KEY,
    queryFn: () => fetchMyActivity(),
    enabled: Boolean(me),
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: false,
  });

  const unread = (query.data ?? []).filter((item) => item.created_at > seen).length;
  return { ...query, unread, seen };
}

/** The title held last time, to notice a rank-up. */
export function swapStoredRank(title: string): string | null {
  const previous = window.localStorage.getItem(RANK_KEY);
  window.localStorage.setItem(RANK_KEY, title);
  return previous;
}

/** Where the visitor moved to after reading, per statement. */
export function getMindChange(questionId: string): number | undefined {
  try {
    const all = JSON.parse(window.localStorage.getItem(MIND_KEY) ?? "{}") as Record<string, number>;
    return all[questionId];
  } catch {
    return undefined;
  }
}

export function saveMindChange(questionId: string, stance: number) {
  let all: Record<string, number> = {};
  try {
    all = JSON.parse(window.localStorage.getItem(MIND_KEY) ?? "{}");
  } catch {
    all = {};
  }
  all[questionId] = stance;
  window.localStorage.setItem(MIND_KEY, JSON.stringify(all));
}

export interface WeekDay {
  key: string;
  letter: string;
  done: boolean;
  isToday: boolean;
  isFuture: boolean;
}

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/** This week, Monday to Sunday, with the days a reflection was written. */
export function thisWeek(): WeekDay[] {
  const today = getTodayDateKey();
  const written = new Set(loadLocalResponseHistory().map((entry) => getDayKey(new Date(entry.createdAt))));
  return weekDayKeys(today).map((key, index) => ({
    key,
    letter: LETTERS[index],
    done: written.has(key),
    isToday: key === today,
    isFuture: key > today,
  }));
}
