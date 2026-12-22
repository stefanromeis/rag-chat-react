import type { SupabaseClient } from "@supabase/supabase-js";
import type { RagEvent } from "@stefanromeis/rag-chat/core";

/** Finished answers to first questions (no history), replayed for repeat askers and the suggestions. */
export type AnswerCache = {
  get(key: string): Promise<RagEvent[] | null>;
  put(key: string, events: RagEvent[]): Promise<void>;
};

/** Lower-case, trimmed, inner whitespace collapsed, trailing `?`/`.` removed. */
export function cacheKey(question: string): string {
  return question.toLowerCase().trim().replace(/\s+/g, " ").replace(/[?.!\s]+$/, "");
}

export function createSupabaseCache(client: SupabaseClient): AnswerCache {
  return {
    async get(key) {
      const { data, error } = await client.from("answer_cache").select("events").eq("key", key).maybeSingle();
      if (error) throw new Error(`answer_cache read failed: ${error.message}`);
      return (data?.events as RagEvent[] | undefined) ?? null;
    },
    async put(key, events) {
      const { error } = await client.from("answer_cache").upsert({ key, events });
      if (error) throw new Error(`answer_cache write failed: ${error.message}`);
    },
  };
}
