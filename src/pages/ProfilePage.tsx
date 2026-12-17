import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import PageShell from "@/components/PageShell";
import StreakStrip from "@/components/StreakStrip";
import { fetchProfile, fetchProfileComments } from "@/lib/discussions";
import { fetchProfileStreak } from "@/lib/streaks";
import { rankFor } from "@/lib/ranks";
import { formatPoints, plural, statementNumber } from "@/lib/format";
import { formatLongDate, formatRelative } from "@/lib/time";
import { AFTER_HEADING, PAGE_TOP } from "@/lib/layout";
import { cn } from "@/lib/utils";

export default function ProfilePage() {
  const { slug = "" } = useParams();

  const profileQuery = useQuery({
    queryKey: ["profile", slug],
    queryFn: () => fetchProfile(slug),
    enabled: Boolean(slug),
  });
  const commentsQuery = useQuery({
    queryKey: ["profile-comments", slug],
    queryFn: () => fetchProfileComments(slug),
    enabled: Boolean(profileQuery.data),
  });

  const streakQuery = useQuery({
    queryKey: ["profile-streak", slug],
    queryFn: () => fetchProfileStreak(slug),
    enabled: Boolean(profileQuery.data),
  });

  const profile = profileQuery.data;
  const streak = streakQuery.data;

  if (profileQuery.isLoading) {
    return (
      <PageShell>
        <div aria-hidden className={PAGE_TOP}>
          <div className="h-14 w-2/3 bg-paper-2" />
          <div className="mt-6 h-4 w-48 bg-paper-3" />
        </div>
      </PageShell>
    );
  }

  if (!profile) {
    return (
      <PageShell>
        <div className={cn("max-w-[40rem]", PAGE_TOP)}>
          <h1 className="display text-h2 md:text-h1">No one goes by that name</h1>
          <p className="mt-5 text-lead text-ink-2">
            The name may have changed before its owner first posted.
          </p>
          <Link to="/leaderboard" className="arrow-link mt-8">
            See the leaderboard <span className="arrow">→</span>
          </Link>
        </div>
      </PageShell>
    );
  }

  const standing = rankFor(profile.karma);
  const stats = [
    { label: "Points", value: formatPoints(profile.karma) },
    { label: "This week", value: formatPoints(profile.week_karma) },
    { label: "Minds changed", value: formatPoints(profile.delta_count) },
    { label: "Comments", value: formatPoints(profile.comment_count) },
  ];

  return (
    <PageShell>
      <header className={cn("animate-rise", PAGE_TOP)}>
        <p className="eyebrow">
          {standing.current.title} · joined {formatLongDate(profile.joined_at)}
        </p>
        <h1 className="display mt-3 text-h2 md:text-h1">{profile.handle}</h1>
      </header>

      <div className={cn("layout", AFTER_HEADING)}>
        <section className="layout-main" aria-labelledby="comments-heading">
          <div className="section-rule">
            <h2 id="comments-heading" className="section-title">
              Recent comments
            </h2>
            <span className="tabular text-meta text-ink-3">
              across {plural(profile.discussion_count, "discussion")}
            </span>
          </div>

          {commentsQuery.data?.length === 0 && <p className="mt-8 text-ink-2">No comments yet.</p>}

          <ul>
            {commentsQuery.data?.map((comment) => {
              const number = statementNumber(comment.rotation_position);
              return (
                <li key={comment.id} className="border-b border-ink/15 last:border-b-0">
                  <Link
                    to={`/discuss/${comment.question_id}?c=${comment.id}`}
                    className="group block py-6"
                  >
                    <p className="tabular text-meta text-ink-3">
                      {number && <span className="text-ink">{number}</span>}
                      {number && " · "}
                      {comment.is_reply ? "Replied" : "Commented"} {formatRelative(comment.created_at)}
                    </p>
                    <p className="link mt-1 text-ink-2 decoration-transparent group-hover:decoration-ink">
                      {comment.question}
                    </p>
                    <p className="reading mt-3 line-clamp-4 whitespace-pre-line">
                      {comment.body.replace(/^\s*>.*$/gm, "").trim()}
                    </p>
                    <p className="tabular mt-3 text-meta text-ink-3">
                      {plural(comment.score, "point")}
                      {comment.deltas > 0 && (
                        <>
                          {" · "}
                          <span className="text-rubric">Δ {comment.deltas}</span>
                        </>
                      )}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="layout-aside lg:sticky lg:top-24 lg:self-start">
          <section>
            <div className="section-rule">
              <h2 className="section-title">Standing</h2>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-6">
              {stats.map((stat) => (
                <div key={stat.label} className="flex flex-col-reverse justify-end gap-1">
                  <dt className="text-meta text-ink-3">{stat.label}</dt>
                  <dd className="display tabular text-h3">{stat.value}</dd>
                </div>
              ))}
            </dl>

            {standing.next && (
              <div className="mt-6">
                <div className="h-1 bg-paper-3">
                  <div className="h-1 bg-rubric" style={{ width: `${standing.progress * 100}%` }} />
                </div>
                <p className="tabular mt-2 text-meta text-ink-3">
                  {formatPoints(standing.next.min - profile.karma)} points to {standing.next.title}
                </p>
              </div>
            )}
          </section>

          {streak && (
            <section aria-labelledby="streak-heading">
              <div className="section-rule">
                <h2 id="streak-heading" className="section-title">
                  Streak
                </h2>
                <Link to="/leaderboard?board=streaks" className="link ml-auto text-meta text-ink-3">
                  Streak board
                </Link>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-6">
                {[
                  { label: "Days in a row", value: streak.current_streak },
                  { label: "Best run", value: streak.best_streak },
                  { label: "Last 30 days", value: streak.days_30 },
                  { label: "Days answered", value: streak.total_days },
                ].map((stat) => (
                  <div key={stat.label} className="flex flex-col-reverse justify-end gap-1">
                    <dt className="text-meta text-ink-3">{stat.label}</dt>
                    <dd className="display tabular text-h3">{formatPoints(stat.value)}</dd>
                  </div>
                ))}
              </dl>
              <StreakStrip recent={streak.recent} className="mt-6" />
            </section>
          )}

          {profile.is_me && (
            <p className="border-l-2 border-ink pl-4 text-meta text-ink-2">
              This is you. The name lives in this browser only: clearing its data or switching
              device starts a new one, and these points stay with the old name.
            </p>
          )}
        </aside>
      </div>
    </PageShell>
  );
}
