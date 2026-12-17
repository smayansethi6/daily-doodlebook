import { useState } from "react";
import { Link } from "react-router-dom";
import { Minus, MoreHorizontal, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CommentBody, CommentComposer, StanceMark, VoteControl } from "@/components/discussion/CommentParts";
import { useThread } from "@/components/discussion/ThreadContext";
import { quoteForReply, type CommentNode } from "@/lib/discussions";
import { rankFor } from "@/lib/ranks";
import { formatLongDate, formatRelative } from "@/lib/time";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Replies stop stepping inwards past this depth, so deep threads stay readable on a phone. */
const MAX_INDENT_DEPTH = 6;
const AUTO_COLLAPSE_SCORE = -4;

function Separator() {
  return (
    <span aria-hidden className="text-ink/20">
      ·
    </span>
  );
}

const GONE_LABEL: Record<string, string> = {
  deleted: "Deleted by its author",
  removed: "Removed by the ThinkPhil team",
  hidden: "Hidden while the team looks at reports",
  visible: "No longer available",
};

export default function CommentItem({ node, depth = 0 }: { node: CommentNode; depth?: number }) {
  const thread = useThread();
  const [collapsed, setCollapsed] = useState(node.score <= AUTO_COLLAPSE_SCORE);
  const [replyDraft, setReplyDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const gone = node.body === null;
  const hiddenButMine = node.status === "hidden" && node.is_mine;
  const isNew =
    !node.is_mine && thread.newSince !== undefined && node.created_at > thread.newSince;
  const highlighted = thread.highlightId === node.id;

  const startReply = async (initial: string) => {
    if (!(await thread.requireIdentity())) return;
    setReplyDraft(initial);
  };

  const header = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta">
      <button
        type="button"
        onClick={() => setCollapsed((value) => !value)}
        aria-expanded={!collapsed}
        aria-label={collapsed ? "Expand comment" : "Collapse comment"}
        className="-ml-1 inline-flex h-5 w-5 items-center justify-center text-ink-3 hover:text-ink"
      >
        {collapsed ? (
          <Plus className="h-[14px] w-[14px]" strokeWidth={1.5} />
        ) : (
          <Minus className="h-[14px] w-[14px]" strokeWidth={1.5} />
        )}
      </button>

      {node.author_handle && node.author_slug ? (
        <Link to={`/u/${node.author_slug}`} className="font-medium text-ink hover:underline">
          {node.author_handle}
        </Link>
      ) : (
        <span className="text-ink-3">{GONE_LABEL[node.status]}</span>
      )}
      {node.is_mine && <span className="text-ink-3">you</span>}
      {node.author_karma !== null && (
        <span className="text-ink-3">{rankFor(node.author_karma).current.title}</span>
      )}

      {!collapsed && node.stance !== null && (
        <>
          <Separator />
          <StanceMark stance={node.stance} question={thread.question} />
        </>
      )}

      <Separator />
      <a
        href={`?c=${node.id}`}
        onClick={(event) => {
          event.preventDefault();
          thread.share(node.id);
        }}
        className="text-ink-3 hover:text-ink"
        title={`${formatLongDate(node.created_at)}. Copy a link to this comment.`}
      >
        <time dateTime={node.created_at}>{formatRelative(node.created_at)}</time>
      </a>
      {node.edited_at && !gone && <span className="text-ink-3">edited</span>}
      {node.deltas > 0 && (
        <span className="text-rubric" title={`Changed ${plural(node.deltas, "mind")}`}>
          Δ {node.deltas}
        </span>
      )}
      {isNew && <span className="text-rubric">New</span>}
      {collapsed && (
        <span className="text-ink-3">
          {plural(node.score, "point")}
          {node.replyCount > 0 ? `, ${plural(node.replyCount, "reply", "replies")}` : ""}
        </span>
      )}
    </div>
  );

  return (
    <article
      id={`c-${node.id}`}
      className={cn(
        "scroll-mt-24",
        highlighted && "-mx-4 bg-paper-2 px-4 py-4 transition-colors duration-500"
      )}
    >
      {header}

      {!collapsed && (
        <div className="pl-6">
          {gone ? null : editing ? (
            <div className="mt-3">
              <CommentComposer
                initialText={node.body ?? ""}
                submitLabel="Save"
                autoFocus
                describeError={thread.describeError}
                onCancel={() => setEditing(false)}
                onSubmit={async (text) => {
                  await thread.edit(node.id, text);
                  setEditing(false);
                }}
              />
            </div>
          ) : (
            <>
              <CommentBody text={node.body ?? ""} className="mt-2" />
              {hiddenButMine && (
                <p className="mt-2 text-meta text-rubric">
                  Others cannot see this while the team looks at reports.
                </p>
              )}
            </>
          )}

          {!gone && !editing && (
            <div className="mt-2 flex flex-wrap items-center gap-x-5">
              <VoteControl
                score={node.score}
                myVote={node.my_vote}
                disabled={node.is_mine || node.status !== "visible"}
                disabledReason={node.is_mine ? "You cannot vote on your own comment" : undefined}
                onVote={(value) => thread.vote(node.id, value)}
              />

              {node.status === "visible" && (
                <>
                  <button type="button" className="action" onClick={() => void startReply("")}>
                    Reply
                  </button>
                  <button
                    type="button"
                    className="action hidden sm:inline-flex"
                    onClick={() => void startReply(quoteForReply(node.body ?? ""))}
                  >
                    Quote
                  </button>
                  {!node.is_mine && (
                    <button
                      type="button"
                      className={cn("action", node.my_delta && "text-rubric hover:text-rubric")}
                      aria-pressed={node.my_delta}
                      onClick={() => thread.delta(node.id)}
                      title={
                        node.my_delta
                          ? "You gave this your Δ for this statement. Click to take it back."
                          : "Give your one Δ for this statement: this changed my mind"
                      }
                    >
                      <span aria-hidden className="font-serif text-ui">
                        Δ
                      </span>
                      <span className="hidden sm:inline">
                        {node.my_delta ? "Changed your mind" : "Changed my mind"}
                      </span>
                      <span className="sr-only sm:hidden">Changed my mind</span>
                    </button>
                  )}
                </>
              )}

              {confirmingDelete ? (
                <span className="inline-flex items-center gap-3 text-meta">
                  <span className="text-ink-2">Delete this comment?</span>
                  <button
                    type="button"
                    className="action text-rubric hover:text-rubric"
                    onClick={async () => {
                      setConfirmingDelete(false);
                      await thread.remove(node.id);
                    }}
                  >
                    Delete
                  </button>
                  <button type="button" className="action" onClick={() => setConfirmingDelete(false)}>
                    Keep
                  </button>
                </span>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label="More actions"
                    className="action w-8 justify-center data-[state=open]:text-ink"
                  >
                    <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="min-w-[10rem] rounded-none border-ink/15 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.06)]"
                  >
                    <DropdownMenuItem className="rounded-none text-ui" onSelect={() => thread.share(node.id)}>
                      Copy link
                    </DropdownMenuItem>
                    {node.is_mine ? (
                      <>
                        {node.status === "visible" && (
                          <DropdownMenuItem className="rounded-none text-ui" onSelect={() => setEditing(true)}>
                            Edit
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className="rounded-none text-ui text-rubric focus:text-rubric"
                          onSelect={() => setConfirmingDelete(true)}
                        >
                          Delete
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <DropdownMenuItem
                        className="rounded-none text-ui"
                        onSelect={() => thread.report(node.id)}
                      >
                        Report
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}

          {replyDraft !== null && (
            <div className="mt-3 border-l border-ink/15 pl-5">
              <CommentComposer
                key={replyDraft}
                initialText={replyDraft}
                placeholder={`Reply to ${node.author_handle ?? "this comment"}`}
                submitLabel="Reply"
                autoFocus
                minRows={3}
                describeError={thread.describeError}
                onCancel={() => setReplyDraft(null)}
                onSubmit={async (text) => {
                  await thread.reply(node.id, text);
                  setReplyDraft(null);
                }}
              />
            </div>
          )}
        </div>
      )}

      {!collapsed && node.children.length > 0 && (
        <div className={cn("relative mt-4", depth < MAX_INDENT_DEPTH ? "ml-2 pl-6" : "")}>
          {depth < MAX_INDENT_DEPTH && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label={`Collapse ${plural(node.replyCount, "reply", "replies")}`}
              className="group absolute bottom-0 left-0 top-0 -ml-2 flex w-4 justify-center"
            >
              <span className="block h-full w-px bg-ink/10 transition-colors duration-150 group-hover:bg-ink/60" />
            </button>
          )}
          <div className="flex flex-col gap-6">
            {node.children.map((child) => (
              <CommentItem key={child.id} node={child} depth={depth + 1} />
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
