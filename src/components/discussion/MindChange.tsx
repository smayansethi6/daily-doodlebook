import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import StanceScale from "@/components/StanceScale";
import { toast } from "@/components/ui/sonner";
import { fetchStanceShiftCounts, recordStanceShift, type ThreadMeta } from "@/lib/discussions";
import { getMindChange, saveMindChange } from "@/lib/engagement";
import { plural } from "@/lib/format";
import { STANCE_VALUES, stanceLabel, type StanceValue } from "@/lib/stance";

function asStance(value: number | undefined): StanceValue | null {
  return value !== undefined && (STANCE_VALUES as readonly number[]).includes(value)
    ? (value as StanceValue)
    : null;
}

/**
 * After reading the arguments, the visitor can say where they stand now. The
 * reflection they wrote this morning keeps its stance; this records only the
 * move, so the thread can show how many minds the discussion has shifted.
 */
export default function MindChange({
  meta,
  start,
  requireIdentity,
}: {
  meta: ThreadMeta;
  start: StanceValue;
  requireIdentity: () => Promise<boolean>;
}) {
  const queryClient = useQueryClient();
  const questionId = meta.question_id;
  const [now, setNow] = useState<StanceValue>(() => asStance(getMindChange(questionId)) ?? start);
  const [busy, setBusy] = useState(false);

  const countsQuery = useQuery({
    queryKey: ["stance-shifts", questionId],
    queryFn: () => fetchStanceShiftCounts(questionId),
    retry: false,
  });

  const question = meta;
  const label = (stance: StanceValue) => stanceLabel(question, stance).toLowerCase();

  async function choose(value: StanceValue | null) {
    const next = value ?? start;
    if (next === now || busy) return;
    const previous = now;
    setNow(next);
    saveMindChange(questionId, next);
    setBusy(true);
    try {
      if (!(await requireIdentity())) throw new Error("no identity");
      await recordStanceShift(questionId, start, next);
      await queryClient.invalidateQueries({ queryKey: ["stance-shifts", questionId] });
    } catch (error) {
      setNow(previous);
      saveMindChange(questionId, previous);
      if (!(error instanceof Error && error.message === "no identity")) {
        toast.error("That did not save. Try again in a moment.");
        console.error(error);
      }
    } finally {
      setBusy(false);
    }
  }

  const counts = countsQuery.data;
  const moved = now !== start;

  return (
    <section aria-labelledby="mind-change-heading">
      <div className="section-rule">
        <h2 id="mind-change-heading" className="section-title">
          Did you change your mind?
        </h2>
      </div>
      <p className="mt-3 text-ink-2">
        This morning you said <span className="text-ink">{label(start)}</span>. Having read the
        arguments, where are you now?
      </p>

      <div className="mt-4" aria-busy={busy}>
        <StanceScale
          compact
          narrow
          question={question}
          value={now}
          onChange={(value) => void choose(value)}
          legend="Where you stand now"
          note={null}
        />
      </div>

      <p className="mt-3 text-meta text-ink-2" aria-live="polite">
        {moved ? (
          <>
            You moved from {label(start)} to <span className="text-rubric">{label(now)}</span>.
            Your reflection keeps its original stance.
          </>
        ) : (
          "Same as this morning. Move the scale if an argument shifted you."
        )}
      </p>

      {counts && counts.moved > 0 && (
        <p className="tabular mt-4 border-t border-ink/15 pt-3 text-meta text-ink-3">
          {plural(counts.moved, "person has", "people have")} moved today:{" "}
          {counts.toward_agree} towards agree, {counts.toward_disagree} towards disagree
        </p>
      )}
    </section>
  );
}
