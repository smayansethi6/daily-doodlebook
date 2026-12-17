import { describe, expect, it } from "vitest";
import { streakAtRisk, streakDays } from "@/lib/streaks";

describe("streakDays", () => {
  // The same mask the database test produced: today, the five days before it,
  // and the day 13 days ago (bits 0–5 and 13).
  const recent = 0b10000000111111;

  it("reads the last 14 days oldest first, ending today", () => {
    const days = streakDays(recent, "2026-12-17");
    expect(days).toHaveLength(14);
    expect(days[0].key).toBe("2026-12-04");
    expect(days[13]).toEqual({ key: "2026-12-17", answered: true, isToday: true });
  });

  it("marks exactly the answered days", () => {
    const answered = streakDays(recent, "2026-12-17")
      .filter((day) => day.answered)
      .map((day) => day.key);
    expect(answered).toEqual([
      "2026-12-04",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
    ]);
  });

  it("crosses month ends by calendar date", () => {
    const days = streakDays(0b11, "2027-03-01");
    expect(days.slice(-2).map((day) => day.key)).toEqual(["2027-02-28", "2027-03-01"]);
    expect(days.slice(-2).every((day) => day.answered)).toBe(true);
  });
});

describe("streakAtRisk", () => {
  it("is true only while a live streak waits for today's answer", () => {
    expect(streakAtRisk({ current_streak: 4, recent: 0b11110 })).toBe(true);
    expect(streakAtRisk({ current_streak: 5, recent: 0b11111 })).toBe(false);
    expect(streakAtRisk({ current_streak: 0, recent: 0b100 })).toBe(false);
  });
});
