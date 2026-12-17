/**
 * Titles earned from all-time karma. Shown beside a name in threads and on the
 * leaderboard; they mean nothing more than the points behind them.
 */
export const RANKS = [
  { title: "Novice", min: 0 },
  { title: "Questioner", min: 10 },
  { title: "Interlocutor", min: 40 },
  { title: "Dialectician", min: 120 },
  { title: "Philosopher", min: 300 },
  { title: "Sage", min: 750 },
] as const;

export type Rank = (typeof RANKS)[number];

export interface RankStanding {
  current: Rank;
  next?: Rank;
  /** 0..1 progress from the current title to the next. 1 at the top. */
  progress: number;
}

export function rankFor(karma: number): RankStanding {
  let index = 0;
  RANKS.forEach((rank, position) => {
    if (karma >= rank.min) index = position;
  });

  const current = RANKS[index];
  const next = RANKS[index + 1];
  const progress = next
    ? Math.min(1, Math.max(0, (karma - current.min) / (next.min - current.min)))
    : 1;
  return { current, next, progress };
}

export const POINT_RULES = [
  { points: "+1", label: "each upvote from someone else" },
  { points: "−1", label: "each downvote" },
  { points: "+2", label: "the first time you join a discussion" },
  { points: "+10", label: "each Δ: someone says you changed their mind" },
] as const;
