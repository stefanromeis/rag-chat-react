import { pipeline } from "@huggingface/transformers";
import type { Embedder } from "./embedder.ts";

/** gte-small on Node, the same weights the Edge Function's `Supabase.ai` session runs. Used for ingestion only. */
export async function createNodeEmbedder(): Promise<Embedder> {
  const extract = await pipeline("feature-extraction", "Supabase/gte-small");
  return async (text) => {
    const output = await extract(text, { pooling: "mean", normalize: true });
    return Array.from(output.data as Float32Array);
  };
}
