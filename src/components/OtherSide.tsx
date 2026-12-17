import { useCallback, useEffect, useState } from "react";
import { fetchOtherSide, reportResponse, type Question } from "@/lib/questions";
import { pickSeedReflections, type StanceValue } from "@/lib/stance";

const MAX_REFLECTIONS = 3;

interface ShownReflection {
  id: string;
  excerpt: string;
  isSeed: boolean;
}

interface ReflectionSlotProps {
  questionId: string;
  opposingSign: -1 | 1;
  ownResponseId?: string;
  onSteelman: (excerpt: string) => void;
}

function sideLabel(sign: -1 | 1) {
  return sign === -1 ? "disagree" : "agree";
}

function ReflectionSlot({
  questionId,
  opposingSign,
  ownResponseId,
  onSteelman,
}: ReflectionSlotProps) {
  const [current, setCurrent] = useState<ShownReflection | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reported, setReported] = useState(false);

  const load = useCallback(
    async (exclude: string[]) => {
      setIsLoading(true);

      const excludeIds = ownResponseId ? [...exclude, ownResponseId] : exclude;

      try {
        const reflection = await fetchOtherSide(questionId, opposingSign, excludeIds);
        if (reflection) {
          setCurrent({ id: reflection.response_id, excerpt: reflection.excerpt, isSeed: false });
          return;
        }
      } catch (error) {
        console.error("Unable to load an opposing reflection", error);
      } finally {
        setIsLoading(false);
      }

      const seed = pickSeedReflections(opposingSign, exclude);
      setCurrent(seed ? { id: seed.id, excerpt: seed.excerpt, isSeed: true } : null);
    },
    [questionId, opposingSign, ownResponseId]
  );

  useEffect(() => {
    void load([]);
  }, [load]);

  const handleShowAnother = () => {
    if (!current) return;
    setReported(false);
    const nextSeen = [...seen, current.id];
    setSeen(nextSeen);
    void load(nextSeen);
  };

  const handleReport = async () => {
    if (!current) return;
    setReported(true);
    if (!current.isSeed) {
      try {
        await reportResponse(current.id);
      } catch (error) {
        console.error("Unable to report this reflection", error);
      }
    }
    const nextSeen = [...seen, current.id];
    setSeen(nextSeen);
    void load(nextSeen);
  };

  const canShowAnother = seen.length + 1 < MAX_REFLECTIONS;

  if (isLoading && !current) {
    return (
      <div className="border-l-2 border-ink/15 pl-6" aria-hidden>
        <div className="h-3 w-40 bg-paper-3" />
        <div className="mt-4 h-5 w-full bg-paper-2" />
        <div className="mt-2 h-5 w-4/5 bg-paper-2" />
      </div>
    );
  }

  if (!current) {
    return (
      <p className="border-l-2 border-ink/15 pl-6 text-ink-2">
        Nobody on the {sideLabel(opposingSign)} side has shared a reflection on this yet. Check back
        later, as the day goes on.
      </p>
    );
  }

  return (
    <figure className="border-l-2 border-ink pl-6">
      <figcaption className="text-meta text-ink-3">
        From the {sideLabel(opposingSign)} side
        {current.isSeed ? ", written by the ThinkPhil team" : ""}
      </figcaption>

      <blockquote className="display mt-3 text-h4">{current.excerpt}</blockquote>

      {reported && (
        <p className="mt-3 text-meta text-ink-2">
          Thank you. That reflection is hidden from everyone while the team reviews it.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-6">
        <button type="button" onClick={() => onSteelman(current.excerpt)} className="action">
          Steelman this with the guide
        </button>

        {canShowAnother && (
          <button
            type="button"
            onClick={handleShowAnother}
            disabled={isLoading}
            className="action disabled:opacity-50"
          >
            Show another
          </button>
        )}

        {!current.isSeed && !reported && (
          <button type="button" onClick={() => void handleReport()} className="action hover:text-rubric">
            Report
          </button>
        )}
      </div>
    </figure>
  );
}

interface OtherSideProps {
  question: Question;
  yourStance: StanceValue | null;
  ownResponseId?: string;
  onSteelman: (excerpt: string) => void;
}

export default function OtherSide({
  question,
  yourStance,
  ownResponseId,
  onSteelman,
}: OtherSideProps) {
  // Unsure visitors, and those who skipped the scale, meet both halves.
  const sides: (-1 | 1)[] =
    yourStance === null || yourStance === 0 ? [-1, 1] : yourStance > 0 ? [-1] : [1];

  return (
    <section>
      <div className="section-rule">
        <h2 className="section-title">
          {sides.length > 1 ? "Two other minds" : "Someone who disagreed"}
        </h2>
      </div>

      <div className="mt-8 flex flex-col gap-10">
        {sides.map((sign) => (
          <ReflectionSlot
            key={sign}
            questionId={question.id}
            opposingSign={sign}
            ownResponseId={ownResponseId}
            onSteelman={onSteelman}
          />
        ))}
      </div>
    </section>
  );
}
