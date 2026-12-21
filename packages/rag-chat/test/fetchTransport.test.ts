import { createFetchTransport } from "../src/transport/fetchTransport";
import type { AskRequest, RagEvent } from "../src/types";
import { collect } from "./helpers";

const request: AskRequest = { question: "Q?", history: [{ role: "user", content: "Earlier" }] };

function sse(...frames: Array<[string, unknown]>): string {
  return frames.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join("");
}

function fakeFetch(response: Response | (() => Promise<Response>)) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return typeof response === "function" ? response() : response;
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const sseResponse = (body: string) => new Response(body, { headers: { "Content-Type": "text/event-stream" } });

async function run(fetchFn: typeof fetch, signal = new AbortController().signal): Promise<RagEvent[]> {
  return collect(createFetchTransport({ endpoint: "/api/ask", fetch: fetchFn })(request, signal));
}

describe("createFetchTransport", () => {
  it("POSTs the request as JSON with SSE accept header", async () => {
    const { fn, calls } = fakeFetch(sseResponse(sse(["done", {}])));
    const signal = new AbortController().signal;
    await collect(createFetchTransport({ endpoint: "/api/ask", fetch: fn, headers: { "X-Key": "k" } })(request, signal));
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0]!;
    expect(url).toBe("/api/ask");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual(request);
    expect(init.headers).toEqual({ "Content-Type": "application/json", Accept: "text/event-stream", "X-Key": "k" });
    expect(init.signal).toBe(signal);
  });

  it("yields decoded events in order", async () => {
    const { fn } = fakeFetch(
      sseResponse(sse(["sources", [{ id: "a", title: "T", passage: "P" }]], ["token", { text: "Hi" }], ["done", {}])),
    );
    expect(await run(fn)).toEqual([
      { type: "sources", sources: [{ id: "a", title: "T", passage: "P" }] },
      { type: "token", text: "Hi" },
      { type: "done" },
    ]);
  });

  it("skips unknown events", async () => {
    const { fn } = fakeFetch(sseResponse(sse(["ping", {}], ["done", {}])));
    expect(await run(fn)).toEqual([{ type: "done" }]);
  });

  it("turns a 502 HTML page into one retryable error event", async () => {
    const { fn } = fakeFetch(new Response("<html>Bad gateway</html>", { status: 502 }));
    expect(await run(fn)).toEqual([
      { type: "error", kind: "http", message: "Request failed (502)", retryable: true, code: "502" },
    ]);
  });

  it("turns a 400 into a non-retryable error event and a 429 into a retryable one", async () => {
    expect(await run(fakeFetch(new Response('{"error":"bad"}', { status: 400 })).fn)).toEqual([
      { type: "error", kind: "http", message: "Request failed (400)", retryable: false, code: "400" },
    ]);
    expect((await run(fakeFetch(new Response("", { status: 429 })).fn))[0]).toMatchObject({ retryable: true });
  });

  it("turns a 200 response that is not an event stream into a protocol error", async () => {
    const html = new Response("<!doctype html><html></html>", { status: 200, headers: { "Content-Type": "text/html" } });
    expect(await run(fakeFetch(html).fn)).toEqual([
      { type: "error", kind: "protocol", message: "Invalid response from server", retryable: false },
    ]);
  });

  it("accepts an event-stream content type with parameters", async () => {
    const res = new Response(sse(["done", {}]), { headers: { "Content-Type": "text/event-stream; charset=utf-8" } });
    expect(await run(fakeFetch(res).fn)).toEqual([{ type: "done" }]);
  });

  it("cancels the body of a non-OK response", async () => {
    let cancelled = false;
    const body = new ReadableStream({
      cancel() {
        cancelled = true;
      },
    });
    await run(fakeFetch(new Response(body, { status: 503 })).fn);
    expect(cancelled).toBe(true);
  });

  it("turns a network failure into a retryable error event", async () => {
    const { fn } = fakeFetch(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(await run(fn)).toEqual([{ type: "error", kind: "network", message: "Network error", retryable: true }]);
  });

  it("turns a malformed frame into a non-retryable error event and stops", async () => {
    const { fn } = fakeFetch(sseResponse('event: token\ndata: {oops\n\n' + sse(["token", { text: "late" }])));
    expect(await run(fn)).toEqual([
      { type: "error", kind: "protocol", message: "Invalid response from server", retryable: false },
    ]);
  });

  it("rethrows AbortError when the signal aborts", async () => {
    const controller = new AbortController();
    const fn = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal!.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      })) as unknown as typeof fetch;
    const pending = run(fn, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
});
