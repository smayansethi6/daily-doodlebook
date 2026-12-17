import type { Question, StanceCounts } from "@/lib/questions";
import { STANCE_VALUES, type StanceValue, stanceLabel } from "@/lib/stance";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

const MIN_SAMPLE = 20;
const CHART_HEIGHT = 160;

interface StanceDistributionProps {
  question: Pick<Question, "stance_label_low" | "stance_label_high"> | undefined;
  counts: StanceCounts;
  yourStance: StanceValue | null;
  title?: string;
}

/**
 * Five columns, one per stop on the scale. Every column is the same quiet
 * grey except the visitor's own, which carries the rubric red.
 */
export default function StanceDistribution({
  question,
  counts,
  yourStance,
  title = "Where everyone stands",
}: StanceDistributionProps) {
  const total = plural(counts.total, "reflection");

  if (counts.withStance < MIN_SAMPLE) {
    return (
      <section>
        <div className="section-rule">
          <h2 className="section-title">{title}</h2>
          <span className="tabular text-meta text-ink-3">{total} today</span>
        </div>
        <p className="display mt-6 text-h4">
          You&apos;re among the first {counts.total.toLocaleString("en-GB")} to answer today.
        </p>
        <p className="mt-3 max-w-[32rem] text-ink-2">
          The map appears once {MIN_SAMPLE} people have placed themselves. Fewer answers than that
          make a misleading picture.
        </p>
      </section>
    );
  }

  const percentages = counts.buckets.map((count) => (count / counts.withStance) * 100);
  const tallest = Math.max(...percentages, 1);
  const q = question as Question | undefined;

  return (
    <section>
      <div className="section-rule">
        <h2 className="section-title">{title}</h2>
        <span className="tabular text-meta text-ink-3">{total} today</span>
      </div>

      <div
        className="mt-8 grid grid-cols-5 items-end gap-2 sm:gap-4"
        style={{ height: CHART_HEIGHT + 28 }}
        role="img"
        aria-label={STANCE_VALUES.map(
          (stance, index) => `${stanceLabel(q, stance)} ${Math.round(percentages[index])}%`
        ).join(", ")}
      >
        {STANCE_VALUES.map((stance, index) => {
          const percent = percentages[index];
          const mine = yourStance === stance;
          return (
            <div key={stance} className="flex h-full flex-col justify-end">
              <span
                className={cn(
                  "tabular mb-2 text-center text-meta",
                  mine ? "text-rubric" : "text-ink-2"
                )}
              >
                {Math.round(percent)}%
              </span>
              <div
                className={cn("w-full", mine ? "bg-rubric" : "bg-paper-3")}
                style={{ height: Math.max(2, (percent / tallest) * CHART_HEIGHT) }}
              />
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-5 gap-2 border-t border-ink/20 pt-3 sm:gap-4">
        {STANCE_VALUES.map((stance) => (
          <span
            key={stance}
            className={cn(
              "text-center text-meta",
              yourStance === stance ? "text-ink" : "text-ink-3"
            )}
          >
            {stanceLabel(q, stance)}
          </span>
        ))}
      </div>

      <p className="mt-6 flex items-center gap-2 text-meta text-ink-2">
        {yourStance === null ? (
          "You did not place yourself on the scale today."
        ) : (
          <>
            <span aria-hidden className="inline-block h-2 w-2 bg-rubric" />
            You: {stanceLabel(q, yourStance)}
          </>
        )}
      </p>
    </section>
  );
}
