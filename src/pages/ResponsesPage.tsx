import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import PageShell, { PageHeading } from "@/components/PageShell";
import { toast } from "@/components/ui/sonner";
import {
  exportHistoryAsText,
  getStreak,
  loadLocalResponseHistory,
  RESPONSE_HISTORY_EVENT,
  type LocalResponseEntry,
} from "@/lib/localResponses";
import { STANCE_LABELS, type StanceValue } from "@/lib/stance";
import { plural } from "@/lib/format";
import { formatLongDate } from "@/lib/time";
import { AFTER_HEADING } from "@/lib/layout";
import { cn } from "@/lib/utils";

const ResponsesPage = () => {
  const [entries, setEntries] = useState<LocalResponseEntry[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");

  useEffect(() => {
    const load = () => setEntries(loadLocalResponseHistory());
    load();
    window.addEventListener(RESPONSE_HISTORY_EVENT, load);
    return () => window.removeEventListener(RESPONSE_HISTORY_EVENT, load);
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(entries.map((entry) => entry.category))).sort(),
    [entries]
  );

  const visible = categoryFilter
    ? entries.filter((entry) => entry.category === categoryFilter)
    : entries;

  const handleDownload = () => {
    const blob = new Blob([exportHistoryAsText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `thinkphil-reflections-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportHistoryAsText());
      toast.success("All your reflections are on the clipboard.");
    } catch (error) {
      console.error("Unable to copy reflections", error);
      toast.error("Your browser would not let us copy. Try the download instead.");
    }
  };

  return (
    <PageShell>
      <PageHeading
        title="My reflections"
        lead="Kept on this device only. ThinkPhil has no accounts, so clearing your browser data or opening the site on another phone starts an empty list. Keep a copy if they matter to you."
      >
        {entries.length > 0 && (
          <p className="tabular mt-5 text-meta text-ink-3">
            {plural(entries.length, "reflection")} · current streak {plural(getStreak(), "day")}
          </p>
        )}
      </PageHeading>

      {entries.length === 0 ? (
        <div className={cn("border-t border-ink pt-8", AFTER_HEADING)}>
          <p className="display text-h4">Nothing here yet</p>
          <Link to="/" className="arrow-link mt-4">
            Answer today&apos;s statement <span className="arrow">→</span>
          </Link>
        </div>
      ) : (
        <>
          <div className={cn("flex flex-wrap items-center gap-3 border-b border-ink pb-4", AFTER_HEADING)}>
            <button type="button" onClick={handleDownload} className="btn btn-secondary btn-sm">
              Download as text
            </button>
            <button type="button" onClick={() => void handleCopy()} className="btn btn-secondary btn-sm">
              Copy all
            </button>

            {categories.length > 1 && (
              <label className="ml-auto flex items-center gap-3 text-meta text-ink-3">
                <span className="sr-only sm:not-sr-only">Category</span>
                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="select"
                >
                  <option value="">All categories</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <ol>
            {visible.map((entry) => (
              <li key={entry.id} className="border-b border-ink/15 py-8 last:border-b-0">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <p className="hand">{formatLongDate(entry.createdAt)}</p>
                  <p className="text-meta text-ink-3">
                    {entry.category}
                    {entry.stance !== null && entry.stance !== undefined && (
                      <> · {STANCE_LABELS[entry.stance as StanceValue]}</>
                    )}
                  </p>
                </div>
                <h2 className="display mt-3 text-h4">{entry.question}</h2>
                <p className="lined mt-4 max-w-[760px] whitespace-pre-wrap">{entry.response}</p>
                {entry.questionId !== "fallback-evergreen" && (
                  <Link to={`/discuss/${entry.questionId}`} className="arrow-link mt-4 text-ink">
                    Its discussion <span className="arrow">→</span>
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </PageShell>
  );
};

export default ResponsesPage;
