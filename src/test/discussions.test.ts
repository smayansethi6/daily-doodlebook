import { describe, expect, it } from "vitest";
import {
  buildCommentTree,
  contestedScore,
  parseCommentBody,
  quoteForReply,
  wilsonScore,
  type ThreadComment,
} from "@/lib/discussions";
import { rankFor } from "@/lib/ranks";
import { formatRelative, previousDayKey } from "@/lib/time";
import { statementNumber } from "@/lib/format";

function comment(overrides: Partial<ThreadComment> & { id: string }): ThreadComment {
  return {
    parent_id: null,
    author_handle: "Wry Stoic",
    author_slug: "wry-stoic",
    author_karma: 0,
    body: "text",
    stance: null,
    status: "visible",
    depth: 0,
    ups: 0,
    downs: 0,
    deltas: 0,
    my_vote: null,
    my_delta: false,
    is_mine: false,
    created_at: "2026-12-16T08:00:00Z",
    edited_at: null,
    ...overrides,
  };
}

describe("buildCommentTree", () => {
  it("nests replies and counts readable descendants", () => {
    const tree = buildCommentTree(
      [
        comment({ id: "a" }),
        comment({ id: "b", parent_id: "a", depth: 1 }),
        comment({ id: "c", parent_id: "b", depth: 2 }),
        comment({ id: "d" }),
      ],
      "new"
    );
    const a = tree.find((node) => node.id === "a")!;
    expect(a.children.map((node) => node.id)).toEqual(["b"]);
    expect(a.replyCount).toBe(2);
    expect(a.children[0].children[0].id).toBe("c");
  });

  it("keeps a deleted comment only while it has readable replies", () => {
    const tree = buildCommentTree(
      [
        comment({ id: "gone-with-reply", body: null, status: "deleted" }),
        comment({ id: "reply", parent_id: "gone-with-reply", depth: 1 }),
        comment({ id: "gone-alone", body: null, status: "removed" }),
      ],
      "best"
    );
    expect(tree.map((node) => node.id)).toEqual(["gone-with-reply"]);
    expect(tree[0].replyCount).toBe(1);
  });

  it("sorts each level by the chosen order", () => {
    const rows = [
      comment({ id: "old-popular", ups: 40, downs: 5, created_at: "2026-12-16T01:00:00Z" }),
      comment({ id: "new-lucky", ups: 2, downs: 0, created_at: "2026-12-16T09:00:00Z" }),
      comment({ id: "mind-changer", ups: 3, downs: 1, deltas: 4, created_at: "2026-12-16T05:00:00Z" }),
    ];
    expect(buildCommentTree(rows, "best")[0].id).toBe("old-popular");
    expect(buildCommentTree(rows, "new")[0].id).toBe("new-lucky");
    expect(buildCommentTree(rows, "minds")[0].id).toBe("mind-changer");
  });
});

describe("scores", () => {
  it("ranks a large clear majority above a tiny unanimous one", () => {
    expect(wilsonScore(40, 5)).toBeGreaterThan(wilsonScore(2, 0));
    expect(wilsonScore(0, 0)).toBe(0);
  });

  it("calls evenly split, busy comments contested", () => {
    expect(contestedScore(20, 19)).toBeGreaterThan(contestedScore(30, 2));
    expect(contestedScore(5, 0)).toBe(0);
  });
});

describe("parseCommentBody", () => {
  it("splits paragraphs and quotes", () => {
    expect(parseCommentBody("> Offence is not harm.\n> Not always.\n\nBut incitement is.\nAnd so on.")).toEqual([
      { kind: "quote", lines: ["Offence is not harm.", "Not always."] },
      { kind: "paragraph", lines: ["But incitement is.", "And so on."] },
    ]);
  });

  it("ignores runs of blank lines", () => {
    expect(parseCommentBody("One.\n\n\n\nTwo.")).toEqual([
      { kind: "paragraph", lines: ["One."] },
      { kind: "paragraph", lines: ["Two."] },
    ]);
  });

  it("quotes a comment for a reply", () => {
    expect(quoteForReply("First line\n\nSecond line")).toBe("> First line\n> Second line\n\n");
  });
});

describe("ranks and labels", () => {
  it("gives the title for a karma total and progress to the next", () => {
    expect(rankFor(0).current.title).toBe("Novice");
    expect(rankFor(45).current.title).toBe("Interlocutor");
    expect(rankFor(80).progress).toBe(0.5);
    expect(rankFor(5000).next).toBeUndefined();
  });

  it("formats statement numbers, relative times and days", () => {
    expect(statementNumber(61)).toBe("No. 061");
    expect(statementNumber(null)).toBeNull();
    const now = new Date("2026-12-16T12:00:00Z");
    expect(formatRelative("2026-12-16T11:59:30Z", now)).toBe("just now");
    expect(formatRelative("2026-12-16T09:00:00Z", now)).toBe("3h");
    expect(formatRelative("2026-12-14T12:00:00Z", now)).toBe("2d");
    expect(previousDayKey("2026-01-01")).toBe("2025-12-31");
  });
});

describe("formatDuration", () => {
  it("reads as hours and minutes", async () => {
    const { formatDuration } = await import("@/lib/time");
    expect(formatDuration(12 * 3600_000 + 25 * 60_000 + 30_000)).toBe("12h 25m");
    expect(formatDuration(3 * 3600_000 + 4 * 60_000)).toBe("3h 04m");
    expect(formatDuration(9 * 60_000)).toBe("9m");
  });
});
