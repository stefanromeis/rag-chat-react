import { createFetchTransport, decodeEvent, parseSse, type RagEvent } from "@stefanromeis/rag-chat/core";
import { createApp, cacheKey, type AnswerCache, type Deps, type Quota } from "../src/app.ts";
import { fakeLlm } from "../src/llm/fake.ts";
import { LlmBusyError, type Llm } from "../src/llm/llm.ts";
import type { Passage, Store } from "../src/retrieve.ts";

const passages: Passage[] = [
  { id: "m-p3-2", documentId: "fx8-maintenance", title: "Maintenance Guide FX-8", page: 3, text: "Use only a brass or nylon brush, never steel. Rinse with water.", score: 0.93 },
  { id: "s-p4-1", documentId: "fx8-safety", title: "Safety Manual FX-8", page: 4, text: "Wear nitrile gloves when cleaning.", score: 0.88 },
];

function memoryCache(): AnswerCache & { store: Map<string, RagEvent[]>; puts: number } {
  const store = new Map<string, RagEvent[]>();
  return {
    store,
    puts: 0,
    async get(key) {
      return store.get(key) ?? null;
    },
    async put(key, events) {
      this.puts++;
      store.set(key, events);
    },
  };
}

function countingQuota(limits: Record<string, number> = {}): Quota & { calls: string[] } {
  const used = new Map<string, number>();
  const calls: string[] = [];
  return {
    calls,
    async take(key, limit) {
      calls.push(key);
      const max = Math.min(limit, limits[key.startsWith("ip:") ? "ip" : key] ?? Infinity);
      const n = used.get(key) ?? 0;
      if (n >= max) return false;
      used.set(key, n + 1);
      return true;
    },
  };
}

function setup(overrides: Partial<Deps> & { scores?: number[] } = {}) {
  const store: Store = {
    match: async () => passages.map((p, i) => ({ ...p, score: overrides.scores?.[i] ?? p.score })),
  };
  const deps: Deps = {
    embed: async () => Array(384).fill(0),
    store,
    llm: fakeLlm(["Use a brass or nylon brush [1]. ", "Wear gloves [2]."]),
    cache: memoryCache(),
    quota: countingQuota(),
    ipSalt: "salt",
    allowedOrigins: ["https://demo.example"],
    minScore: 0.86,
    replayDelayMs: 0,
    ...overrides,
  };
  return { app: createApp(deps), deps };
}

const ask = (app: ReturnType<typeof createApp>, body: unknown, init: RequestInit = {}) =>
  app.request("http://api.test/ask", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7, 10.0.0.1", ...(init.headers ?? {}) },
    body: JSON.stringify(body),
    ...(init.signal ? { signal: init.signal } : {}),
  });

async function readEvents(response: Response): Promise<RagEvent[]> {
  const events: RagEvent[] = [];
  for await (const frame of parseSse(response.body!)) {
    const event = decodeEvent(frame);
    if (event) events.push(event);
  }
  return events;
}

const types = (events: RagEvent[]) => events.map((e) => e.type);
const question = (q: string, history: { role: "user" | "assistant"; content: string }[] = []) => ({ question: q, history });

