import type { SupabaseClient } from "@supabase/supabase-js";

/** Counts live answers per key and window; `take` returns false once the limit is reached. */
export type Quota = { take(key: string, limit: number, windowSeconds: number): Promise<boolean> };

export function createSupabaseQuota(client: SupabaseClient): Quota {
  return {
    async take(key, limit, windowSeconds) {
      const { data, error } = await client.rpc("take_quota", { p_key: key, p_limit: limit, p_window: `${windowSeconds} seconds` });
      if (error) throw new Error(`take_quota failed: ${error.message}`);
      return data === true;
    },
  };
}
