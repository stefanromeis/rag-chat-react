import { Hono, type Context } from "hono";
import { streamSSE, type SSEStreamingApi } from "hono/streaming";
import type { HistoryItem, RagEvent } from "@stefanromeis/rag-chat/core";
import { citationStream } from "./answer/citationStream.ts";
import { findHighlights } from "./answer/highlights.ts";
import { buildPrompt } from "./answer/prompt.ts";
import { cacheKey, type AnswerCache } from "./cache.ts";
import type { Embedder } from "./embed/embedder.ts";
import { LlmBusyError, type Llm } from "./llm/llm.ts";
import type { Quota } from "./quota.ts";
import { retrieve, toSources, type Store } from "./retrieve.ts";

export { cacheKey, type AnswerCache } from "./cache.ts";
export type { Quota } from "./quota.ts";

export type Deps = {
  embed: Embedder;
  store: Store;
  llm: Llm;
  cache: AnswerCache;
  quota: Quota;
  ipSalt: string;
  allowedOrigins: string[];
  minScore?: number;
  replayDelayMs?: number;
  /** Prefix for cache keys; change it (e.g. a hash of prompt, model and cutoff) to retire old cached answers. */
  cacheVersion?: string;
};

const VISITOR_LIMIT = { limit: 10, windowSeconds: 60 * 60 };
const GLOBAL_LIMIT = { limit: 200, windowSeconds: 24 * 60 * 60 };
const MAX_QUESTION = 500;
const MAX_HISTORY_ITEMS = 20;

const MESSAGES = {
  lowMatch: "None of the passages found are close enough to this question.",
  rateLimited: "The live demo has reached its limit for now. Try one of the suggested questions, or come back later.",
  busy: "The live demo is busy right now. Please try again in a minute.",
  server: "Something went wrong while answering. Please try again.",
};

type Body = { question: string; history: HistoryItem[] };

function parseBody(raw: unknown): Body | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { question, history } = raw as Record<string, unknown>;
  if (typeof question !== "string") return null;
  const q = question.trim();
  if (q.length < 1 || q.length > MAX_QUESTION) return null;
  const h = history ?? [];
  if (!Array.isArray(h) || h.length > MAX_HISTORY_ITEMS) return null;
  for (const item of h) {
    if (typeof item !== "object" || item === null) return null;
    const { role, content } = item as Record<string, unknown>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
  }
  return { question: q, history: h as HistoryItem[] };
}

/** Encodes one event in the wire format of spec section 7 (what the package's decodeEvent reads). */
function toFrame(event: RagEvent): { event: string; data: string } {
  switch (event.type) {
    case "sources":
      return { event: "sources", data: JSON.stringify(event.sources) };
    case "token":
      return { event: "token", data: JSON.stringify({ text: event.text }) };
    case "no_answer":
      return { event: "no_answer", data: JSON.stringify(event.reason ? { reason: event.reason } : {}) };
    case "done":
      return { event: "done", data: JSON.stringify(event.usage ? { usage: event.usage } : {}) };
    case "error":
      return { event: "error", data: JSON.stringify({ message: event.message, retryable: event.retryable, ...(event.code ? { code: event.code } : {}) }) };
  }
}

const errorEvent = (message: string, retryable: boolean, code: string): RagEvent => ({ type: "error", kind: "server", message, retryable, code });

async function visitorKey(c: Context, salt: string): Promise<string> {
  // Supabase's gateway (Cloudflare) sets cf-connecting-ip and sb-forwarded-for itself; a client can't choose them.
  const ip = c.req.header("cf-connecting-ip") || c.req.header("sb-forwarded-for") || c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + salt));
  return "ip:" + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function allowOrigin(origin: string | undefined, allowed: string[]): string | null {
  if (!origin) return null;
  if (allowed.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin)) return origin;
  return null;
}

