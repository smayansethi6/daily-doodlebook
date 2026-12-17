import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CommentBody,
  CommentComposer,
  ComposerError,
  StanceMark,
} from "@/components/discussion/CommentParts";
import { fetchThread, postComment, wilsonScore, type ThreadComment } from "@/lib/discussions";
import { describeError, ME_QUERY_KEY, useEnsureIdentity } from "@/lib/identity";
import { screenReflection } from "@/lib/moderation";
import type { Question } from "@/lib/questions";
import type { StanceValue } from "@/lib/stance";

/** The best-received comment from the other side of the scale. */
function pickOpponent(rows: ThreadComment[], yourStance: StanceValue | null) {
  const opposed = (stance: number) => {
    if (stance === 0) return false;
    if (yourStance === null || yourStance === 0) return true;
    return Math.sign(stance) !== Math.sign(yourStance);
  };
  return rows
    .filter(
      (row) =>
        row.status === "visible" && row.body && !row.is_mine && row.stance !== null && opposed(row.stance)
    )
    .sort((a, b) => wilsonScore(b.ups, b.downs) - wilsonScore(a.ups, a.downs))[0];
}

/**
 * Straight after writing: one argument from someone who stands elsewhere, with
 * a reply box under it. Answering turns a reflection into a conversation.
 */
export default function AnswerTheOtherSide({
  question,
  yourStance,
}: {
  question: Question;
  yourStance: StanceValue | null;
}) {
  const queryClient = useQueryClient();
  const ensureIdentity = useEnsureIdentity();
  const [postedId, setPostedId] = useState<string | null>(null);

  const { data: rows } = useQuery({
    queryKey: ["thread", question.id],
    queryFn: () => fetchThread(question.id),
    staleTime: 30_000,
    retry: false,
  });

  // Hold on to the first pick, so the card does not swap under someone typing.
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const opponent = useMemo(() => {
    if (!rows) return undefined;
    const pinned = pinnedId ? rows.find((row) => row.id === pinnedId) : undefined;
    return pinned ?? pickOpponent(rows, yourStance);
  }, [rows, pinnedId, yourStance]);

  useEffect(() => {
    if (opponent && !pinnedId) setPinnedId(opponent.id);
  }, [opponent, pinnedId]);

  if (!opponent) return null;

  const reply = async (text: string) => {
    await ensureIdentity();
    const verdict = await screenReflection(text);
    if (verdict.status === "rejected") {
      throw new ComposerError(
        "The automatic check held this back. Remove anything abusive, personal or promotional and try again."
      );
    }
    const id = await postComment({ questionId: question.id, parentId: opponent.id, body: text, stance: null });
    setPostedId(id);
    void queryClient.invalidateQueries({ queryKey: ["thread", question.id] });
    void queryClient.invalidateQueries({ queryKey: ["thread-meta", question.id] });
    void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
  };

  return (
    <section aria-labelledby="answer-other-heading">
      <div className="section-rule">
        <h2 id="answer-other-heading" className="section-title">
          Answer the other side
        </h2>
        <span className="text-meta text-ink-3">From today&apos;s discussion</span>
      </div>

      <div className="mt-5 border-l-2 border-ink pl-5">
        <p className="flex flex-wrap items-center gap-x-2 text-meta">
          <span className="font-medium text-ink">{opponent.author_handle}</span>
          {opponent.stance !== null && <StanceMark stance={opponent.stance} question={question} />}
          <span className="text-ink-3">· {opponent.ups - opponent.downs} points</span>
        </p>
        <div className="mt-2 line-clamp-[8]">
          <CommentBody text={opponent.body ?? ""} />
        </div>
      </div>

      <div className="mt-5">
        {postedId ? (
          <p className="text-ink">
            Your reply is in the discussion.{" "}
            <Link to={`/discuss/${question.id}?c=${postedId}`} className="link">
              See the conversation
            </Link>
          </p>
        ) : (
          <CommentComposer
            submitLabel="Reply"
            placeholder={`What would you say to ${opponent.author_handle ?? "them"}?`}
            minRows={3}
            describeError={describeError}
            onSubmit={reply}
          />
        )}
      </div>
    </section>
  );
}
