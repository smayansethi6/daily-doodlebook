import { useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import PageShell, { PageHeading } from "@/components/PageShell";
import StreakStrip from "@/components/StreakStrip";
import { fetchLeaderboard, type LeaderboardPeriod, type LeaderboardRow } from "@/lib/discussions";
import { useMe, type MyProfile } from "@/lib/identity";
import { POINT_RULES, RANKS, rankFor } from "@/lib/ranks";
import { fetchStreakLeaderboard, streakAtRisk, type StreakRow } from "@/lib/streaks";
import { formatPoints, plural } from "@/lib/format";
import { AFTER_HEADING } from "@/lib/layout";
import { cn } from "@/lib/utils";

type Board = "points" | "streaks";

const BOARDS: { value: Board; label: string; lead: string }[] = [
  {
    value: "points",
    label: "Points",
    lead: "Points come from the people you argue with, not from how much you post. The surest way up is to change someone's mind.",
  },
  {
    value: "streaks",
    label: "Streaks",
    lead: "Who keeps coming back. A day counts when you answer that day's statement, and a missed day starts the streak again.",
  },
];

const PERIODS: { value: LeaderboardPeriod; label: string; note: string }[] = [
  { value: "week", label: "This week", note: "Starts again every Monday, 00:00 GST" },
  { value: "month", label: "This month", note: "Starts again on the first of the month" },
  { value: "all", label: "All time", note: "Every point since discussions began" },
];

const STREAK_NOTE = "Longest streak first. Ties go to whoever answered more of the last 30 days.";

function LoadingRows() {
  return (
    <div aria-hidden>
      {[0, 1, 2].map((key) => (
        <div key={key} className="border-b border-ink/15 py-8">
          <div className="h-10 w-2/3 bg-paper-2" />
        </div>
      ))}
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <p className="mt-10 text-ink-2">
      The leaderboard could not be loaded.{" "}
      <button type="button" className="link" onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}

/** One of the first three: the name set large, the figure on the right. */
function LeaderRow({
  slug,
  rank,
  handle,
  lead,
  meta,
  extra,
  figure,
  unit,
}: {
  slug: string;
  rank: number;
  handle: string;
  lead: boolean;
  meta: ReactNode;
  extra?: ReactNode;
  figure: string;
  unit: string;
}) {
  return (
    <Link
      to={`/u/${slug}`}
      className={cn(
        "group grid grid-cols-[3.5rem_1fr_auto] items-baseline gap-4 border-b border-ink/15",
        lead ? "py-6" : "py-4"
      )}
    >
      <span className={cn("display tabular", lead ? "text-h2" : "text-h3 text-ink-2")}>{rank}</span>
      <span className="min-w-0">
        <span
          className={cn(
            "display link block truncate decoration-transparent group-hover:decoration-ink",
            lead ? "text-h3 md:text-h2" : "text-h3"
          )}
        >
          {handle}
        </span>
        <span className="mt-1 block text-meta text-ink-3">{meta}</span>
        {extra}
      </span>
      <span className="text-right">
        <span className={cn("tabular block text-ink", lead ? "text-h4" : "text-lead")}>{figure}</span>
        <span className="text-meta text-ink-3">{unit}</span>
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Points
// ---------------------------------------------------------------------------

function PointsBoard({ period, me }: { period: LeaderboardPeriod; me: MyProfile | null | undefined }) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["leaderboard", period],
    queryFn: () => fetchLeaderboard(period),
    staleTime: 30_000,
  });

  const rows = data ?? [];
  const leaders = rows.filter((row) => row.rank <= 3);
  const rest = rows.filter((row) => row.rank > 3);
  const meRow = rows.find((row) => row.is_me);

  return (
    <>
      {isLoading && <LoadingRows />}
      {isError && <LoadError onRetry={() => void refetch()} />}

      {data && rows.length === 0 && (
        <div className="py-16">
          <p className="display text-h3">
            {period === "all" ? "Nobody has scored yet" : `Nobody has scored this ${period} yet`}
          </p>
          <p className="mt-3 max-w-[32rem] text-ink-2">
            One thoughtful comment that someone upvotes puts you on the board.
          </p>
          <Link to="/discuss" className="arrow-link mt-6">
            Find a discussion <span className="arrow">→</span>
          </Link>
        </div>
      )}

      {leaders.map((row: LeaderboardRow, index) => (
        <LeaderRow
          key={row.slug}
          slug={row.slug}
          rank={row.rank}
          handle={row.handle}
          lead={index === 0}
          meta={
            <>
              {rankFor(row.total_karma).current.title}
              {row.delta_count > 0 && <span className="text-rubric"> · Δ {row.delta_count}</span>}
              {row.is_me && <span className="text-ink"> · you</span>}
            </>
          }
          figure={formatPoints(row.karma)}
          unit="points"
        />
      ))}

      {rest.length > 0 && (
        <table className="mt-10 w-full">
          <thead>
            <tr className="border-b border-ink/15 text-left text-meta text-ink-3">
              <th scope="col" className="w-12 pb-3 font-normal">
                #
              </th>
              <th scope="col" className="pb-3 font-normal">
                Name
              </th>
              <th scope="col" className="hidden pb-3 text-right font-normal sm:table-cell">
                Comments
              </th>
              <th scope="col" className="hidden pb-3 text-right font-normal sm:table-cell">
                Δ
              </th>
              <th scope="col" className="pb-3 text-right font-normal">
                Points
              </th>
            </tr>
          </thead>
          <tbody>
            {rest.map((row) => (
              <tr key={row.slug} className={cn("border-b border-ink/15", row.is_me && "bg-paper-2")}>
                <td className="tabular py-3 text-ink-3">{row.rank}</td>
                <td className="py-3">
                  <Link to={`/u/${row.slug}`} className="text-ink hover:underline">
                    {row.handle}
                  </Link>
                  <span className="ml-2 text-meta text-ink-3">
                    {rankFor(row.total_karma).current.title}
                    {row.is_me ? " · you" : ""}
                  </span>
                </td>
                <td className="tabular hidden py-3 text-right text-ink-2 sm:table-cell">{row.comment_count}</td>
                <td className="tabular hidden py-3 text-right text-ink-2 sm:table-cell">{row.delta_count}</td>
                <td className="tabular py-3 text-right text-ink">{formatPoints(row.karma)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {data && me && !meRow && rows.length > 0 && (
        <p className="mt-8 text-ink-2">
          {me.handle}, you have no points {period === "all" ? "yet" : `this ${period}`}. An upvote or a
          Δ on one of your comments will put you here.
        </p>
      )}
    </>
  );
}

function PointsAside({ me }: { me: MyProfile | null | undefined }) {
  const standing = me ? rankFor(me.karma) : null;
  return (
    <>
      {me && standing && (
        <section>
          <div className="section-rule">
            <h2 className="section-title">Your standing</h2>
          </div>
          <p className="display mt-4 text-h4">{me.handle}</p>
          <p className="mt-1 text-ink-2">
            {standing.current.title} · <span className="tabular">{formatPoints(me.karma)}</span> points
          </p>
          {standing.next && (
            <div className="mt-4">
              <div className="h-1 bg-paper-3">
                <div className="h-1 bg-rubric" style={{ width: `${standing.progress * 100}%` }} />
              </div>
              <p className="tabular mt-2 text-meta text-ink-3">
                {formatPoints(standing.next.min - me.karma)} to {standing.next.title}
              </p>
            </div>
          )}
        </section>
      )}

      <section>
        <div className="section-rule">
          <h2 className="section-title">Titles</h2>
        </div>
        <ul className="mt-4 flex flex-col">
          {RANKS.map((rank) => {
            const current = standing?.current.title === rank.title;
            return (
              <li
                key={rank.title}
                className={cn(
                  "flex items-baseline justify-between border-b border-ink/15 py-2",
                  current ? "text-ink" : "text-ink-2"
                )}
              >
                <span>
                  {rank.title}
                  {current && <span className="text-rubric"> · you</span>}
                </span>
                <span className="tabular text-meta text-ink-3">{formatPoints(rank.min)}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <div className="section-rule">
          <h2 className="section-title">How points work</h2>
        </div>
        <ul className="mt-4 flex flex-col gap-2">
          {POINT_RULES.map((rule) => (
            <li key={rule.label} className="grid grid-cols-[3rem_1fr]">
              <span className="tabular text-ink">{rule.points}</span>
              <span className="text-ink-2">{rule.label}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-meta text-ink-3">
          Comments removed by the team, or hidden by reports, earn nothing.
        </p>
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Streaks
// ---------------------------------------------------------------------------

const inARow = (days: number) => `${days === 1 ? "day" : "days"} in a row`;

function StreakBoard({ me }: { me: MyProfile | null | undefined }) {
  const { data, isLoading, isError, refetch } = useStreakBoard();

  const rows = data ?? [];
  // Early on many people share a rank, so the large rows are simply the first three.
  const leaders = rows.slice(0, 3);
  const rest = rows.slice(3);
  const meRow = rows.find((row) => row.is_me);

  return (
    <>
      {isLoading && <LoadingRows />}
      {isError && <LoadError onRetry={() => void refetch()} />}

      {data && rows.length === 0 && (
        <div className="py-16">
          <p className="display text-h3">Nobody is on a streak yet</p>
          <p className="mt-3 max-w-[32rem] text-ink-2">
            Answer today&apos;s statement and you are on the board straight away.
          </p>
          <Link to="/" className="arrow-link mt-6">
            Today&apos;s statement <span className="arrow">→</span>
          </Link>
        </div>
      )}

      {leaders.map((row: StreakRow, index) => (
        <LeaderRow
          key={row.slug}
          slug={row.slug}
          rank={row.rank}
          handle={row.handle}
          lead={index === 0}
          meta={
            // Two lines on a phone, one line with a dot from sm up.
            <>
              <span className="block sm:inline">
                Best {plural(row.best_streak, "day")}
                {row.is_me && <span className="text-ink"> · you</span>}
              </span>
              <span className="hidden sm:inline"> · </span>
              <span className="block sm:inline">{row.days_30} of the last 30 days</span>
            </>
          }
          extra={<StreakStrip recent={row.recent} className="mt-3" />}
          figure={String(row.current_streak)}
          unit={inARow(row.current_streak)}
        />
      ))}

      {rest.length > 0 && (
        <table className="mt-10 w-full">
          <thead>
            <tr className="border-b border-ink/15 text-left text-meta text-ink-3">
              <th scope="col" className="w-12 pb-3 font-normal">
                #
              </th>
              <th scope="col" className="pb-3 font-normal">
                Name
              </th>
              <th scope="col" className="hidden pb-3 font-normal md:table-cell">
                Last two weeks
              </th>
              <th scope="col" className="hidden pb-3 text-right font-normal sm:table-cell">
                Last 30 days
              </th>
              <th scope="col" className="hidden pb-3 text-right font-normal sm:table-cell">
                Best
              </th>
              <th scope="col" className="pb-3 text-right font-normal">
                Streak
              </th>
            </tr>
          </thead>
          <tbody>
            {rest.map((row) => (
              <tr key={row.slug} className={cn("border-b border-ink/15", row.is_me && "bg-paper-2")}>
                <td className="tabular py-3 text-ink-3">{row.rank}</td>
                <td className="py-3">
                  <Link to={`/u/${row.slug}`} className="text-ink hover:underline">
                    {row.handle}
                  </Link>
                  {row.is_me && <span className="ml-2 text-meta text-ink-3">you</span>}
                </td>
                <td className="hidden py-3 md:table-cell">
                  <StreakStrip recent={row.recent} />
                </td>
                <td className="tabular hidden py-3 text-right text-ink-2 sm:table-cell">{row.days_30}</td>
                <td className="tabular hidden py-3 text-right text-ink-2 sm:table-cell">{row.best_streak}</td>
                <td className="tabular py-3 text-right text-ink">{row.current_streak}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {data && me && !meRow && rows.length > 0 && (
        <p className="mt-8 text-ink-2">
          {me.handle}, you have not answered in the last 30 days.{" "}
          <Link to="/" className="link">
            Answer today&apos;s statement
          </Link>{" "}
          to start a streak.
        </p>
      )}
    </>
  );
}

function useStreakBoard() {
  return useQuery({
    queryKey: ["streak-leaderboard"],
    queryFn: fetchStreakLeaderboard,
    staleTime: 30_000,
  });
}

function StreakAside() {
  const { data } = useStreakBoard();
  const meRow = data?.find((row) => row.is_me);

  return (
    <>
      {meRow && (
        <section>
          <div className="section-rule">
            <h2 className="section-title">Your streak</h2>
          </div>
          <p className="display mt-4 text-h4">{meRow.handle}</p>
          <p className="mt-1 text-ink-2">
            <span className="tabular">{meRow.current_streak}</span> {inARow(meRow.current_streak)} · best{" "}
            <span className="tabular">{meRow.best_streak}</span>
          </p>
          <StreakStrip recent={meRow.recent} className="mt-4" />
          <p className="tabular mt-2 text-meta text-ink-3">{meRow.days_30} of the last 30 days</p>
          {streakAtRisk(meRow) && (
            <p className="mt-4 text-ink-2">
              Today is still open.{" "}
              <Link to="/" className="link text-ink">
                Answer it
              </Link>{" "}
              to make it {meRow.current_streak + 1}.
            </p>
          )}
        </section>
      )}

      <section>
        <div className="section-rule">
          <h2 className="section-title">How streaks work</h2>
        </div>
        <ul className="mt-4 flex flex-col gap-3 text-ink-2">
          <li>A day counts once you answer that day&apos;s statement, before 00:00 GST.</li>
          <li>Miss a day and your streak starts again. Your best run stays with your name.</li>
          <li>Only the days are counted under your disguised name. What you wrote is never attached to it.</li>
        </ul>
        <p className="mt-4 text-meta text-ink-3">
          The board counts from the day streaks began, so it can trail the streak kept on your device.
        </p>
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------

export default function LeaderboardPage() {
  const [params, setParams] = useSearchParams();
  const board: Board = params.get("board") === "streaks" ? "streaks" : "points";
  const [period, setPeriod] = useState<LeaderboardPeriod>("week");
  const { data: me } = useMe();

  const activeBoard = BOARDS.find((option) => option.value === board)!;
  const activePeriod = PERIODS.find((option) => option.value === period)!;

  const chooseBoard = (next: Board) =>
    setParams(next === "points" ? {} : { board: next }, { replace: true });

  return (
    <PageShell>
      <PageHeading title="Leaderboard" lead={activeBoard.lead} />

      <div className={cn("layout", AFTER_HEADING)}>
        <div className="layout-main">
          <div className="tab-row">
            <div role="tablist" aria-label="Board" className="tabs">
              {BOARDS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={board === option.value}
                  onClick={() => chooseBoard(option.value)}
                  className="tab"
                >
                  {option.label}
                </button>
              ))}
            </div>

            {board === "points" ? (
              <div role="group" aria-label="Period" className="flex gap-4 pb-3">
                {PERIODS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={period === option.value}
                    onClick={() => setPeriod(option.value)}
                    className={cn(
                      "text-meta transition-colors",
                      period === option.value
                        ? "text-ink underline underline-offset-4"
                        : "text-ink-3 hover:text-ink"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="pb-3 text-meta text-ink-3">Counted in GST days</p>
            )}
          </div>

          <p className="mt-4 text-meta text-ink-3">
            {board === "points" ? activePeriod.note : STREAK_NOTE}
          </p>

          {board === "points" ? <PointsBoard period={period} me={me} /> : <StreakBoard me={me} />}
        </div>

        <aside className="layout-aside">
          {board === "points" ? <PointsAside me={me} /> : <StreakAside />}
        </aside>
      </div>
    </PageShell>
  );
}
