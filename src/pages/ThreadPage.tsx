import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import PageShell from "@/components/PageShell";
import PictureHero from "@/components/PictureHero";
import CommentItem from "@/components/discussion/CommentItem";
import MindChange from "@/components/discussion/MindChange";
import { CommentComposer, ComposerError, IdentityLine } from "@/components/discussion/CommentParts";
import { ThreadContext, type ThreadActions } from "@/components/discussion/ThreadContext";
import { toast } from "@/components/ui/sonner";
import {
  awardDelta,
  buildCommentTree,
  countReadable,
  deleteComment,
  editComment,
  fetchThread,
  fetchThreadMeta,
  lastVisit,
  postComment,
  recordVisit,
  reportComment,
  SORT_LABELS,
  voteComment,
  type SortMode,
  type ThreadComment,
} from "@/lib/discussions";
import {
  describeError,
  DiscussionsUnavailableError,
  ME_QUERY_KEY,
  rerollHandle,
  useEnsureIdentity,
  useMe,
} from "@/lib/identity";
import { getTodayEntry, RESPONSE_HISTORY_EVENT } from "@/lib/localResponses";
import { screenReflection } from "@/lib/moderation";
import { POINT_RULES } from "@/lib/ranks";
import { STANCE_VALUES, type StanceValue } from "@/lib/stance";
import { plural, statementNumber } from "@/lib/format";
import { formatDayKey, formatNoteDate } from "@/lib/time";
import { questionPicture } from "@/lib/questionPictures";
import { AFTER_HEADING, PAGE_TOP } from "@/lib/layout";
import { cn } from "@/lib/utils";

const SORTS: SortMode[] = ["best", "top", "new", "controversial", "minds"];
const SORT_STORAGE_KEY = "thinkphil-thread-sort";
const PEEK_STORAGE_KEY = "thinkphil-thread-peek";

const NORMS = [
  "Argue with the strongest version of the other side.",
  "Quote the line you are answering.",
  "Give your Δ when someone changes your mind.",
];

function isSortMode(value: string | null): value is SortMode {
  return value !== null && (SORTS as string[]).includes(value);
}

async function screenOrThrow(text: string) {
  const verdict = await screenReflection(text);
  if (verdict.status === "rejected") {
    throw new ComposerError(
      "The automatic check held this back. Remove anything abusive, personal or promotional and try again."
    );
  }
}

function ThreadSkeleton() {
  return (
    <div aria-hidden className="mt-16 flex flex-col gap-10">
      {[0, 1, 2].map((key) => (
        <div key={key}>
          <div className="h-3 w-48 bg-paper-3" />
          <div className="mt-4 h-4 w-full bg-paper-2" />
          <div className="mt-2 h-4 w-4/5 bg-paper-2" />
        </div>
      ))}
    </div>
  );
}

