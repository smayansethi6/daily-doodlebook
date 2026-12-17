import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import AnswerTheOtherSide from "@/components/AnswerTheOtherSide";
import OtherSide from "@/components/OtherSide";
import StanceDistribution from "@/components/StanceDistribution";
import { PenCircle } from "@/components/StanceScale";
import { fetchStanceCounts, fetchTomorrowCategory, isFallbackQuestion, type Question } from "@/lib/questions";
import { thisWeek } from "@/lib/engagement";
import { useMe } from "@/lib/identity";
import { cn } from "@/lib/utils";
import type { LocalResponseEntry } from "@/lib/localResponses";
import { getStreak } from "@/lib/localResponses";
import { stanceEnabled, stanceLabel, type StanceValue } from "@/lib/stance";
import { formatDuration, getTodayDateKey, msUntilNextReset, nextDayKey } from "@/lib/time";
import { plural } from "@/lib/format";

interface PostAnswerStateProps {
  question: Question;
  entry: LocalResponseEntry;
  onSteelman: (excerpt: string) => void;
}

/** A quick pen tick for a day you wrote. */
function PenTick() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="absolute -left-0.5 -top-1.5 h-6 w-6 overflow-visible text-rubric">
      <path
        d="M3.5 10.5 C5 12 6.5 13.6 7.6 15.4 C9.8 10.6 12.6 6.8 17 3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function PostAnswerState({
  question,
  entry,
  onSteelman,
}: PostAnswerStateProps) {
  const [remaining, setRemaining] = useState(() => msUntilNextReset());
  const streak = getStreak();
  const offline = isFallbackQuestion(question);
  const { data: me } = useMe();

  useEffect(() => {
    const timer = setInterval(() => setRemaining(msUntilNextReset()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const countsQuery = useQuery({
    queryKey: ["stance-counts", question.id],
    queryFn: () => fetchStanceCounts(question.id),
    enabled: !offline,
  });

  const week = thisWeek();
  const tomorrowQuery = useQuery({
    queryKey: ["tomorrow-category", getTodayDateKey()],
    queryFn: () => fetchTomorrowCategory(nextDayKey(getTodayDateKey())),
    enabled: !offline,
    staleTime: 60 * 60_000,
  });
  const tomorrowCategory = tomorrowQuery.data;

  const yourStance = (entry.stance ?? null) as StanceValue | null;
  const showMap = stanceEnabled(question) && !offline;

  return (
    <div className="stack">
      <section aria-labelledby="wrote-heading">
        <div className="section-rule">
          <h2 id="wrote-heading" className="section-title">
            What you wrote today
          </h2>
          {yourStance !== null && (
            <span className="relative ml-auto mr-2.5 px-1 font-serif text-ui text-ink">
              {stanceLabel(question, yourStance)}
              <PenCircle className="-left-2.5 -top-1.5 h-[calc(100%+12px)] w-[calc(100%+20px)]" />
            </span>
          )}
        </div>

        <p className="lined mt-6 whitespace-pre-wrap">{entry.response}</p>
        <p className="mt-4 text-meta text-ink-3">
          {entry.shareConsent
            ? "You chose to let others read this. It joins the pool once a person has reviewed it."
            : "This stays private to you. Only your stance counted towards the map below."}
        </p>

        <dl className="mt-8 grid grid-cols-1 gap-6 border-t border-ink/15 pt-4 sm:grid-cols-3">
          <div>
            <dt className="text-meta text-ink-3">Next statement in</dt>
            <dd className="tabular mt-1 text-ink">{formatDuration(remaining)}</dd>
            {tomorrowCategory && (
              <dd className="mt-1 text-meta text-ink-2">Tomorrow: {tomorrowCategory}</dd>
            )}
          </div>
          <div>
            <dt className="text-meta text-ink-3">Your streak · {plural(streak, "day")}</dt>
            <dd className="mt-2 flex gap-1" aria-label={`This week: ${week.filter((day) => day.done).length} of 7 days`}>
              {week.map((day) => (
                <span key={day.key} className="flex flex-col items-center gap-1">
                  <span
                    aria-hidden
                    className={cn(
                      "relative block h-5 w-5 border",
                      day.done || day.isToday
                        ? "border-ink/40"
                        : day.isFuture
                          ? "border-dashed border-ink/20"
                          : "border-ink/20"
                    )}
                  >
                    {day.done && <PenTick />}
                  </span>
                  <span aria-hidden className={cn("text-meta leading-none", day.isToday ? "text-ink" : "text-ink-3")}>
                    {day.letter}
                  </span>
                </span>
              ))}
            </dd>
            {me && (
              <dd className="mt-2 text-meta text-ink-3">
                Counted as {me.handle} on the{" "}
                <Link to="/leaderboard?board=streaks" className="link text-ink-2">
                  streak board
                </Link>
              </dd>
            )}
          </div>
          <div>
            <dt className="text-meta text-ink-3">Kept on this device</dt>
            <dd className="mt-1">
              <Link to="/responses" className="link text-ink">
                My reflections
              </Link>
            </dd>
          </div>
        </dl>
      </section>

      {showMap && countsQuery.data && (
        <StanceDistribution question={question} counts={countsQuery.data} yourStance={yourStance} />
      )}

      {!offline && <AnswerTheOtherSide question={question} yourStance={yourStance} />}

      {!offline && (
        <OtherSide
          question={question}
          yourStance={yourStance}
          ownResponseId={entry.id}
          onSteelman={onSteelman}
        />
      )}

      {!offline && (
        <Link
          to={`/discuss/${question.id}`}
          className="arrow-link display flex justify-between border-y border-ink/15 py-6 text-h3 transition-colors duration-150 hover:border-ink"
        >
          Argue it out in today&apos;s discussion
          <span className="arrow text-rubric" aria-hidden>
            →
          </span>
        </Link>
      )}
    </div>
  );
}
