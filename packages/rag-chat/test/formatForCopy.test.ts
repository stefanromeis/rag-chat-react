import { formatForCopy } from "../src/text/formatForCopy";
import type { AssistantMessage } from "../src/types";

const msg = {
  id: "a1",
  role: "assistant",
  status: "done",
  content: "Use a soft brush [1]. Never steel [1][2].",
  sources: [
    { id: "s1", title: "Maintenance Guide FX-8", page: 41, passage: "…" },
    { id: "s2", title: "Safety Manual", url: "https://example.com/s", passage: "…" },
    { id: "s3", title: "Unused", passage: "…" },
  ],
} as AssistantMessage;

describe("formatForCopy", () => {
  it("keeps markers and appends the cited sources", () => {
    expect(formatForCopy(msg)).toBe(
      "Use a soft brush [1]. Never steel [1][2].\n\nSources:\n[1] Maintenance Guide FX-8, p. 41\n[2] Safety Manual, https://example.com/s",
    );
  });

  it("strips markers and the space before them", () => {
    expect(formatForCopy(msg, { citations: "strip" })).toBe("Use a soft brush. Never steel.");
  });

  it("has no source list when nothing is cited", () => {
    expect(formatForCopy({ ...msg, content: "No citations here." })).toBe("No citations here.");
  });

  it("numbers sources by their original position", () => {
    expect(formatForCopy({ ...msg, content: "Only [3]." })).toBe("Only [3].\n\nSources:\n[3] Unused");
  });
});
