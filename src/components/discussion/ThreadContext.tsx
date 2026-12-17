import { createContext, useContext } from "react";
import type { Question } from "@/lib/questions";

export interface ThreadActions {
  questionId: string;
  question: Pick<Question, "stance_label_low" | "stance_label_high"> | undefined;
  /** Comments newer than this (and not yours) are marked new. */
  newSince?: string;
  highlightId?: string;
  reply: (parentId: string, text: string) => Promise<void>;
  edit: (commentId: string, text: string) => Promise<void>;
  remove: (commentId: string) => Promise<void>;
  vote: (commentId: string, value: -1 | 0 | 1) => void;
  delta: (commentId: string) => void;
  report: (commentId: string) => void;
  share: (commentId: string) => void;
  /** Signs in anonymously if needed. Resolves false when that is not possible. */
  requireIdentity: () => Promise<boolean>;
  describeError: (error: unknown) => string;
}

export const ThreadContext = createContext<ThreadActions | null>(null);

export function useThread(): ThreadActions {
  const context = useContext(ThreadContext);
  if (!context) throw new Error("useThread must be used inside a thread");
  return context;
}
