import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  InkBusyError,
  InkUnavailableError,
  sendInkMessage,
  type InkMessage,
} from "@/lib/geminiChat";
import type { Question } from "@/lib/questions";

const STARTER_PROMPTS = [
  "Help me see the strongest objection",
  "Clarify a term",
  "Help me structure a reply",
];

const UNAVAILABLE_MESSAGE = "The guide is not switched on for this site yet.";

export interface SteelmanRequest {
  excerpt: string;
  nonce: number;
}

interface InkPanelProps {
  question?: Question;
  hasTodayResponse: boolean;
  steelmanRequest?: SteelmanRequest;
}

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  content: string;
  /** Shown to the visitor but not part of the conversation sent to the model. */
  local?: boolean;
}

function buildWelcome(question?: Question, hasTodayResponse?: boolean) {
  if (!question) {
    return "Once today's statement has loaded, I can help you test your reasons or find the other side.";
  }

  return hasTodayResponse
    ? "Your reflection is in. Want to test it? I can raise the strongest objection, or help you take the idea further."
    : "Not sure where you stand yet? Ask me to clarify a term, raise an objection, or help you start. I won't write it for you.";
}

/**
 * The AI thinking partner beside today's statement. Calls /api/ink, which holds
 * the Gemini key and the instructions; nothing here names or brands the model.
 */
export default function InkPanel({
  question,
  hasTodayResponse,
  steelmanRequest,
}: InkPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "welcome", role: "assistant", content: buildWelcome(question, hasTodayResponse), local: true },
  ]);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const steelmanContext = useRef<string | undefined>();
  const messageListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages([
      { id: "welcome", role: "assistant", content: buildWelcome(question, hasTodayResponse), local: true },
    ]);
    // Keyed on the question's identity: a refetch returning the same question
    // must not wipe a conversation in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question?.id, hasTodayResponse]);

  // Scroll the list itself: scrollIntoView would drag the whole page down and
  // push the question out of view on load.
  useEffect(() => {
    const list = messageListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, isOpen]);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isSending) return;

      const history: InkMessage[] = [
        ...messagesRef.current
          .filter((message) => !message.local)
          .map(({ role, content }) => ({ role, content })),
        { role: "user", content: trimmed },
      ];
      setMessages((current) => [
        ...current,
        { id: `${Date.now()}-user`, role: "user", content: trimmed },
      ]);
      setInput("");
      setIsSending(true);

      try {
        const reply = await sendInkMessage(
          { question, hasTodayResponse, otherSideExcerpt: steelmanContext.current },
          history
        );

        setMessages((current) => [
          ...current,
          {
            id: `${Date.now()}-assistant`,
            role: "assistant",
            content:
              reply || "I need a little more detail to help well. Tell me what part feels stuck.",
          },
        ]);
      } catch (error) {
        console.error("Guide chat failed", error);
        setMessages((current) => [
          ...current,
          {
            id: `${Date.now()}-assistant-error`,
            role: "assistant",
            content:
              error instanceof InkUnavailableError
                ? UNAVAILABLE_MESSAGE
                : error instanceof InkBusyError
                  ? "A lot of people are using the guide right now. Try again in a minute."
                  : "The guide could not be reached just now. Try again in a moment.",
            local: true,
          },
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [isSending, question, hasTodayResponse]
  );

  useEffect(() => {
    if (!steelmanRequest) return;

    steelmanContext.current = steelmanRequest.excerpt;
    setIsOpen(true);
    void send(
      `Make the strongest possible case for this reflection from someone who disagreed with me: "${steelmanRequest.excerpt}"`
    );
    // `send` is intentionally excluded: a new identity must not re-fire the handoff.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steelmanRequest?.nonce]);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="arrow-link w-full border-y border-ink/15 py-5 text-left lg:hidden"
      >
        <span className="flex-1">
          <span className="section-title block">Think it through</span>
          <span className="mt-1 block text-meta text-ink-3">
            An AI guide that tests your reasons
          </span>
        </span>
        <span className="arrow text-lead" aria-hidden>
          →
        </span>
      </button>

      <aside
        aria-label="Think it through, an AI guide"
        className={cn(
          "flex-col bg-paper lg:flex lg:max-h-[calc(100vh-8rem)] lg:border lg:border-ink/15 lg:bg-sheet lg:p-5",
          isOpen ? "fixed inset-0 z-50 flex animate-fade lg:static lg:z-auto lg:animate-none" : "hidden"
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink/15 px-6 py-4 lg:px-0 lg:pt-0">
          <div>
            <h2 className="section-title">Think it through</h2>
            <p className="mt-1 text-meta text-ink-3">
              An AI guide for today&apos;s statement. It tests your reasons and will not write for
              you.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close the guide"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-ink-2 hover:text-ink lg:hidden"
          >
            <X className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>
        </div>

        <div
          ref={messageListRef}
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-6 lg:min-h-[6rem] lg:px-0"
          aria-live="polite"
        >
          {messages.map((message) =>
            message.role === "assistant" ? (
              <p key={message.id} className="reading whitespace-pre-wrap">
                {message.content}
              </p>
            ) : (
              <p
                key={message.id}
                className="ml-auto max-w-[85%] whitespace-pre-wrap bg-paper-2 px-4 py-3 text-ink"
              >
                {message.content}
              </p>
            )
          )}

          {isSending && <p className="text-meta text-ink-3">Thinking…</p>}
        </div>

        <div className="border-t border-ink/15 px-6 py-4 lg:px-0">
          {messages.length === 1 && (
            <div className="mb-4 flex flex-col items-start gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void send(prompt)}
                  className="arrow-link text-left text-ink-2 hover:text-ink"
                >
                  {prompt}
                  <span className="arrow" aria-hidden>
                    →
                  </span>
                </button>
              ))}
            </div>
          )}

          <form
            className="flex items-stretch gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
          >
            <label htmlFor="guide-input" className="sr-only">
              Ask the guide
            </label>
            <input
              id="guide-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask a question"
              className="field h-10 min-w-0 flex-1 px-3"
              disabled={isSending}
              autoComplete="off"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Send"
              className="btn btn-primary h-10 w-10 px-0"
            >
              <ArrowUp className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
