import type { Chunk } from "../corpus/chunk.ts";

/** Turns text into a 384-number, unit-length gte-small vector. */
export type Embedder = (text: string) => Promise<number[]>;

/** A row of the `passages` table. */
export type PassageRow = {
  id: string;
  document_id: string;
  title: string;
  page: number;
  url: string;
  content: string;
  embedding: number[];
};

/** Embeds chunks one by one (the corpus is small) and shapes them as `passages` rows. */
export async function toRows(chunks: Chunk[], embed: Embedder, urlFor: (documentId: string) => string): Promise<PassageRow[]> {
  const rows: PassageRow[] = [];
  for (const chunk of chunks) {
    rows.push({
      id: chunk.id,
      document_id: chunk.documentId,
      title: chunk.title,
      page: chunk.page,
      url: urlFor(chunk.documentId),
      content: chunk.text,
      embedding: await embed(chunk.text),
    });
  }
  return rows;
}