/** Tally of stances among comments: who is doing the arguing. */
function SidesTally({ rows }: { rows: ThreadComment[] }) {
  const authors = new Map<string, number>();
  rows.forEach((row) => {
    if (row.body !== null && row.stance !== null && row.author_slug) {
      authors.set(row.author_slug, row.stance);
    }
  });
  const stances = Array.from(authors.values());
  if (stances.length < 2) return null;

  const sides = [
    { label: "Disagree", count: stances.filter((value) => value < 0).length },
    { label: "Unsure", count: stances.filter((value) => value === 0).length },
    { label: "Agree", count: stances.filter((value) => value > 0).length },
  ];
  const most = Math.max(...sides.map((side) => side.count), 1);

  return (
    <section>
      <div className="section-rule">
        <h2 className="section-title">Who is arguing</h2>
        <span className="tabular text-meta text-ink-3">{plural(stances.length, "person", "people")}</span>
      </div>
      <ul className="mt-4 flex flex-col gap-3">
        {sides.map((side) => (
          <li key={side.label} className="grid grid-cols-[5rem_1fr_2rem] items-center gap-3">
            <span className="text-ink-2">{side.label}</span>
            <span className="h-1 bg-ink/10">
              <span className="block h-1 bg-ink" style={{ width: `${(side.count / most) * 100}%` }} />
            </span>
            <span className="tabular text-right text-ink-2">{side.count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ThreadPage() {
  const { questionId = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const ensureIdentity = useEnsureIdentity();
  const { data: me } = useMe();
  const [identityBusy, setIdentityBusy] = useState(false);

  const [sort, setSort] = useState<SortMode>(() => {
    const fromUrl = searchParams.get("sort");
    if (isSortMode(fromUrl)) return fromUrl;
    const stored = window.localStorage.getItem(SORT_STORAGE_KEY);
    return isSortMode(stored) ? stored : "best";
  });

  const highlightId = searchParams.get("c") ?? undefined;
  const [newSince] = useState(() => lastVisit(questionId));
  const [todayEntry, setTodayEntry] = useState(() => getTodayEntry());
  const [peeked, setPeeked] = useState(
    () => window.sessionStorage.getItem(PEEK_STORAGE_KEY) === questionId
  );

  useEffect(() => {
    const update = () => setTodayEntry(getTodayEntry());
    window.addEventListener(RESPONSE_HISTORY_EVENT, update);
    return () => window.removeEventListener(RESPONSE_HISTORY_EVENT, update);
  }, []);

  const metaQuery = useQuery({
    queryKey: ["thread-meta", questionId],
    queryFn: () => fetchThreadMeta(questionId),
    enabled: Boolean(questionId),
  });
  const meta = metaQuery.data;

  const threadKey = useMemo(() => ["thread", questionId] as const, [questionId]);
  const threadQuery = useQuery({
    queryKey: threadKey,
    queryFn: () => fetchThread(questionId),
    enabled: Boolean(meta?.is_open),
    refetchInterval: 30_000,
  });
  const rows = useMemo(() => threadQuery.data ?? [], [threadQuery.data]);
  const tree = useMemo(() => buildCommentTree(rows, sort), [rows, sort]);

  const answeredToday = Boolean(todayEntry && todayEntry.questionId === questionId);
  const gated = Boolean(meta?.is_today && !answeredToday && !peeked);
  const rememberedStance =
    todayEntry?.questionId === questionId &&
    todayEntry.stance !== null &&
    (STANCE_VALUES as readonly number[]).includes(todayEntry.stance)
      ? (todayEntry.stance as StanceValue)
      : null;

  // Remember this visit when leaving, so the next one can mark what is new.
  useEffect(() => {
    if (!questionId) return;
    return () => recordVisit(questionId);
  }, [questionId]);

  // Bring a linked comment into view once it has rendered.
  const scrolledTo = useRef<string>();
  useEffect(() => {
    if (!highlightId || scrolledTo.current === highlightId || !rows.length || gated) return;
    const element = document.getElementById(`c-${highlightId}`);
    if (element) {
      element.scrollIntoView({ block: "center", behavior: "smooth" });
      scrolledTo.current = highlightId;
    }
  }, [highlightId, rows.length, gated, tree]);

  const changeSort = (next: SortMode) => {
    setSort(next);
    window.localStorage.setItem(SORT_STORAGE_KEY, next);
    const params = new URLSearchParams(searchParams);
    params.set("sort", next);
    params.delete("c");
    setSearchParams(params, { replace: true });
  };

  const refresh = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: threadKey }),
      queryClient.invalidateQueries({ queryKey: ["thread-meta", questionId] }),
      queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: ["discussions"] }),
    ]);
  }, [queryClient, threadKey, questionId]);

  const patchRow = useCallback(
    (commentId: string, patch: Partial<ThreadComment>) => {
      queryClient.setQueryData<ThreadComment[]>(threadKey, (current) =>
        current?.map((row) => (row.id === commentId ? { ...row, ...patch } : row))
      );
    },
    [queryClient, threadKey]
  );

  const requireIdentity = useCallback(async () => {
    if (me) return true;
    setIdentityBusy(true);
    try {
      const profile = await ensureIdentity();
      toast.success(`You are ${profile.handle} here. Your real name is never shown.`);
      return true;
    } catch (error) {
      toast.error(describeError(error));
      if (!(error instanceof DiscussionsUnavailableError)) console.error(error);
      return false;
    } finally {
      setIdentityBusy(false);
    }
  }, [me, ensureIdentity]);

  const reroll = useCallback(async () => {
    setIdentityBusy(true);
    try {
      const profile = await rerollHandle();
      queryClient.setQueryData(ME_QUERY_KEY, profile);
    } catch (error) {
      toast.error(describeError(error));
    } finally {
      setIdentityBusy(false);
    }
  }, [queryClient]);

  const post = useCallback(
    async (parentId: string | null, text: string, stance: number | null) => {
      if (!(await requireIdentity())) {
        throw new ComposerError("Discussions are not switched on yet. Check back soon.");
      }
      await screenOrThrow(text);
      const id = await postComment({ questionId, parentId, body: text, stance });
      await refresh();
      if (parentId === null && sort !== "new") {
        // Your own new comment would otherwise sink to the bottom of Best.
        toast.success("Posted.", {
          action: { label: "Show", onClick: () => changeSort("new") },
        });
      }
      return id;
    },
    // changeSort only touches state and the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [requireIdentity, questionId, refresh, sort]
  );

  const actions: ThreadActions = useMemo(
    () => ({
      questionId,
      question: meta ?? undefined,
      newSince,
      highlightId,
      describeError,
      requireIdentity,
      reply: async (parentId, text) => {
        await post(parentId, text, null);
      },
      edit: async (commentId, text) => {
        await screenOrThrow(text);
        await editComment(commentId, text);
        await refresh();
      },
      remove: async (commentId) => {
        try {
          await deleteComment(commentId);
          await refresh();
        } catch (error) {
          toast.error(describeError(error));
        }
      },
      vote: (commentId, value) => {
        void (async () => {
          if (!(await requireIdentity())) return;
          const row = rows.find((candidate) => candidate.id === commentId);
          if (!row) return;
          const before = { ups: row.ups, downs: row.downs, my_vote: row.my_vote };
          const ups = row.ups - (row.my_vote === 1 ? 1 : 0) + (value === 1 ? 1 : 0);
          const downs = row.downs - (row.my_vote === -1 ? 1 : 0) + (value === -1 ? 1 : 0);
          patchRow(commentId, { ups, downs, my_vote: value === 0 ? null : value });
          try {
            const result = await voteComment(commentId, value);
            patchRow(commentId, result);
            void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
          } catch (error) {
            patchRow(commentId, before);
            toast.error(describeError(error));
          }
        })();
      },
      delta: (commentId) => {
        void (async () => {
          if (!(await requireIdentity())) return;
          try {
            const result = await awardDelta(commentId);
            patchRow(commentId, result);
            toast.success(
              result.my_delta
                ? "Δ given. You have one per statement, and can move it."
                : "Δ taken back."
            );
            await refresh();
          } catch (error) {
            toast.error(describeError(error));
          }
        })();
      },
      report: (commentId) => {
        void (async () => {
          if (!(await requireIdentity())) return;
          try {
            await reportComment(commentId);
            toast.success("Reported. Thank you. Three reports hide a comment until the team looks.");
          } catch (error) {
            toast.error(describeError(error));
          }
        })();
      },
      share: (commentId) => {
        const url = `${window.location.origin}/discuss/${questionId}?c=${commentId}`;
        navigator.clipboard
          .writeText(url)
          .then(() => toast.success("Link copied."))
          .catch(() => toast.error("Your browser would not copy the link."));
      },
    }),
    [questionId, meta, newSince, highlightId, requireIdentity, post, refresh, rows, patchRow, queryClient]
  );

  const number = statementNumber(meta?.rotation_position);
  const commentCount = countReadable(rows);

  if (metaQuery.isError) {
    return (
      <PageShell>
        <div className={PAGE_TOP}>
          <h1 className="display text-h3 md:text-h2">This discussion could not be loaded</h1>
          <button type="button" className="btn btn-secondary mt-8" onClick={() => void metaQuery.refetch()}>
            Try again
          </button>
        </div>
      </PageShell>
    );
  }

  if (meta && !meta.is_open) {
    return (
      <PageShell>
        <div className={cn("max-w-[40rem]", PAGE_TOP)}>
          <h1 className="display text-h2 md:text-h1">This discussion has not opened</h1>
          <p className="mt-5 text-lead text-ink-2">
            A statement&apos;s discussion opens on the day it is asked.
          </p>
          <Link to="/discuss" className="arrow-link mt-8">
            All discussions <span className="arrow">→</span>
          </Link>
        </div>
      </PageShell>
    );
  }

  const picture = questionPicture(meta?.rotation_position);

  const header = meta && (
    <header className="animate-rise">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="section-title text-rubric">
          <Link to="/discuss" className="text-ink-2 hover:text-ink">
            Discussions
          </Link>
          <span className="mx-2 text-ink-3">/</span>
          {number && <span className="tabular">{number} · </span>}
          {meta.category}
        </p>
        {meta.asked_on && (
          <p className="hand" aria-label={formatDayKey(meta.asked_on)}>
            {formatNoteDate(meta.asked_on)}
          </p>
        )}
      </div>
      <h1 className="display mt-4 max-w-[860px] text-h3 md:text-h2">{meta.question}</h1>
      <p className="tabular mt-5 text-meta text-ink-3">
        {meta.is_today ? "Today's discussion · " : ""}
        {plural(meta.comment_count, "comment")}
        {" · "}
        {plural(meta.participant_count, "person", "people")}
      </p>
    </header>
  );

  return (
    <PageShell
      before={picture && header ? <PictureHero src={picture} compact>{header}</PictureHero> : undefined}
    >
      {!(picture && header) && (
        <div className={PAGE_TOP}>
          {header ?? (
            <div aria-hidden>
              <div className="h-4 w-40 bg-paper-3" />
              <div className="mt-10 h-12 w-full bg-paper-2" />
            </div>
          )}
        </div>
      )}

      {meta && (
        <ThreadContext.Provider value={actions}>
          <div className={cn("layout", picture ? "mt-8 lg:mt-4" : AFTER_HEADING)}>
            <div className="layout-main stack">
              {gated ? (
                <section>
                  <div className="section-rule">
                    <h2 className="section-title">Today&apos;s discussion</h2>
                    <span className="tabular text-meta text-ink-3">{plural(commentCount, "comment")}</span>
                  </div>
                  <div className="mt-6 border border-ink/15 bg-sheet p-8 md:p-10">
                    <p className="display text-h3">Write before you read</p>
                    <p className="mt-3 max-w-[34rem] text-ink-2">
                      Today&apos;s discussion opens once you have written your own reflection. That
                      way your first thoughts are yours, before anyone else&apos;s arguments shape
                      them.
                    </p>
                    <div className="mt-8 flex flex-wrap items-center gap-6">
                      <Link to="/" className="btn btn-primary arrow-link">
                        Write today&apos;s reflection <span className="arrow">→</span>
                      </Link>
                      <button
                        type="button"
                        className="action"
                        onClick={() => {
                          window.sessionStorage.setItem(PEEK_STORAGE_KEY, questionId);
                          setPeeked(true);
                        }}
                      >
                        Open the discussion anyway
                      </button>
                    </div>
                  </div>
                </section>
              ) : (
                <>
                  <section aria-labelledby="compose-heading">
                    <div className="section-rule flex-wrap">
                      <h2 id="compose-heading" className="section-title">
                        Add your argument
                      </h2>
                      <IdentityLine
                        me={me}
                        busy={identityBusy}
                        onReveal={() => void requireIdentity()}
                        onReroll={() => void reroll()}
                      />
                    </div>
                    <div className="mt-6">
                      <CommentComposer
                        submitLabel="Post"
                        placeholder="Where do you stand, and why?"
                        describeError={describeError}
                        stance={{ question: meta, initial: rememberedStance }}
                        onSubmit={async (text, stance) => {
                          await post(null, text, stance);
                        }}
                      />
                    </div>
                  </section>

                  <section aria-label="Comments">
                    <div className="tab-row">
                      <div role="tablist" aria-label="Sort comments" className="tabs">
                        {SORTS.map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            role="tab"
                            aria-selected={sort === mode}
                            onClick={() => changeSort(mode)}
                            className="tab"
                          >
                            {SORT_LABELS[mode]}
                          </button>
                        ))}
                      </div>
                      <span className="tabular hidden pb-3 text-meta text-ink-3 sm:inline">
                        {plural(commentCount, "comment")}
                      </span>
                    </div>

                    {threadQuery.isLoading ? (
                      <ThreadSkeleton />
                    ) : threadQuery.isError ? (
                      <p className="mt-10 text-ink-2">
                        The comments could not be loaded.{" "}
                        <button type="button" className="link" onClick={() => void threadQuery.refetch()}>
                          Try again
                        </button>
                      </p>
                    ) : tree.length === 0 ? (
                      <div className="mt-12">
                        <p className="display text-h4">No arguments yet</p>
                        <p className="mt-2 text-ink-2">
                          The first comment sets the terms. Make it a good one.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col divide-y divide-ink/10">
                        {tree.map((node) => (
                          <div key={node.id} className="py-6">
                            <CommentItem node={node} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>

            <aside className="layout-aside lg:sticky lg:top-24 lg:self-start">
              {meta.is_today && meta.is_open && answeredToday && rememberedStance !== null && (
                <MindChange key={meta.question_id} meta={meta} start={rememberedStance} requireIdentity={requireIdentity} />
              )}
              {!gated && <SidesTally rows={rows} />}

              <section>
                <div className="section-rule">
                  <h2 className="section-title">A good argument</h2>
                </div>
                <ol className="mt-4 flex flex-col gap-3">
                  {NORMS.map((norm, index) => (
                    <li key={norm} className="grid grid-cols-[1.5rem_1fr] text-ink-2">
                      <span className="tabular text-ink-3">{index + 1}</span>
                      {norm}
                    </li>
                  ))}
                </ol>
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
                <Link to="/leaderboard" className="arrow-link mt-4 text-ink">
                  Leaderboard <span className="arrow">→</span>
                </Link>
              </section>
            </aside>
          </div>
        </ThreadContext.Provider>
      )}
    </PageShell>
  );
}
