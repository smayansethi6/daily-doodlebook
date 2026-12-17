import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import PageShell, { PageHeading } from "@/components/PageShell";
import { fetchDiscussionIndex, lastVisit, type DiscussionSummary } from "@/lib/discussions";
import { formatPoints, plural, statementNumber } from "@/lib/format";
import { formatDayKey, formatRelative, getTodayDateKey } from "@/lib/time";
import { AFTER_HEADING } from "@/lib/layout";
import { questionPicture } from "@/lib/questionPictures";
import { cn } from "@/lib/utils";

type ListSort = "latest" | "active" | "minds";

const LIST_SORTS: { value: ListSort; label: string }[] = [
  { value: "latest", label: "Latest" },
  { value: "active", label: "Most argued" },
  { value: "minds", label: "Most minds changed" },
];

const PAGE_SIZE = 30;

const HOW_IT_WORKS = [
  "Today's discussion opens once you have written your own reflection.",
  "Everyone argues under a disguised name, picked for them.",
  "Give your one Δ per statement to the comment that changed your mind.",
];

function sortSummaries(rows: DiscussionSummary[], sort: ListSort) {
  const copy = [...rows];
  if (sort === "active") {
    copy.sort((a, b) => b.comment_count - a.comment_count || b.asked_on.localeCompare(a.asked_on));
  } else if (sort === "minds") {
    copy.sort((a, b) => b.delta_count - a.delta_count || b.comment_count - a.comment_count);
  }
  return copy;
}

function DiscussionRow({ row, today }: { row: DiscussionSummary; today: string }) {
  const number = statementNumber(row.rotation_position);
  const isToday = row.asked_on === today;
  const visited = lastVisit(row.question_id);
  const hasNew = Boolean(visited && row.last_activity && row.last_activity > visited);
  const picture = questionPicture(row.rotation_position);

  return (
    <li className="border-b border-ink/15 last:border-b-0">
      <Link
        to={`/discuss/${row.question_id}`}
        className={cn(
          "group block py-6",
          picture && "sm:grid sm:grid-cols-[minmax(0,1fr)_168px] sm:items-start sm:gap-x-6"
        )}
      >
        <div className="min-w-0">
          <p className="tabular text-meta text-ink-3">
            <span className={isToday ? "text-rubric" : "text-ink"}>{number ?? "Special"}</span>
            {" · "}
            {isToday ? "Today" : formatDayKey(row.asked_on)}
            {" · "}
            {row.category}
          </p>

          <h2 className="display link mt-2 text-h4 decoration-transparent group-hover:decoration-ink">
            {row.question}
          </h2>

          {row.top_excerpt && (
            <p className="reading mt-3 line-clamp-2 text-ink-2">
              <span className="text-ink-3">{row.top_author}: </span>
              {row.top_excerpt}
            </p>
          )}

          <p className="tabular mt-4 text-meta text-ink-3">
            {plural(row.comment_count, "comment")}
            {row.participant_count > 0 && ` · ${plural(row.participant_count, "person", "people")}`}
            {row.delta_count > 0 && (
              <>
                {" · "}
                <span className="text-rubric">Δ {row.delta_count}</span>
              </>
            )}
            {row.last_activity && (
              <>
                {" · "}
                <span className={cn(hasNew && "text-rubric")}>
                  {hasNew ? "New since your visit" : `Last reply ${formatRelative(row.last_activity)}`}
                </span>
              </>
            )}
          </p>
        </div>

        {picture && (
          <img
            src={picture}
            alt=""
            loading="lazy"
            className="hidden aspect-[4/3] w-full object-cover object-right sm:block"
          />
        )}
      </Link>
    </li>
  );
}

