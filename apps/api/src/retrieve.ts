import type { SupabaseClient } from "@supabase/supabase-js";
import type { Source } from "@stefanromeis/rag-chat/core";
import type { Embedder } from "./embed/embedder.ts";

/** A retrieved passage with its similarity to the question (0–1, higher is closer). */
export type Passage = { id: string; documentId: string; title: string; page: number; url?: string; text: string; score: number };

export type Store = { match(embedding: number[], count: number): Promise<Passage[]> };

/**
 * Below this best-match similarity the documents are taken not to answer the question, and the
 * model is not asked. Set from `pnpm --filter api calibrate` (see test/fixtures/scores.json).
 */
export const MIN_SCORE = 0.86;

type MatchRow = { id: string; document_id: string; title: string; page: number; url: string | null; content: string; similarity: number };

export function createSupabaseStore(client: SupabaseClient): Store {
  return {
    async match(embedding, count) {
      const { data, error } = await client.rpc("match_passages", { query_embedding: JSON.stringify(embedding), match_count: count });
      if (error) throw new Error(`match_passages failed: ${error.message}`);
      return (data as MatchRow[]).map((row) => ({
        id: row.id,
        documentId: row.document_id,
        title: row.title,
        page: row.page,
        ...(row.url ? { url: row.url } : {}),
        text: row.content,
        score: row.similarity,
      }));
    },
  };
}

export async function retrieve(
  question: string,
  deps: { embed: Embedder; store: Store },
  options: { count?: number; minScore?: number } = {},
): Promise<{ passages: Passage[]; grounded: boolean }> {
  const embedding = await deps.embed(question);
  const passages = (await deps.store.match(embedding, options.count ?? 5)).sort((a, b) => b.score - a.score);
  const best = passages[0]?.score ?? 0;
  return { passages, grounded: passages.length > 0 && best >= (options.minScore ?? MIN_SCORE) };
}

/** Passages in the wire format of spec section 7, in the same order (citations point at positions). */
export function toSources(passages: Passage[]): Source[] {
  return passages.map((p) => ({
    id: p.id,
    documentId: p.documentId,
    title: p.title,
    page: p.page,
    ...(p.url ? { url: p.url } : {}),
    passage: p.text,
    score: Math.min(1, Math.max(0, p.score)),
  }));
}
