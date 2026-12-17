import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchDiscussionIndex, fetchThreadMeta } from "@/lib/discussions";
import { plural, statementNumber } from "@/lib/format";
import { formatDayKey, previousDayKey } from "@/lib/time";
import { SECTION_GAP } from "@/lib/layout";
import { questionPicture } from "@/lib/questionPictures";
import { cn } from "@/lib/utils";

/** Sidebar block on Today: how busy today's thread is, and the way in. */
export function TodayDiscussion({
  questionId,
  hasAnswered,
}: {
  questionId: string;
  hasAnswered: boolean;
}) {
  const { data: meta } = useQuery({
    queryKey: ["thread-meta", questionId],
    queryFn: () => fetchThreadMeta(questionId),
    staleTime: 30_000,
  });

  const comments = meta?.comment_count ?? 0;
  const people = meta?.participant_count ?? 0;

  return (
    <section>
      <div className="section-rule">
        <h2 className="section-title">Today&apos;s discussion</h2>
        {meta && <span className="tabular text-meta text-ink-3">{plural(comments, "comment")}</span>}
      </div>

      {hasAnswered ? (
        <Link to={`/discuss/${questionId}`} className="arrow-link display mt-4 text-h4">
          {comments > 0 ? `Join ${plural(people, "person", "people")} arguing it out` : "Make the first argument"}
          <span className="arrow text-rubric" aria-hidden>
            →
          </span>
        </Link>
      ) : (
        <p className="mt-3 text-ink-2">
          {comments > 0
            ? `${plural(people, "person", "people")} are already arguing about this. `
            : ""}
          The discussion opens once you have written, so your first thoughts stay your own.
        </p>
      )}
    </section>
  );
}

/** Below Today: yesterday's statement and the argument that led it. */
export function YesterdayDiscussion({ today }: { today: string }) {
  const { data } = useQuery({
    queryKey: ["discussions", "recent"],
    queryFn: () => fetchDiscussionIndex(3),
    staleTime: 60_000,
  });

  const yesterdayKey = previousDayKey(today);
  const entry = data?.find((row) => row.asked_on === yesterdayKey);
  if (!entry) return null;

  const number = statementNumber(entry.rotation_position);
  const href = `/discuss/${entry.question_id}`;
  const picture = questionPicture(entry.rotation_position);

  return (
    <section className={SECTION_GAP} aria-labelledby="yesterday-heading">
      <div className="section-rule">
        <h2 id="yesterday-heading" className="section-title">
          Yesterday
        </h2>
        <span className="tabular text-meta text-ink-3">
          {number ? `${number} · ` : ""}
          {formatDayKey(entry.asked_on)}
        </span>
      </div>

      <div className="layout mt-8 gap-y-10">
        <div
          className={cn(
            "layout-main",
            picture && "grid gap-6 sm:grid-cols-[minmax(0,1fr)_200px] sm:items-start"
          )}
        >
          <div>
            <Link
              to={href}
              className="display link text-h3 decoration-transparent hover:decoration-ink"
            >
              {entry.question}
            </Link>
            <p className="tabular mt-4 text-meta text-ink-3">
              {plural(entry.comment_count, "comment")}
              {entry.participant_count > 0 && ` · ${plural(entry.participant_count, "person", "people")}`}
              {entry.delta_count > 0 && (
                <>
                  {" · "}
                  <span className="text-rubric">Δ {entry.delta_count}</span>
                </>
              )}
            </p>
          </div>
          {picture && (
            <img
              src={picture}
              alt=""
              loading="lazy"
              className="aspect-[4/3] w-full object-cover object-right"
            />
          )}
        </div>

        <div className="layout-aside gap-0">
          {entry.top_excerpt ? (
            <figure>
              <figcaption className="text-meta text-ink-3">
                Leading argument
                {entry.top_score !== null ? ` · ${plural(entry.top_score, "point")}` : ""}
              </figcaption>
              <blockquote className="reading mt-2 line-clamp-5">{entry.top_excerpt}</blockquote>
              <p className="mt-2 text-meta text-ink-2">{entry.top_author}</p>
            </figure>
          ) : (
            <p className="text-ink-2">Nobody argued this one. It is still open.</p>
          )}

          <Link to={href} className="arrow-link mt-5 text-ink">
            {entry.comment_count > 0 ? "Read the discussion" : "Start the discussion"}
            <span className="arrow" aria-hidden>
              →
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
