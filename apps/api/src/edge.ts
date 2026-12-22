// Supabase Edge Function entry (Deno). Everything else in src/ is plain TypeScript tested on Node.
import { createClient } from "@supabase/supabase-js";
import { createApp } from "./app.ts";
import { createSupabaseCache } from "./cache.ts";
import { createGeminiLlm } from "./llm/gemini.ts";
import { createSupabaseQuota } from "./quota.ts";
import { createSupabaseStore } from "./retrieve.ts";

// Globals of the Supabase Edge Runtime (typed here so the Node typecheck covers this file too).
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Response | Promise<Response>): void };
declare const Supabase: { ai: { Session: new (model: "gte-small") => { run(input: string, options: { mean_pool: boolean; normalize: boolean }): Promise<number[]> } } };

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
}

const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const session = new Supabase.ai.Session("gte-small");

const app = createApp({
  embed: (text) => session.run(text, { mean_pool: true, normalize: true }),
  store: createSupabaseStore(db),
  llm: createGeminiLlm({ apiKey: Deno.env.get("GEMINI_API_KEY") ?? "", model: env("LLM_MODEL") }),
  cache: createSupabaseCache(db),
  quota: createSupabaseQuota(db),
  ipSalt: env("IP_SALT"),
  allowedOrigins: (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((o) => o.trim()).filter(Boolean),
});

// Supabase routes /functions/v1/ask to this function with the path /ask.
Deno.serve((request) => app.fetch(request));
