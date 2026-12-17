import { supabase } from "@/lib/supabase";

// ---------------------------------------------------------------------------
// Types, as returned by the functions in 20261216_discussions.sql
// ---------------------------------------------------------------------------

export interface DiscussionSummary {
  question_id: string;
  question: string;
  category: string;
  rotation_position: number | null;
  asked_on: string;
  comment_count: number;
  participant_count: number;
  delta_count: number;
  last_activity: string | null;
  top_comment_id: string | null;
  top_excerpt: string | null;
  top_author: string | null;
  top_score: number | null;
}

export interface ThreadMeta {
  question_id: string;
  question: string | null;
  category: string | null;
  rotation_position: number | null;
  stance_enabled: boolean | null;
  stance_label_low: string | null;
  stance_label_high: string | null;
  asked_on: string | null;
  is_open: boolean;
  is_today: boolean;
  comment_count: number;
  participant_count: number;
}

export type CommentStatus = "visible" | "hidden" | "removed" | "deleted";

export interface ThreadComment {
  id: string;
  parent_id: string | null;
  author_handle: string | null;
  author_slug: string | null;
  author_karma: number | null;
  /** Null when the comment is gone (deleted, removed, or hidden from you). */
  body: string | null;
  stance: number | null;
  status: CommentStatus;
  depth: number;
  ups: number;
  downs: number;
  deltas: number;
  my_vote: -1 | 1 | null;
  my_delta: boolean;
  is_mine: boolean;
  created_at: string;
  edited_at: string | null;
}

export interface CommentNode extends ThreadComment {
  score: number;
  children: CommentNode[];
  /** Readable comments beneath this one, at any depth. */
  replyCount: number;
}

export type LeaderboardPeriod = "week" | "month" | "all";

export interface LeaderboardRow {
  rank: number;
  handle: string;
  slug: string;
  karma: number;
  comment_count: number;
  delta_count: number;
  total_karma: number;
  is_me: boolean;
}

export interface PublicProfile {
  handle: string;
  slug: string;
  joined_at: string;
  karma: number;
  week_karma: number;
  comment_count: number;
  delta_count: number;
  discussion_count: number;
  is_me: boolean;
}

export interface ProfileComment {
  id: string;
  question_id: string;
  question: string;
  rotation_position: number | null;
  body: string;
  score: number;
  deltas: number;
  is_reply: boolean;
  created_at: string;
}

// PostgREST sends bigint as JSON numbers, but be safe about strings.
const num = (value: unknown) => Number(value ?? 0);

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export async function fetchDiscussionIndex(limit = 400): Promise<DiscussionSummary[]> {
  const { data, error } = await supabase.rpc("discussion_index", { p_limit: limit });
  if (error) throw error;
  return ((data as DiscussionSummary[] | null) ?? []).map((row) => ({
    ...row,
    comment_count: num(row.comment_count),
    participant_count: num(row.participant_count),
    delta_count: num(row.delta_count),
  }));
}

export async function fetchThreadMeta(questionId: string): Promise<ThreadMeta> {
  const { data, error } = await supabase.rpc("get_thread_meta", { p_question_id: questionId });
  if (error) throw error;
  const row = (data as ThreadMeta[] | null)?.[0];
  if (!row) throw new Error("No thread heading came back.");
  return {
    ...row,
    comment_count: num(row.comment_count),
    participant_count: num(row.participant_count),
  };
}

export async function fetchThread(questionId: string): Promise<ThreadComment[]> {
  const { data, error } = await supabase.rpc("get_thread", { p_question_id: questionId });
  if (error) throw error;
  return ((data as ThreadComment[] | null) ?? []).map((row) => ({
    ...row,
    author_karma: row.author_karma === null ? null : num(row.author_karma),
  }));
}

export async function fetchLeaderboard(period: LeaderboardPeriod): Promise<LeaderboardRow[]> {
  const { data, error } = await supabase.rpc("leaderboard", { p_period: period, p_limit: 50 });
  if (error) throw error;
  return ((data as LeaderboardRow[] | null) ?? []).map((row) => ({
    ...row,
    rank: num(row.rank),
    karma: num(row.karma),
    comment_count: num(row.comment_count),
    delta_count: num(row.delta_count),
    total_karma: num(row.total_karma),
  }));
}

