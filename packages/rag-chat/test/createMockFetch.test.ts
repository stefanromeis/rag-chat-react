import { createMockFetch, scenarioNames } from "../src/mock";
import type { ScenarioName } from "../src/mock";
import { parseCitations, citedSources } from "../src/text/parseCitations";
import { createFetchTransport } from "../src/transport/fetchTransport";
import type { RagEvent, Source } from "../src/types";
import { collect } from "./helpers";

async function run(scenario: ScenarioName, signal = new AbortController().signal): Promise<RagEvent[]> {
  const transport = createFetchTransport({ endpoint: "/x", fetch: createMockFetch({ scenario, tokenDelayMs: 0 }) });
  return collect(transport({ question: "How do I clean the anilox roller?", history: [] }, signal));
}

const text = (events: RagEvent[]) => events.map((e) => (e.type === "token" ? e.text : "")).join("");
const sourcesOf = (events: RagEvent[]): Source[] => (events[0]?.type === "sources" ? events[0].sources : []);

describe("createMockFetch", () => {
  it("lists all scenarios", () => {
    expect(scenarioNames).toEqual(["answer", "no_answer", "error_retryable", "error_fatal", "http_500", "cut_off", "slow"]);
  });

  it("answer: sources first, tokens cite [1] twice and [3] once, then done", async () => {
    const events = await run("answer");
    expect(events[0]?.type).toBe("sources");
    expect(sourcesOf(events)).toHaveLength(3);
    expect(events.at(-1)).toEqual({ type: "done" });
    expect(events.slice(1, -1).every((e) => e.type === "token")).toBe(true);
    expect(citedSources(parseCitations(text(events), 3))).toEqual([
      { sourceIndex: 0, count: 2 },
      { sourceIndex: 2, count: 1 },
    ]);
  });

  it("answer: sources come from 2 documents and carry scores", async () => {
    const sources = sourcesOf(await run("answer"));
    expect(new Set(sources.map((s) => s.documentId)).size).toBe(2);
    expect(sources.every((s) => typeof s.score === "number")).toBe(true);
  });

  it("answer: source 1 has two highlights and each slice is the intended text despite the emoji", async () => {
    const [first] = sourcesOf(await run("answer"));
    expect(first!.passage).toContain("🛑");
    expect(first!.highlights).toHaveLength(2);
    const slices = first!.highlights!.map(([s, e]) => first!.passage.slice(s, e));
    expect(slices).toEqual([
      "Use a soft brass or nylon brush with the approved cleaning fluid.",
      "Never use a steel brush: it scores the ceramic surface and ruins the cell structure.",
    ]);
    expect(first!.passage.indexOf("🛑")).toBeLessThan(first!.highlights![0]![0]);
  });

  it("no_answer ends with no_answer and all sources score ≤ 0.35", async () => {
    const events = await run("no_answer");
    expect(events.at(-1)).toEqual({ type: "no_answer", reason: "None of the retrieved passages mention this." });
    const sources = sourcesOf(events);
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.every((s) => (s.score ?? 1) <= 0.35)).toBe(true);
  });

  it("error_retryable ends with a retryable error", async () => {
    const events = await run("error_retryable");
    expect(text(events).length).toBeGreaterThan(0);
    expect(events.at(-1)).toEqual({
      type: "error",
      kind: "server",
      message: "The model timed out.",
      retryable: true,
      code: "timeout",
    });
  });

  it("error_fatal is a non-retryable error with user-facing text", async () => {
    expect(await run("error_fatal")).toEqual([
      {
        type: "error",
        kind: "server",
        message: "This question is outside what these manuals cover. Try asking about a specific part or procedure.",
        retryable: false,
      },
    ]);
  });

  it("http_500 yields error 'Request failed (500)' retryable", async () => {
    expect(await run("http_500")).toEqual([
      { type: "error", kind: "http", message: "Request failed (500)", retryable: true, code: "500" },
    ]);
  });

  it("cut_off ends without a terminal event", async () => {
    const events = await run("cut_off");
    expect(events[0]?.type).toBe("sources");
    expect(events.at(-1)?.type).toBe("token");
  });

  it("slow reaches done", async () => {
    expect((await run("slow")).at(-1)).toEqual({ type: "done" });
  });

  it("every highlight range lies inside its passage", async () => {
    for (const name of scenarioNames) {
      for (const source of sourcesOf(await run(name))) {
        for (const [s, e] of source.highlights ?? []) {
          expect(s).toBeGreaterThanOrEqual(0);
          expect(e).toBeLessThanOrEqual(source.passage.length);
        }
      }
    }
  });

  it("scenario function receives the question", async () => {
    const seen: string[] = [];
    const fetchFn = createMockFetch({
      scenario: (q) => {
        seen.push(q);
        return "error_fatal";
      },
      tokenDelayMs: 0,
    });
    await collect(createFetchTransport({ endpoint: "/x", fetch: fetchFn })({ question: "Warranty?", history: [] }, new AbortController().signal));
    expect(seen).toEqual(["Warranty?"]);
  });

  it("abort stops the stream", async () => {
    const controller = new AbortController();
    const transport = createFetchTransport({ endpoint: "/x", fetch: createMockFetch({ scenario: "answer", tokenDelayMs: 20 }) });
    const events: RagEvent[] = [];
    const pending = (async () => {
      for await (const event of transport({ question: "Q", history: [] }, controller.signal)) {
        events.push(event);
        if (event.type === "token") controller.abort();
      }
    })();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(events.filter((e) => e.type === "token")).toHaveLength(1);
  });
});
