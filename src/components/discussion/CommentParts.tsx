import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import StanceScale from "@/components/StanceScale";
import { parseCommentBody } from "@/lib/discussions";
import type { MyProfile } from "@/lib/identity";
import type { Question } from "@/lib/questions";
import { STANCE_VALUES, type StanceValue, stanceLabel } from "@/lib/stance";
import { cn } from "@/lib/utils";

type StanceLabels = Pick<Question, "stance_label_low" | "stance_label_high"> | undefined;

/** A comment's text: paragraphs, with "> " lines set as quotations. */
export function CommentBody({ text, className }: { text: string; className?: string }) {
  const blocks = parseCommentBody(text);
  return (
    <div className={cn("reading flex flex-col gap-3", className)}>
      {blocks.map((block, index) =>
        block.kind === "quote" ? (
          <blockquote key={index} className="border-l-2 border-ink/20 pl-4 text-ink-2">
            {block.lines.map((line, lineIndex) => (
              <span key={lineIndex} className="block">
                {line}
              </span>
            ))}
          </blockquote>
        ) : (
          <p key={index} className="break-words">
            {block.lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 && <br />}
                {line}
              </span>
            ))}
          </p>
        )
      )}
    </div>
  );
}

const STANCE_VERBS: Record<StanceValue, string> = {
  [-2]: "Strongly disagrees",
  [-1]: "Disagrees",
  0: "Unsure",
  1: "Agrees",
  2: "Strongly agrees",
};

/** Where the author stood: five tiny marks with theirs filled, and a word. */
export function StanceMark({ stance, question }: { stance: number; question: StanceLabels }) {
  const value = stance as StanceValue;
  const custom = question?.stance_label_low || question?.stance_label_high;
  const label = custom ? stanceLabel(question as Question, value) : STANCE_VERBS[value];

  return (
    <span className="inline-flex items-center gap-2 text-ink-3" title={label}>
      <span aria-hidden className="inline-flex gap-[2px]">
        {STANCE_VALUES.map((position) => (
          <span
            key={position}
            className={cn("block h-[6px] w-[6px]", position === value ? "bg-ink" : "bg-ink/15")}
          />
        ))}
      </span>
      <span>{label}</span>
    </span>
  );
}

export function VoteControl({
  score,
  myVote,
  disabled,
  disabledReason,
  onVote,
}: {
  score: number;
  myVote: -1 | 1 | null;
  disabled?: boolean;
  disabledReason?: string;
  onVote: (value: -1 | 0 | 1) => void;
}) {
  const button =
    "inline-flex h-8 w-8 items-center justify-center text-ink-3 transition-colors duration-150 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-ink-3";
  return (
    <div className="-ml-2 inline-flex items-center" title={disabled ? disabledReason : undefined}>
      <button
        type="button"
        aria-label="Upvote"
        aria-pressed={myVote === 1}
        disabled={disabled}
        onClick={() => onVote(myVote === 1 ? 0 : 1)}
        className={cn(button, myVote === 1 && "text-rubric hover:text-rubric")}
      >
        <ArrowUp className="h-4 w-4" strokeWidth={myVote === 1 ? 2 : 1.5} />
      </button>
      <span
        className={cn(
          "tabular min-w-[2ch] text-center text-meta",
          myVote === 1 ? "text-rubric" : myVote === -1 ? "text-ink" : "text-ink-2"
        )}
        aria-label={`${score} points`}
      >
        {score}
      </span>
      <button
        type="button"
        aria-label="Downvote"
        aria-pressed={myVote === -1}
        disabled={disabled}
        onClick={() => onVote(myVote === -1 ? 0 : -1)}
        className={cn(button, myVote === -1 && "text-ink hover:text-ink")}
      >
        <ArrowDown className="h-4 w-4" strokeWidth={myVote === -1 ? 2 : 1.5} />
      </button>
    </div>
  );
}

/** "Posting as Wry Stoic · Choose another name". */
export function IdentityLine({
  me,
  onReveal,
  onReroll,
  busy,
}: {
  me: MyProfile | null | undefined;
  onReveal: () => void;
  onReroll: () => void;
  busy: boolean;
}) {
  if (!me) {
    return (
      <p className="text-meta text-ink-3">
        You post under a disguised name, never your own.{" "}
        <button type="button" onClick={onReveal} disabled={busy} className="link text-ink-2">
          See yours
        </button>
      </p>
    );
  }

  return (
    <p className="text-meta text-ink-3">
      Posting as <span className="text-ink">{me.handle}</span>
      {me.can_rename && (
        <>
          <span aria-hidden className="mx-2 text-ink/20">
            ·
          </span>
          <button type="button" onClick={onReroll} disabled={busy} className="link text-ink-2">
            Choose another name
          </button>
        </>
      )}
    </p>
  );
}

export class ComposerError extends Error {}

interface CommentComposerProps {
  initialText?: string;
  placeholder?: string;
  submitLabel: string;
  onSubmit: (text: string, stance: number | null) => Promise<void>;
  onCancel?: () => void;
  autoFocus?: boolean;
  /** Top-level comments carry a stance. */
  stance?: { question: StanceLabels; initial: StanceValue | null };
  describeError: (error: unknown) => string;
  minRows?: number;
}

export function CommentComposer({
  initialText = "",
  placeholder = "Make your argument",
  submitLabel,
  onSubmit,
  onCancel,
  autoFocus,
  stance,
  describeError,
  minRows = 4,
}: CommentComposerProps) {
  const [text, setText] = useState(initialText);
  const [stanceValue, setStanceValue] = useState<StanceValue | null>(stance?.initial ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (stance) setStanceValue(stance.initial);
    // Only when the remembered stance arrives, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stance?.initial]);

  useEffect(() => {
    if (!autoFocus) return;
    const element = textareaRef.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, [autoFocus]);

  const submit = async () => {
    const trimmed = text.trim();
    if (trimmed.length < 2 || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(trimmed, stance ? stanceValue : null);
      setText("");
    } catch (caught) {
      setError(caught instanceof ComposerError ? caught.message : describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void submit();
    }
    if (event.key === "Escape" && onCancel) onCancel();
  };

  return (
    <div className="flex flex-col gap-4">
      <textarea
        ref={textareaRef}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        rows={minRows}
        maxLength={4000}
        aria-label={submitLabel}
        className="field reading block resize-y p-4"
      />

      {stance && (
        <StanceScale
          compact
          question={stance.question}
          value={stanceValue}
          onChange={setStanceValue}
          legend="Your stance, shown beside your comment"
          note={null}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={text.trim().length < 2 || busy}
          className="btn btn-primary btn-sm"
        >
          {busy ? "Posting…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn btn-secondary btn-sm">
            Cancel
          </button>
        )}
        <span className="ml-auto hidden text-meta text-ink-3 sm:inline">
          {text.length > 3500
            ? `${(4000 - text.length).toLocaleString("en-GB")} characters left`
            : "Start a line with > to quote · ⌘ Enter to post"}
        </span>
      </div>

      {error && (
        <p role="alert" className="text-rubric">
          {error}
        </p>
      )}
    </div>
  );
}