export async function fetchProfile(slug: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase.rpc("get_profile", { p_slug: slug });
  if (error) throw error;
  const row = (data as PublicProfile[] | null)?.[0];
  if (!row) return null;
  return {
    ...row,
    karma: num(row.karma),
    week_karma: num(row.week_karma),
    comment_count: num(row.comment_count),
    delta_count: num(row.delta_count),
    discussion_count: num(row.discussion_count),
  };
}

export async function fetchProfileComments(slug: string): Promise<ProfileComment[]> {
  const { data, error } = await supabase.rpc("profile_comments", { p_slug: slug, p_limit: 30 });
  if (error) throw error;
  return (data as ProfileComment[] | null) ?? [];
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

export async function postComment(input: {
  questionId: string;
  parentId: string | null;
  body: string;
  stance: number | null;
}): Promise<string> {
  const { data, error } = await supabase.rpc("post_comment", {
    p_question_id: input.questionId,
    p_parent_id: input.parentId,
    p_body: input.body,
    p_stance: input.stance,
  });
  if (error) throw error;
  return data as string;
}

export async function editComment(commentId: string, body: string): Promise<void> {
  const { error } = await supabase.rpc("edit_comment", { p_comment_id: commentId, p_body: body });
  if (error) throw error;
}

export async function deleteComment(commentId: string): Promise<void> {
  const { error } = await supabase.rpc("delete_comment", { p_comment_id: commentId });
  if (error) throw error;
}

export async function voteComment(
  commentId: string,
  value: -1 | 0 | 1
): Promise<{ ups: number; downs: number; my_vote: -1 | 1 | null }> {
  const { data, error } = await supabase.rpc("vote_comment", {
    p_comment_id: commentId,
    p_value: value,
  });
  if (error) throw error;
  const row = (data as { ups: number; downs: number; my_vote: -1 | 1 | null }[])[0];
  return row;
}

export async function awardDelta(commentId: string): Promise<{ deltas: number; my_delta: boolean }> {
  const { data, error } = await supabase.rpc("award_delta", { p_comment_id: commentId });
  if (error) throw error;
  return (data as { deltas: number; my_delta: boolean }[])[0];
}

export async function reportComment(commentId: string): Promise<void> {
  const { error } = await supabase.rpc("report_comment", { p_comment_id: commentId });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Threads: building and sorting the tree
// ---------------------------------------------------------------------------

export type SortMode = "best" | "top" | "new" | "controversial" | "minds";

export const SORT_LABELS: Record<SortMode, string> = {
  best: "Best",
  top: "Top",
  new: "New",
  controversial: "Contested",
  minds: "Minds changed",
};

/**
 * Lower bound of the Wilson score interval: the share of upvotes we can be
 * fairly sure of, so two votes out of two does not outrank 40 out of 45.
 */
export function wilsonScore(ups: number, downs: number): number {
  const n = ups + downs;
  if (n === 0) return 0;
  const z = 1.281551565545; // 80% confidence
  const p = ups / n;
  return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / (1 + (z * z) / n);
}

/** High when a comment has many votes split close to evenly. */
export function contestedScore(ups: number, downs: number): number {
  if (ups <= 0 || downs <= 0) return 0;
  const balance = ups > downs ? downs / ups : ups / downs;
  return (ups + downs) ** balance;
}

const byDate = (a: CommentNode, b: CommentNode) =>
  new Date(a.created_at).getTime() - new Date(b.created_at).getTime();

const COMPARATORS: Record<SortMode, (a: CommentNode, b: CommentNode) => number> = {
  best: (a, b) =>
    wilsonScore(b.ups, b.downs) - wilsonScore(a.ups, a.downs) || b.deltas - a.deltas || byDate(a, b),
  top: (a, b) => b.score - a.score || b.deltas - a.deltas || byDate(a, b),
  new: (a, b) => byDate(b, a),
  controversial: (a, b) =>
    contestedScore(b.ups, b.downs) - contestedScore(a.ups, a.downs) || byDate(b, a),
  minds: (a, b) => b.deltas - a.deltas || b.score - a.score || byDate(a, b),
};

/**
 * Nests the flat rows into a tree, drops comments that are gone and have no
 * readable replies, and sorts every level.
 */
export function buildCommentTree(rows: ThreadComment[], sort: SortMode): CommentNode[] {
  const nodes = new Map<string, CommentNode>();
  rows.forEach((row) => {
    nodes.set(row.id, { ...row, score: row.ups - row.downs, children: [], replyCount: 0 });
  });

  const roots: CommentNode[] = [];
  nodes.forEach((node) => {
    const parent = node.parent_id ? nodes.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else if (!node.parent_id) roots.push(node);
  });

  const compare = COMPARATORS[sort];

  const prune = (list: CommentNode[]): CommentNode[] => {
    const kept: CommentNode[] = [];
    list.forEach((node) => {
      node.children = prune(node.children);
      node.replyCount = node.children.reduce(
        (sum, child) => sum + child.replyCount + (child.body !== null ? 1 : 0),
        0
      );
      if (node.body !== null || node.children.length > 0) kept.push(node);
    });
    return kept.sort(compare);
  };

  return prune(roots);
}

export function countReadable(rows: ThreadComment[]): number {
  return rows.filter((row) => row.body !== null && row.status === "visible").length;
}

/** "> quoted line" blocks become quotes; blank lines separate paragraphs. */
export type BodyBlock = { kind: "quote" | "paragraph"; lines: string[] };

export function parseCommentBody(text: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  let current: BodyBlock | null = null;

  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    const isQuote = /^\s*>/.test(rawLine);
    const line = isQuote ? rawLine.replace(/^\s*>\s?/, "") : rawLine;

    // A blank line ends the block it is in.
    if (!isQuote && line.trim() === "") {
      current = null;
      continue;
    }

    const kind = isQuote ? "quote" : "paragraph";
    if (!current || current.kind !== kind) {
      current = { kind, lines: [] };
      blocks.push(current);
    }
    current.lines.push(line);
  }

  return blocks.filter((block) => block.lines.some((line) => line.trim() !== ""));
}

export function quoteForReply(text: string, maxLength = 280): string {
  const trimmed = text.trim();
  const excerpt = trimmed.length > maxLength ? `${trimmed.slice(0, maxLength).trimEnd()}…` : trimmed;
  return `${excerpt
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => `> ${line.replace(/^\s*>\s?/, "")}`)
    .join("\n")}\n\n`;
}

// ---------------------------------------------------------------------------
// Comments that arrived since your last visit to a thread
// ---------------------------------------------------------------------------

const VISITS_KEY = "thinkphil-thread-visits";

function readVisits(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(VISITS_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function lastVisit(questionId: string): string | undefined {
  if (typeof window === "undefined") return undefined;
  return readVisits()[questionId];
}

export function recordVisit(questionId: string) {
  if (typeof window === "undefined") return;
  const visits = readVisits();
  visits[questionId] = new Date().toISOString();
  // Keep the newest 200 threads.
  const trimmed = Object.fromEntries(
    Object.entries(visits)
      .sort(([, a], [, b]) => b.localeCompare(a))
      .slice(0, 200)
  );
  window.localStorage.setItem(VISITS_KEY, JSON.stringify(trimmed));
}

// ---------------------------------------------------------------------------
// Inbox and changed minds
// ---------------------------------------------------------------------------

export interface ActivityItem {
  kind: "reply" | "delta";
  /** The reply, or for a Δ your own comment that earned it. */
  comment_id: string;
  question_id: string;
  question: string;
  rotation_position: number | null;
  actor_handle: string | null;
  actor_slug: string | null;
  excerpt: string;
  created_at: string;
}

export async function fetchMyActivity(limit = 50): Promise<ActivityItem[]> {
  const { data, error } = await supabase.rpc("my_activity", { p_limit: limit });
  if (error) throw error;
  return (data as ActivityItem[] | null) ?? [];
}

export interface ShiftCounts {
  moved: number;
  toward_agree: number;
  toward_disagree: number;
}

export async function fetchStanceShiftCounts(questionId: string): Promise<ShiftCounts> {
  const { data, error } = await supabase.rpc("stance_shift_counts", { p_question_id: questionId });
  if (error) throw error;
  const row = (data as ShiftCounts[] | null)?.[0];
  return {
    moved: Number(row?.moved ?? 0),
    toward_agree: Number(row?.toward_agree ?? 0),
    toward_disagree: Number(row?.toward_disagree ?? 0),
  };
}

export async function recordStanceShift(questionId: string, from: number, to: number): Promise<void> {
  const { error } = await supabase.rpc("record_stance_shift", {
    p_question_id: questionId,
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
}
