import { useCallback, useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import AnswerComposer from "@/components/AnswerComposer";
import { TodayDiscussion, YesterdayDiscussion } from "@/components/DiscussionTeasers";
import EmailSubscribe from "@/components/EmailSubscribe";
import InkPanel, { type SteelmanRequest } from "@/components/InkPanel";
import PageShell from "@/components/PageShell";
import PictureHero from "@/components/PictureHero";
import PostAnswerState from "@/components/PostAnswerState";
import { fetchDailyQuestion, isFallbackQuestion, type DailyQuestion } from "@/lib/questions";
import {
  getTodayEntry,
  RESPONSE_HISTORY_EVENT,
  type LocalResponseEntry,
} from "@/lib/localResponses";
import { statementNumber } from "@/lib/format";
import { formatNoteDate, getTodayDateLabel } from "@/lib/time";
import { questionPicture } from "@/lib/questionPictures";
import { AFTER_HEADING, PAGE_TOP } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { useTodayKey } from "@/hooks/use-today";

const QuestionSkeleton = () => (
  <div aria-hidden>
    <div className="h-4 w-48 bg-paper-3" />
    <div className="mt-12 h-16 w-full bg-paper-2" />
    <div className="mt-4 h-16 w-3/4 bg-paper-2" />
  </div>
);

const Index = () => {
  const queryClient = useQueryClient();
  const [todayEntry, setTodayEntry] = useState<LocalResponseEntry | undefined>();
  const [steelmanRequest, setSteelmanRequest] = useState<SteelmanRequest>();

  const today = useTodayKey();

  const { data, isLoading, refetch, isFetching } = useQuery<DailyQuestion>({
    queryKey: ["daily-question", today],
    queryFn: fetchDailyQuestion,
    staleTime: 1000 * 60 * 5,
    // At midnight keep the current question on screen until the new one
    // arrives, rather than unmounting a half-written answer for a skeleton.
    placeholderData: keepPreviousData,
  });

  // Re-read on a new day too, so yesterday's entry stops counting as today's.
  useEffect(() => {
    const update = () => setTodayEntry(getTodayEntry());
    update();
    window.addEventListener(RESPONSE_HISTORY_EVENT, update);
    return () => window.removeEventListener(RESPONSE_HISTORY_EVENT, update);
  }, [today]);

  const handleSteelman = useCallback((excerpt: string) => {
    setSteelmanRequest({ excerpt, nonce: Date.now() });
  }, []);

  const question = data?.question;
  const isDegraded = data?.source === "stale" || data?.source === "fallback";
  const number = statementNumber(question?.rotation_position);
  const canDiscuss = question && !isFallbackQuestion(question);

  const picture = questionPicture(question?.rotation_position);

  const statement = question && (
    <div className="animate-rise">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="section-title text-rubric">
          {number && <span className="tabular">{number} · </span>}
          {question.category}
        </p>
        <p className="hand" aria-label={getTodayDateLabel()}>
          {formatNoteDate(today)}
        </p>
      </div>

      <h1 className="display mt-4 text-h2 md:text-h1 lg:text-hero">{question.question}</h1>

      {isDegraded && (
        <div className="mt-10 flex flex-wrap items-center gap-4 border-l-2 border-ink pl-4">
          <p className="text-ink-2">
            {data?.source === "stale"
              ? "Showing the last statement saved on this device. We could not reach ThinkPhil just now."
              : "We could not reach today's statement, so here is ThinkPhil's standby question."}
          </p>
          <button
            type="button"
            onClick={() => {
              queryClient.removeQueries({ queryKey: ["daily-question"] });
              void refetch();
            }}
            disabled={isFetching}
            className="btn btn-secondary btn-sm"
          >
            {isFetching ? "Trying…" : "Try again"}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <PageShell before={picture && statement ? <PictureHero src={picture}>{statement}</PictureHero> : undefined}>
      {!picture && (
        <section className={PAGE_TOP}>
          {isLoading && <QuestionSkeleton />}
          {statement && <div className="max-w-[900px]">{statement}</div>}
        </section>
      )}

      {question && (
        <section className={cn("layout", picture ? "mt-8 lg:mt-4" : AFTER_HEADING)}>
          <div className="layout-main">
            {todayEntry ? (
              <PostAnswerState question={question} entry={todayEntry} onSteelman={handleSteelman} />
            ) : (
              <AnswerComposer question={question} onSubmitted={() => setTodayEntry(getTodayEntry())} />
            )}
          </div>

          <div className="layout-aside lg:sticky lg:top-24 lg:self-start">
            {canDiscuss && <TodayDiscussion questionId={question.id} hasAnswered={Boolean(todayEntry)} />}
            <InkPanel
              question={question}
              hasTodayResponse={Boolean(todayEntry)}
              steelmanRequest={steelmanRequest}
            />
          </div>
        </section>
      )}

      <YesterdayDiscussion today={today} />

      {import.meta.env.VITE_EMAIL_SUBSCRIPTIONS_ENABLED === "true" && <EmailSubscribe />}
    </PageShell>
  );
};

export default Index;