describe("POST /ask", () => {
  it("answers with sources, tokens, highlighted sources, done", async () => {
    const { app } = setup();
    const events = await readEvents(await ask(app, question("How do I clean the anilox roller?")));
    const t = types(events);
    expect(t[0]).toBe("sources");
    expect(t.slice(-2)).toEqual(["sources", "done"]);
    expect(t.filter((x) => x === "token").length).toBeGreaterThan(0);
    const text = events.flatMap((e) => (e.type === "token" ? [e.text] : [])).join("");
    expect(text).toBe("Use a brass or nylon brush [1]. Wear gloves [2].");
    const final = events[events.length - 2] as Extract<RagEvent, { type: "sources" }>;
    expect(final.sources[0]!.highlights).toEqual([[0, "Use only a brass or nylon brush, never steel.".length]]);
  });

  it("gives sources and no_answer without calling the model on a low match", async () => {
    const llm = fakeLlm(["never"]);
    const { app } = setup({ llm, scores: [0.7, 0.6] });
    const events = await readEvents(await ask(app, question("What's the capital of France?")));
    expect(types(events)).toEqual(["sources", "no_answer", "done"]);
    expect(events[1]).toEqual({ type: "no_answer", reason: "None of the passages found are close enough to this question." });
    expect(llm.calls).toHaveLength(0);
  });

  it("turns the model's NO_ANSWER into no_answer", async () => {
    const { app } = setup({ llm: fakeLlm(["NO_", "ANSWER"]) });
    const events = await readEvents(await ask(app, question("How do I calibrate the register sensor?")));
    expect(types(events)).toEqual(["sources", "no_answer", "done"]);
  });

  it("replays a cached answer without taking quota", async () => {
    const cache = memoryCache();
    const quota = countingQuota();
    const { app } = setup({ cache, quota });
    const first = await readEvents(await ask(app, question("How do I clean the anilox roller?")));
    expect(cache.puts).toBe(1);
    const callsAfterFirst = quota.calls.length;
    const llm = fakeLlm(["should not run"]);
    const { app: app2 } = setup({ cache, quota, llm });
    const second = await readEvents(await ask(app2, question("  how do I clean the ANILOX roller ")));
    expect(second.map((e) => e.type)).toEqual(first.map((e) => e.type));
    expect(llm.calls).toHaveLength(0);
    expect(quota.calls.length).toBe(callsAfterFirst);
  });

  it("skips the cache for a follow-up with history", async () => {
    const cache = memoryCache();
    const { app } = setup({ cache });
    await readEvents(await ask(app, question("How do I clean the anilox roller?")));
    const llm = fakeLlm(["Again [1]."]);
    const { app: app2 } = setup({ cache, llm });
    await readEvents(await ask(app2, question("How do I clean the anilox roller?", [{ role: "user", content: "Hi" }, { role: "assistant", content: "Hello" }])));
    expect(llm.calls).toHaveLength(1);
    expect(cache.puts).toBe(1);
  });

  it("gives a rate_limited error over the visitor limit", async () => {
    const { app } = setup({ quota: countingQuota({ ip: 0 }) });
    const events = await readEvents(await ask(app, question("How do I clean the anilox roller?")));
    expect(events).toEqual([
      {
        type: "error",
        kind: "server",
        message: "The live demo has reached its limit for now. Try one of the suggested questions, or come back later.",
        retryable: false,
        code: "rate_limited",
      },
    ]);
  });

  it("gives a retryable busy error when the provider is busy", async () => {
    const { app } = setup({ llm: fakeLlm(new LlmBusyError()) });
    const events = await readEvents(await ask(app, question("How do I clean the anilox roller?")));
    expect(events[events.length - 1]).toMatchObject({ type: "error", retryable: true, code: "busy", message: "The live demo is busy right now. Please try again in a minute." });
  });

  it("gives a retryable server error on other failures and caches nothing", async () => {
    const cache = memoryCache();
    const { app } = setup({ cache, llm: fakeLlm(new Error("boom")) });
    const events = await readEvents(await ask(app, question("How do I clean the anilox roller?")));
    expect(events[events.length - 1]).toMatchObject({ type: "error", retryable: true, code: "server" });
    expect(cache.puts).toBe(0);
  });

  it("aborts the model and caches nothing when the visitor leaves mid-answer", async () => {
    const cache = memoryCache();
    let seenSignal: AbortSignal | undefined;
    const llm: Llm = {
      async *stream(_request, signal) {
        seenSignal = signal;
        yield "First part [1]. ";
        await new Promise((resolve) => setTimeout(resolve, 50));
        if (!signal.aborted) yield "Second part [2].";
      },
    };
    const { app } = setup({ cache, llm });
    const controller = new AbortController();
    const response = await ask(app, question("How do I clean the anilox roller?"), { signal: controller.signal });
    const reader = response.body!.getReader();
    await reader.read();
    controller.abort();
    await reader.cancel().catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(seenSignal?.aborted).toBe(true);
    expect(cache.puts).toBe(0);
  });

  it("rejects an empty question with 400", async () => {
    const { app } = setup();
    expect((await ask(app, question("   "))).status).toBe(400);
  });

  it("rejects a 501-character question with 400", async () => {
    const { app } = setup();
    expect((await ask(app, question("x".repeat(501)))).status).toBe(400);
  });

  it("rejects malformed history with 400", async () => {
    const { app } = setup();
    expect((await ask(app, { question: "Q", history: [{ role: "system", content: "x" }] })).status).toBe(400);
  });

  it("echoes an allowed origin and omits others", async () => {
    const { app } = setup();
    const allowed = await ask(app, question("How do I clean the anilox roller?"), { headers: { origin: "https://demo.example" } });
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://demo.example");
    const local = await app.request("http://api.test/ask", { method: "OPTIONS", headers: { origin: "http://localhost:5173" } });
    expect(local.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");
    const other = await ask(app, question("How do I clean the anilox roller?"), { headers: { origin: "https://evil.example" } });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("is read by the package's own transport", async () => {
    const { app } = setup();
    const transport = createFetchTransport({
      endpoint: "http://api.test/ask",
      fetch: async (url, init) => app.request(String(url), init),
    });
    const events: RagEvent[] = [];
    for await (const e of transport({ question: "How do I clean the anilox roller?", history: [] }, new AbortController().signal)) events.push(e);
    expect(types(events)[0]).toBe("sources");
    expect(types(events).slice(-2)).toEqual(["sources", "done"]);
  });
});

describe("cacheKey", () => {
  it("normalises case, spaces and end punctuation", () => {
    expect(cacheKey("  How do I   clean the Anilox roller? ")).toBe("how do i clean the anilox roller");
    expect(cacheKey("What is FX-CL2.")).toBe("what is fx-cl2");
  });
});

describe("POST /ask hardening (final review)", () => {
  it("counts visitors by the gateway's cf-connecting-ip, not a client-sent x-forwarded-for", async () => {
    const quota = countingQuota();
    const { app } = setup({ quota });
    await readEvents(await ask(app, question("Q one"), { headers: { "cf-connecting-ip": "198.51.100.1", "x-forwarded-for": "1.1.1.1" } }));
    await readEvents(await ask(app, question("Q two"), { headers: { "cf-connecting-ip": "198.51.100.1", "x-forwarded-for": "2.2.2.2" } }));
    await readEvents(await ask(app, question("Q three"), { headers: { "cf-connecting-ip": "198.51.100.2", "x-forwarded-for": "2.2.2.2" } }));
    const visitors = quota.calls.filter((k) => k.startsWith("ip:"));
    expect(visitors[0]).toBe(visitors[1]);
    expect(visitors[2]).not.toBe(visitors[0]);
  });

  it("refuses a foreign Origin with 403 before taking quota or calling the model", async () => {
    const quota = countingQuota();
    const llm = fakeLlm(["x"]);
    const { app } = setup({ quota, llm });
    const response = await ask(app, question("How do I clean the anilox roller?"), { headers: { origin: "https://evil.example" } });
    expect(response.status).toBe(403);
    expect(quota.calls).toEqual([]);
    expect(llm.calls).toHaveLength(0);
  });

  it("still answers the allowed origin and callers without an Origin", async () => {
    const { app } = setup();
    const allowed = await ask(app, question("Q a"), { headers: { origin: "https://demo.example" } });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://demo.example");
    expect((await ask(app, question("Q b"))).status).toBe(200);
  });

  it("refuses a body that is not sent as application/json with 415", async () => {
    const quota = countingQuota();
    const { app } = setup({ quota });
    const response = await ask(app, question("How do I clean the anilox roller?"), { headers: { "content-type": "text/plain" } });
    expect(response.status).toBe(415);
    expect(quota.calls).toEqual([]);
  });

  it("does not cache a no_answer written by the model", async () => {
    const cache = memoryCache();
    const { app } = setup({ cache, llm: fakeLlm(["NO_ANSWER"]) });
    const events = await readEvents(await ask(app, question("How do I calibrate the register sensor?")));
    expect(types(events)).toEqual(["sources", "no_answer", "done"]);
    expect(cache.puts).toBe(0);
  });

  it("keeps cached answers apart per cacheVersion", async () => {
    const cache = memoryCache();
    const { app } = setup({ cache, cacheVersion: "v1" });
    await readEvents(await ask(app, question("How do I clean the anilox roller?")));
    const llm = fakeLlm(["New [1]."]);
    const { app: next } = setup({ cache, llm, cacheVersion: "v2" });
    await readEvents(await ask(next, question("How do I clean the anilox roller?")));
    expect(llm.calls).toHaveLength(1);
  });
});
