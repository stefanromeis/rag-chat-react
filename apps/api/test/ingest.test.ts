import { toRows } from "../src/embed/embedder.ts";
import type { Chunk } from "../src/corpus/chunk.ts";

describe("toRows", () => {
  it("maps chunks to rows", async () => {
    const chunks: Chunk[] = [
      { id: "d-p1-1", documentId: "d", title: "Doc", page: 1, text: "One." },
      { id: "d-p2-1", documentId: "d", title: "Doc", page: 2, text: "Two." },
    ];
    const rows = await toRows(chunks, async () => Array(384).fill(0.05), (id) => `https://x/${id}.md`);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ id: "d-p2-1", document_id: "d", title: "Doc", page: 2, content: "Two.", url: "https://x/d.md" });
    expect(rows[0]!.embedding).toHaveLength(384);
  });
});
