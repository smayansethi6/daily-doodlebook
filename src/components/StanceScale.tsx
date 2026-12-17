import { useRef, type KeyboardEvent } from "react";
import type { Question } from "@/lib/questions";
import { STANCE_VALUES, type StanceValue, stanceLabel } from "@/lib/stance";
import { cn } from "@/lib/utils";

interface StanceScaleProps {
  question: Pick<Question, "stance_label_low" | "stance_label_high"> | undefined;
  value: StanceValue | null;
  onChange: (value: StanceValue | null) => void;
  /** A shorter version for the discussion composer. */
  compact?: boolean;
  /** Smaller words, for a side column too narrow for "Strongly disagree". */
  narrow?: boolean;
  legend?: string;
  note?: string | null;
}

const SENTENCE: Record<StanceValue, string> = {
  [-2]: "You strongly disagree",
  [-1]: "You disagree",
  0: "You are unsure",
  1: "You agree",
  2: "You strongly agree",
};

/** A loose pen loop, drawn around the chosen answer as if circled by hand. */
const PEN_LOOP = "M14 27 C8 11 46 4 78 5 C108 7 118 18 112 30 C106 42 62 47 34 43 C12 40 5 30 18 15";

export function PenCircle({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 120 50"
      preserveAspectRatio="none"
      className={cn(
        "pointer-events-none absolute left-[6%] top-1.5 h-[calc(100%-12px)] w-[88%] overflow-visible text-rubric",
        className
      )}
    >
      <path
        d={PEN_LOOP}
        pathLength={1}
        strokeDasharray="1"
        className="animate-draw motion-reduce:animate-none"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Five printed answers, from strong disagreement to strong agreement, chosen
 * like a radio group (arrow keys move between them). The chosen one is circled
 * in pen. Choosing it again clears it: the scale is always optional.
 */
export default function StanceScale({
  question,
  value,
  onChange,
  compact = false,
  narrow = false,
  legend = "Where do you stand?",
  note = "Optional. Your stance is never shown with your words, only as one anonymous mark on the map.",
}: StanceScaleProps) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const q = question as Question | undefined;
  const custom = Boolean(question?.stance_label_low || question?.stance_label_high);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = Math.min(STANCE_VALUES.length - 1, Math.max(0, index + step));
    onChange(STANCE_VALUES[next]);
    buttons.current[next]?.focus();
  };

  // One segment is in the tab order: the chosen one, or the middle.
  const focusIndex = value === null ? 2 : STANCE_VALUES.indexOf(value);

  return (
    <fieldset>
      <div className="flex items-baseline justify-between gap-4">
        <legend className="section-title">{legend}</legend>
        {value !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-meta text-ink-3 hover:text-ink"
          >
            Clear
          </button>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label={legend}
        className={cn("grid grid-cols-5 border-y border-ink/15", compact ? "mt-3" : "mt-4")}
      >
        {STANCE_VALUES.map((stance, index) => {
          const selected = value === stance;
          return (
            <button
              key={stance}
              ref={(element) => {
                buttons.current[index] = element;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={index === focusIndex ? 0 : -1}
              onClick={() => onChange(selected ? null : stance)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "relative flex items-center justify-center text-center font-serif leading-tight transition-colors duration-150",
                compact ? "min-h-[52px] py-2" : "min-h-[64px] py-3",
                narrow ? "px-1 text-[13px]" : compact ? "px-2 text-[15px]" : "px-2 text-[15px] md:text-[17px]",
                index > 0 && "border-l border-ink/15",
                selected ? "text-ink" : "text-ink-2 hover:bg-ink/[0.03] hover:text-ink"
              )}
            >
              {stanceLabel(q, stance)}
              {selected && <PenCircle />}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-col gap-1 text-meta" aria-live="polite">
        {value !== null && (
          <p className="text-ink">{custom ? stanceLabel(q, value) : SENTENCE[value]}</p>
        )}
        {note && <p className="text-ink-3">{note}</p>}
      </div>
    </fieldset>
  );
}
