import { buildPrompt } from "../src/answer/prompt.ts";
import type { Passage } from "../src/retrieve.ts";

const passage = (n: number): Passage => ({ id: `p${n}`, documentId: "d", title: `Doc ${n}`, page: n, text: `Text ${n}.`, score: 0.9 });

describe("buildPrompt", () => {
  it("numbers passages from 1 in order", () => {
    const { messages } = buildPrompt("How?", [], [passage(1), passage(2)]);
    const last = messages[messages.length - 1]!;
    expect(last.role).toBe("user");
    expect(last.content).toContain("[1] Doc 1, page 1\nText 1.");
    expect(last.content).toContain("[2] Doc 2, page 2\nText 2.");
    expect(last.content.indexOf("[1]")).toBeLessThan(last.content.indexOf("[2]"));
    expect(last.content.trimEnd().endsWith("Question: How?")).toBe(true);
  });

  it("trims history to the last 6 items and each to 2000 characters", () => {
    const history = Array.from({ length: 10 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: `m${i} ` + "x".repeat(3000) }));
    const { messages } = buildPrompt("Q", history, [passage(1)]);
    expect(messages).toHaveLength(7);
    expect(messages[0]!.content.startsWith("m4 ")).toBe(true);
    for (const m of messages.slice(0, 6)) expect(m.content.length).toBeLessThanOrEqual(2000);
  });

  it("starts with a user turn even when trimmed history starts with an answer", () => {
    const history = Array.from({ length: 7 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: `m${i}` }));
    const { messages } = buildPrompt("Q", history, [passage(1)]);
    expect(messages[0]!.role).toBe("user");
  });

  it("has the NO_ANSWER rule", () => {
    expect(buildPrompt("Q", [], [passage(1)]).system).toContain("reply with exactly NO_ANSWER");
  });
});
