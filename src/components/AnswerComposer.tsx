import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import StanceScale from "@/components/StanceScale";
import {
  isFallbackQuestion,
  submitResponse,
  type Question,
} from "@/lib/questions";
import { useQuietIdentity } from "@/lib/identity";
import { clearDraft, loadDraft, persistLocalResponse, saveDraft } from "@/lib/localResponses";
import { screenReflection } from "@/lib/moderation";
import { STANCE_VALUES, stanceEnabled, type StanceValue } from "@/lib/stance";

const MAX_LENGTH = 2000;
const DRAFT_DEBOUNCE_MS = 600;

interface AnswerComposerProps {
  question: Question;
  onSubmitted: () => void;
}

export default function AnswerComposer({ question, onSubmitted }: AnswerComposerProps) {
  const [answer, setAnswer] = useState(() => loadDraft());
  // The daily email links here with ?stance=N for the option the reader tapped.
  const [stanceFromLink] = useState(() => {
    const value = Number(new URLSearchParams(window.location.search).get("stance") ?? NaN);
    return (STANCE_VALUES as readonly number[]).includes(value) ? (value as StanceValue) : null;
  });
  const [stance, setStance] = useState<StanceValue | null>(stanceFromLink);
  const [shareConsent, setShareConsent] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const draftTimer = useRef<ReturnType<typeof setTimeout>>();
  const quietIdentity = useQuietIdentity();
  const queryClient = useQueryClient();

  useEffect(() => {
    clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => saveDraft(answer), DRAFT_DEBOUNCE_MS);
    return () => clearTimeout(draftTimer.current);
  }, [answer]);

  const offline = isFallbackQuestion(question);
  const showStance = stanceEnabled(question) && !offline;

  const handleSubmit = async () => {
    const trimmed = answer.trim();
    if (!trimmed || isSaving) return;

    setIsSaving(true);
    setSaveError("");

    try {
      // The standby question has no row to reference, so it stays on this device.
      let record: { id: string; created_at: string };

      if (offline) {
        record = { id: crypto.randomUUID(), created_at: new Date().toISOString() };
      } else {
        // The name is fetched alongside screening so the day counts towards
        // this browser's streak; neither step can stop the answer saving.
        const [verdict] = await Promise.all([
          shareConsent
            ? screenReflection(trimmed)
            : Promise.resolve({ status: "pending" as const, reason: undefined }),
          quietIdentity(),
        ]);

        record = await submitResponse({
          questionId: question.id,
          category: question.category,
          response: trimmed,
          stance: showStance ? stance : null,
          shareConsent,
          moderationStatus: verdict.status,
          moderationReason: verdict.reason,
        });
      }

      persistLocalResponse({
        id: record.id,
        createdAt: record.created_at ?? new Date().toISOString(),
        questionId: question.id,
        category: question.category,
        question: question.question,
        response: trimmed,
        stance: showStance ? stance : null,
        shareConsent,
      });

      clearDraft();
      void queryClient.invalidateQueries({ queryKey: ["streak-leaderboard"] });
      void queryClient.invalidateQueries({ queryKey: ["profile-streak"] });
      onSubmitted();
    } catch (error) {
      console.error("Failed to save response", error);
      setSaveError(
        "Your reflection could not be saved just now. Your words are still here, so try again in a moment."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section aria-labelledby="answer-heading">
      <div className="section-rule">
        <h2 id="answer-heading" className="section-title">
          Your answer
        </h2>
        <span className="text-meta text-ink-3">Drafts stay on this device</span>
      </div>

      <div className="mt-6 flex flex-col gap-8">
        {showStance && <StanceScale question={question} value={stance} onChange={setStance} />}

        <div>
          <label htmlFor="reflection" className="section-title">
            Why?
          </label>
          <p className="mt-1 text-meta text-ink-3">
            A few honest sentences are enough. Nobody sees this unless you let them.
          </p>
          <textarea
            id="reflection"
            placeholder="Write what comes…"
            className="lined mt-4 min-h-[216px] resize-y"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            maxLength={MAX_LENGTH}
            autoFocus={stanceFromLink !== null}
          />
          <p className="tabular mt-2 text-right text-meta text-ink-3">
            {answer.length.toLocaleString("en-GB")} / {MAX_LENGTH.toLocaleString("en-GB")}
          </p>
        </div>

        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={shareConsent}
            onChange={(event) => setShareConsent(event.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-ink"
          />
          <span>
            <span className="block text-ink">Let others read this anonymously</span>
            <span className="mt-1 block text-meta text-ink-3">
              Off by default. If you tick it, your words may be shown to someone who answered
              differently: never your name, time or location, and only after a person has
              reviewed it.
            </span>
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-ink/15 pt-6">
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!answer.trim() || isSaving}
            className="btn btn-primary arrow-link"
          >
            {isSaving ? "Saving…" : "Submit reflection"}
            {!isSaving && <span className="arrow" aria-hidden>→</span>}
          </button>
          <p className="text-meta text-ink-3">Then see where everyone stands and join the discussion</p>
        </div>

        {offline && (
          <p className="text-meta text-ink-3">
            You&apos;re writing against ThinkPhil&apos;s standby question because today&apos;s
            could not be reached. Your reflection will be kept on this device.
          </p>
        )}

        {saveError && <p className="text-rubric">{saveError}</p>}
      </div>
    </section>
  );
}