export function createApp(deps: Deps): Hono {
  const app = new Hono();
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  app.use("/ask", async (c, next) => {
    const sent = c.req.header("origin");
    const origin = allowOrigin(sent, deps.allowedOrigins);
    if (c.req.method === "OPTIONS") {
      const headers: Record<string, string> = { "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Access-Control-Max-Age": "86400", Vary: "Origin" };
      if (origin) headers["Access-Control-Allow-Origin"] = origin;
      return new Response(null, { status: 204, headers });
    }
    // Browsers on other sites still send "simple" requests; refuse them before any quota or model work.
    if (sent && !origin) return c.json({ error: "Origin not allowed." }, 403);
    await next();
    c.header("Vary", "Origin");
    if (origin) c.header("Access-Control-Allow-Origin", origin);
  });

  app.post("/ask", async (c) => {
    // Requiring JSON forces browsers to preflight, so the Origin check above always applies.
    if (!(c.req.header("content-type") ?? "").toLowerCase().startsWith("application/json")) {
      return c.json({ error: "Send the body as application/json." }, 415);
    }
    const body = parseBody(await c.req.json().catch(() => null));
    if (!body) return c.json({ error: "Send { question: 1–500 characters, history: [{ role, content }] }." }, 400);

    const controller = new AbortController();
    const requestSignal = c.req.raw.signal;
    if (requestSignal.aborted) controller.abort();
    requestSignal.addEventListener("abort", () => controller.abort(), { once: true });

    return streamSSE(c, async (stream: SSEStreamingApi) => {
      stream.onAbort(() => controller.abort());
      const send = async (event: RagEvent) => {
        if (!controller.signal.aborted) await stream.writeSSE(toFrame(event));
      };
      const firstQuestion = body.history.length === 0;
      const key = (deps.cacheVersion ? deps.cacheVersion + ":" : "") + cacheKey(body.question);

      try {
        if (firstQuestion) {
          const cached = await deps.cache.get(key);
          if (cached) {
            for (const event of cached) {
              await send(event);
              if (event.type === "token") await sleep(deps.replayDelayMs ?? 15);
            }
            return;
          }
        }

        const visitorOk = await deps.quota.take(await visitorKey(c, deps.ipSalt), VISITOR_LIMIT.limit, VISITOR_LIMIT.windowSeconds);
        const globalOk = visitorOk && (await deps.quota.take("global", GLOBAL_LIMIT.limit, GLOBAL_LIMIT.windowSeconds));
        if (!globalOk) return await send(errorEvent(MESSAGES.rateLimited, false, "rate_limited"));

        const { passages, grounded } = await retrieve(body.question, deps, { minScore: deps.minScore });
        const events: RagEvent[] = [];
        const emit = async (event: RagEvent) => {
          events.push(event);
          await send(event);
        };

        if (!grounded) {
          await emit({ type: "sources", sources: toSources(passages.slice(0, 3)) });
          await emit({ type: "no_answer", reason: MESSAGES.lowMatch });
          await emit({ type: "done" });
        } else {
          const sources = toSources(passages);
          await emit({ type: "sources", sources });
          let answer = "";
          let noAnswer = false;
          for await (const item of citationStream(deps.llm.stream(buildPrompt(body.question, body.history, passages), controller.signal), passages.length)) {
            if (controller.signal.aborted) break;
            if (item.type === "no_answer") {
              noAnswer = true;
              await emit({ type: "no_answer" });
              break;
            }
            answer += item.text;
            await emit({ type: "token", text: item.text });
          }
          if (controller.signal.aborted) return;
          if (!noAnswer) {
            const highlights = findHighlights(answer, passages);
            await emit({ type: "sources", sources: sources.map((s, i) => (highlights.has(i) ? { ...s, highlights: highlights.get(i) } : s)) });
          }
          await emit({ type: "done" });
        }

        // A model's NO_ANSWER can change with the prompt or the model, so only finished answers and low matches are kept.
        const modelSaidNo = grounded && events.some((e) => e.type === "no_answer");
        if (firstQuestion && !controller.signal.aborted && !modelSaidNo) await deps.cache.put(key, events);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("ask failed", error);
        await send(error instanceof LlmBusyError ? errorEvent(MESSAGES.busy, true, "busy") : errorEvent(MESSAGES.server, true, "server"));
      }
    });
  });

  return app;
}
