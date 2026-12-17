import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/lib/identity";
import { formatPoints } from "@/lib/format";
import { useInbox, swapStoredRank } from "@/lib/engagement";
import { RANKS, rankFor } from "@/lib/ranks";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Today", end: true },
  { to: "/discuss", label: "Discussions", end: false },
  { to: "/leaderboard", label: "Leaderboard", end: false },
  { to: "/about", label: "About", end: false },
];

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cn("display text-h4 leading-none text-ink", className)}
      aria-label="ThinkPhil, today's statement"
    >
      ThinkPhil<span className="text-rubric">.</span>
    </Link>
  );
}

function InboxLink({ unread, className }: { unread: number; className?: string }) {
  return (
    <NavLink
      to="/inbox"
      className={({ isActive }) =>
        cn("relative inline-flex items-center gap-2", isActive ? "text-ink" : "text-ink-2 hover:text-ink", className)
      }
      aria-label={unread > 0 ? `Inbox, ${unread} new` : "Inbox"}
    >
      Inbox
      {unread > 0 && (
        <span className="tabular inline-flex h-[18px] min-w-[18px] items-center justify-center bg-rubric px-1 text-meta leading-none text-paper">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </NavLink>
  );
}

/** A quiet note when the visitor's points carry them to a new title. */
function useRankUp(karma: number | undefined) {
  useEffect(() => {
    if (karma === undefined) return;
    const { current, next } = rankFor(karma);
    const previous = swapStoredRank(current.title);
    if (!previous || previous === current.title) return;
    const before = RANKS.findIndex((rank) => rank.title === previous);
    const now = RANKS.findIndex((rank) => rank.title === current.title);
    if (now <= before) return;
    toast.success(`New title: ${current.title}`, {
      description: next
        ? `${next.min - karma} more points to ${next.title}.`
        : "The highest title there is.",
    });
  }, [karma]);
}

export default function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { data: me } = useMe();
  const { unread } = useInbox(me);
  useRankUp(me?.karma);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <header className="border-b-[3px] border-double border-ink">
      <div className="mx-auto w-full max-w-[1120px] px-6 md:px-10">
        <div className="flex items-center gap-6 py-5 md:py-6">
          <div>
            <Wordmark className="text-[32px] md:text-[40px]" />
            <p className="mt-1.5 hidden text-meta text-ink-3 sm:block">A daily journal of disagreement</p>
          </div>

          <nav aria-label="Main" className="ml-auto hidden items-center gap-6 md:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "underline-offset-[6px] transition-colors duration-150",
                    isActive ? "text-ink underline decoration-ink/60" : "text-ink-2 hover:text-ink"
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            <span aria-hidden className="h-4 w-px bg-ink/20" />
            {me && <InboxLink unread={unread} />}
            {me && (
              <Link
                to={`/u/${me.slug}`}
                className="flex items-baseline gap-2 text-ink hover:text-ink-2"
                title="Your disguised name and points"
              >
                <span>{me.handle}</span>
                <span className="tabular text-meta text-ink-3">{formatPoints(me.karma)}</span>
              </Link>
            )}
            <NavLink
              to="/responses"
              className={({ isActive }) => (isActive ? "text-ink" : "text-ink-2 hover:text-ink")}
            >
              My reflections
            </NavLink>
          </nav>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="ml-auto inline-flex h-10 items-center gap-2 text-ink md:hidden"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
          >
            <Menu className="h-[18px] w-[18px]" strokeWidth={1.5} />
            Menu
            {unread > 0 && <span className="h-1.5 w-1.5 bg-rubric" aria-label={`${unread} new in your inbox`} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div
          id="site-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-50 flex animate-fade flex-col bg-paper md:hidden"
        >
          <div className="flex h-14 items-center justify-between border-b-[3px] border-double border-ink px-6">
            <Wordmark />
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="inline-flex h-10 items-center gap-2 text-ink"
            >
              <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
              Close
            </button>
          </div>

          <nav aria-label="Main" className="flex flex-col px-6 pt-8">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "display border-b border-ink/15 py-4 text-h2",
                    isActive ? "text-ink" : "text-ink-2"
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto flex flex-col gap-3 px-6 pb-10">
            {me && <InboxLink unread={unread} className="self-start" />}
            {me && (
              <Link to={`/u/${me.slug}`} className="flex items-baseline justify-between text-ink">
                <span>{me.handle}</span>
                <span className="tabular text-ink-3">{formatPoints(me.karma)} points</span>
              </Link>
            )}
            <Link to="/responses" className="text-ink-2">
              My reflections
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
