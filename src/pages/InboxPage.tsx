import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageShell, { PageHeading } from "@/components/PageShell";
import { useMe } from "@/lib/identity";
import { getInboxSeen, markInboxSeen, useInbox } from "@/lib/engagement";
import type { ActivityItem } from "@/lib/discussions";
import { plural, statementNumber } from "@/lib/format";
import { formatRelative } from "@/lib/time";
import { AFTER_HEADING } from "@/lib/layout";
import { cn } from "@/lib/utils";

function headline(item: ActivityItem) {
  if (item.kind === "delta") return "Your comment changed someone's mind";
  return `${item.actor_handle ?? "Someone"} replied to you`;
}

function InboxRow({ item, isNew }: { item: ActivityItem; isNew: boolean }) {
  const number = statementNumber(item.rotation_position);
  return (
    <li className="border-b border-ink/15 last:border-b-0">
      <Link to={`/discuss/${item.question_id}?c=${item.comment_id}`} className="group flex gap-4 py-5">
        <span
          aria-hidden
          className={cn(
            "mt-[3px] flex h-6 w-6 shrink-0 items-center justify-center border text-meta",
            item.kind === "delta" ? "border-rubric text-rubric" : "border-ink/20 text-ink-2"
          )}
        >
          {item.kind === "delta" ? "Δ" : "↩"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className={cn("text-ink", isNew && "font-medium")}>{headline(item)}</span>
            {isNew && <span className="text-meta text-rubric">New</span>}
            <span className="tabular ml-auto text-meta text-ink-3">{formatRelative(item.created_at)}</span>
          </p>
          <p className="mt-1 truncate text-meta text-ink-3">
            {number && <span className="text-ink-2">{number} · </span>}
            {item.question}
          </p>
          {item.excerpt && (
            <p className="reading mt-3 line-clamp-3 whitespace-pre-line text-ink-2">
              {item.excerpt.replace(/^\s*>.*$/gm, "").trim()}
            </p>
          )}
          <p className="mt-3 text-meta text-ink-2 group-hover:text-ink">
            {item.kind === "delta" ? "See your comment" : "Read and reply"} <span aria-hidden>→</span>
          </p>
        </div>
      </Link>
    </li>
  );
}

export default function InboxPage() {
  const { data: me, isLoading: meLoading } = useMe();
  const inbox = useInbox(me);
  // What counted as new when the page opened; kept so the markers stay put
  // after everything is marked seen.
  const [seenAtOpen] = useState(getInboxSeen);

  const items = inbox.data ?? [];
  const newest = items[0]?.created_at;

  useEffect(() => {
    if (newest && newest > getInboxSeen()) markInboxSeen(newest);
  }, [newest]);

  const newCount = items.filter((item) => item.created_at > seenAtOpen).length;

  return (
    <PageShell>
      <PageHeading
        eyebrow={me ? me.handle : "Inbox"}
        title="Inbox"
        lead="Replies to your comments, and the times your argument changed someone's mind."
      />

      <div className={cn("layout", AFTER_HEADING)}>
        <section className="layout-main" aria-labelledby="inbox-heading">
          <div className="section-rule">
            <h2 id="inbox-heading" className="section-title">
              Latest
            </h2>
            {items.length > 0 && (
              <span className="tabular text-meta text-ink-3">
                {newCount > 0 ? `${newCount} new · ` : ""}
                {plural(items.length, "item")}
              </span>
            )}
          </div>

          {(meLoading || inbox.isLoading) && me !== null && (
            <div aria-hidden className="mt-6 space-y-4">
              <div className="h-4 w-2/3 bg-paper-2" />
              <div className="h-4 w-1/2 bg-paper-2" />
            </div>
          )}

          {!meLoading && !me && (
            <div className="py-8">
              <p className="text-ink">Nothing here yet</p>
              <p className="mt-2 max-w-[32rem] text-ink-2">
                Your inbox fills once you join a discussion. When someone answers you, or gives
                your comment a Δ, it lands here.
              </p>
              <Link to="/discuss" className="arrow-link mt-6">
                Go to discussions <span className="arrow">→</span>
              </Link>
            </div>
          )}

          {me && inbox.isError && (
            <p className="py-8 text-ink-2">The inbox could not load. Try again in a minute.</p>
          )}

          {me && inbox.isSuccess && items.length === 0 && (
            <div className="py-8">
              <p className="text-ink">No replies yet</p>
              <p className="mt-2 max-w-[32rem] text-ink-2">
                Arguments that take a side get answered fastest. Today's discussion is a good place
                to start.
              </p>
              <Link to="/discuss" className="arrow-link mt-6">
                Go to discussions <span className="arrow">→</span>
              </Link>
            </div>
          )}

          {items.length > 0 && (
            <ul>
              {items.map((item) => (
                <InboxRow
                  key={`${item.kind}-${item.comment_id}-${item.created_at}`}
                  item={item}
                  isNew={item.created_at > seenAtOpen}
                />
              ))}
            </ul>
          )}
        </section>

        <aside className="layout-aside lg:sticky lg:top-24 lg:self-start">
          <section>
            <div className="section-rule">
              <h2 className="section-title">What arrives here</h2>
            </div>
            <ul className="mt-4 space-y-3 text-ink-2">
              <li className="flex gap-3">
                <span className="w-4 shrink-0 text-ink-3">↩</span>A reply to any of your comments
              </li>
              <li className="flex gap-3">
                <span className="w-4 shrink-0 text-rubric">Δ</span>A Δ on your comment, worth 10
                points. Who gave it stays private.
              </li>
            </ul>
            <p className="mt-4 text-meta text-ink-3">Checked every minute while the site is open.</p>
          </section>
        </aside>
      </div>
    </PageShell>
  );
}