export default function DiscussionsPage() {
  const [sort, setSort] = useState<ListSort>("latest");
  const [category, setCategory] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const today = getTodayDateKey();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["discussions", "all"],
    queryFn: () => fetchDiscussionIndex(400),
    staleTime: 30_000,
  });

  const categories = useMemo(
    () => Array.from(new Set((data ?? []).map((row) => row.category))).sort(),
    [data]
  );

  const rows = useMemo(() => {
    const filtered = (data ?? []).filter((row) => !category || row.category === category);
    return sortSummaries(filtered, sort);
  }, [data, category, sort]);

  const totals = useMemo(
    () => [
      { label: "Statements", value: (data ?? []).length },
      { label: "Comments", value: (data ?? []).reduce((sum, row) => sum + row.comment_count, 0) },
      { label: "Minds changed", value: (data ?? []).reduce((sum, row) => sum + row.delta_count, 0) },
    ],
    [data]
  );

  return (
    <PageShell>
      <PageHeading
        title="Discussions"
        lead="Every statement ThinkPhil has asked, and the argument it started. Old threads never close: a good point is welcome a month late."
      />

      <div className={cn("layout", AFTER_HEADING)}>
        <div className="layout-main">
          <div className="tab-row">
            <div role="tablist" aria-label="Sort discussions" className="tabs">
              {LIST_SORTS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={sort === option.value}
                  onClick={() => {
                    setSort(option.value);
                    setVisible(PAGE_SIZE);
                  }}
                  className="tab"
                >
                  {option.label}
                </button>
              ))}
            </div>

            {categories.length > 1 && (
              <label className="mb-2 flex items-center gap-3 text-meta text-ink-3">
                <span className="sr-only sm:not-sr-only">Category</span>
                <select
                  value={category}
                  onChange={(event) => {
                    setCategory(event.target.value);
                    setVisible(PAGE_SIZE);
                  }}
                  className="select"
                >
                  <option value="">All categories</option>
                  {categories.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {isLoading && (
            <div aria-hidden className="flex flex-col">
              {[0, 1, 2, 3].map((key) => (
                <div key={key} className="border-b border-ink/15 py-8">
                  <div className="h-3 w-40 bg-paper-3" />
                  <div className="mt-4 h-7 w-3/4 bg-paper-2" />
                </div>
              ))}
            </div>
          )}

          {isError && (
            <p className="mt-10 text-ink-2">
              The discussions could not be loaded.{" "}
              <button type="button" className="link" onClick={() => void refetch()}>
                Try again
              </button>
            </p>
          )}

          {data && (
            <>
              <ul>
                {rows.slice(0, visible).map((row) => (
                  <DiscussionRow key={row.question_id} row={row} today={today} />
                ))}
              </ul>
              {rows.length === 0 && <p className="mt-10 text-ink-2">Nothing in this category yet.</p>}
              {rows.length > visible && (
                <button
                  type="button"
                  onClick={() => setVisible((count) => count + PAGE_SIZE)}
                  className="btn btn-secondary mt-10"
                >
                  Show {Math.min(PAGE_SIZE, rows.length - visible)} more
                </button>
              )}
            </>
          )}
        </div>

        <aside className="layout-aside lg:sticky lg:top-24 lg:self-start">
          {data && (
            <section>
              <div className="section-rule">
                <h2 className="section-title">So far</h2>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-4">
                {totals.map((total) => (
                  <div key={total.label} className="flex flex-col-reverse justify-end gap-1">
                    <dt className="text-meta text-ink-3">{total.label}</dt>
                    <dd className="display tabular text-h3">{formatPoints(total.value)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section>
            <div className="section-rule">
              <h2 className="section-title">How it works</h2>
            </div>
            <ol className="mt-4 flex flex-col gap-3">
              {HOW_IT_WORKS.map((line, index) => (
                <li key={line} className="grid grid-cols-[1.5rem_1fr] text-ink-2">
                  <span className="tabular text-ink-3">{index + 1}</span>
                  {line}
                </li>
              ))}
            </ol>
            <Link to="/" className="arrow-link mt-4 text-ink">
              Today&apos;s statement <span className="arrow">→</span>
            </Link>
          </section>
        </aside>
      </div>
    </PageShell>
  );
}
