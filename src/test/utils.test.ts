import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("keeps ThinkPhil's font sizes next to colours", () => {
    expect(cn("display text-h4 leading-none text-ink")).toBe("display text-h4 leading-none text-ink");
    expect(cn("text-meta", "text-ink-2 group-hover:text-ink")).toBe("text-meta text-ink-2 group-hover:text-ink");
    expect(cn("display tabular", "text-h3 text-ink-2")).toBe("display tabular text-h3 text-ink-2");
  });

  it("lets a later size replace an earlier one", () => {
    expect(cn("display text-h4 text-ink", "text-h3")).toBe("display text-ink text-h3");
  });
});

import { formatNoteDate } from "@/lib/time";

describe("formatNoteDate", () => {
  it("writes a day key the way it is jotted in the margin", () => {
    expect(formatNoteDate("2026-12-16")).toBe("Wed, 16 Dec");
    expect(formatNoteDate("2027-01-01")).toBe("Fri, 1 Jan");
  });
});
