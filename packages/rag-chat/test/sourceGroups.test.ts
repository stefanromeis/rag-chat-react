import { answerSources } from "../src/mock/scenarios";
import { citedChips, countPassagesAndDocuments } from "../src/text/sourceGroups";
import type { AssistantMessage } from "../src/types";

const msg = (content: string): AssistantMessage => ({ id: "a", role: "assistant", status: "done", content, sources: answerSources });

describe("sourceGroups", () => {
  it("counts passages and documents (by documentId, else title)", () => {
    expect(countPassagesAndDocuments(answerSources)).toEqual({ passages: 3, documents: 2 });
    expect(
      countPassagesAndDocuments([
        { id: "1", title: "A", passage: "x" },
        { id: "2", title: "A", passage: "y" },
      ]),
    ).toEqual({ passages: 2, documents: 1 });
  });

  it("lists cited chips in first-cited order with counts", () => {
    expect(citedChips(msg("a [3] b [1] c [3]")).map((c) => [c.n, c.count])).toEqual([
      [3, 2],
      [1, 1],
    ]);
    expect(citedChips(msg("a [3]"))[0]).toEqual({
      sourceIndex: 2,
      n: 3,
      title: "Safety Manual FX-8",
      page: 12,
      count: 1,
    });
  });
});
