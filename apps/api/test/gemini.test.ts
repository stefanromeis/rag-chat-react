import { createGeminiLlm } from "../src/llm/gemini.ts";
import { LlmBusyError, LlmFailedError } from "../src/llm/llm.ts";

const request = { system: "sys", messages: [{ role: "user" as const, content: "Hi" }, { role: "assistant" as const, content: "Yo" }, { role: "user" as const, content: "Q" }] };

async function drain(it: AsyncIterable<string>) {
  const out: string[] = [];
  for await (const t of it) out.push(t);
  return out;
}

describe("createGeminiLlm", () => {
  it("maps roles, system and signal, and yields text", async () => {
    let seen: unknown;
    const llm = createGeminiLlm({
      apiKey: "k",
      model: "m",
      generateContentStream: async (params) => {
        seen = params;
        return (async function* () {
          yield { text: "A" };
          yield { text: undefined };
          yield { text: "B" };
        })();
      },
    });
    const signal = new AbortController().signal;
    expect(await drain(llm.stream(request, signal))).toEqual(["A", "B"]);
    expect(seen).toMatchObject({
      model: "m",
      contents: [
        { role: "user", parts: [{ text: "Hi" }] },
        { role: "model", parts: [{ text: "Yo" }] },
        { role: "user", parts: [{ text: "Q" }] },
      ],
      config: { systemInstruction: "sys", abortSignal: signal },
    });
  });

  it("maps 429 to LlmBusyError", async () => {
    const llm = createGeminiLlm({
      apiKey: "k",
      model: "m",
      generateContentStream: async () => {
        throw Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 429 });
      },
    });
    await expect(drain(llm.stream(request, new AbortController().signal))).rejects.toBeInstanceOf(LlmBusyError);
  });

  it("retries once on 503 before any text, then streams", async () => {
    let calls = 0;
    const llm = createGeminiLlm({
      apiKey: "k",
      model: "m",
      retryDelayMs: 0,
      generateContentStream: async () => {
        calls++;
        if (calls === 1) throw Object.assign(new Error("UNAVAILABLE"), { status: 503 });
        return (async function* () {
          yield { text: "OK" };
        })();
      },
    });
    expect(await drain(llm.stream(request, new AbortController().signal))).toEqual(["OK"]);
    expect(calls).toBe(2);
  });

  it("maps a 503 that persists to LlmBusyError", async () => {
    const llm = createGeminiLlm({
      apiKey: "k",
      model: "m",
      retryDelayMs: 0,
      generateContentStream: async () => {
        throw Object.assign(new Error("UNAVAILABLE"), { status: 503 });
      },
    });
    await expect(drain(llm.stream(request, new AbortController().signal))).rejects.toBeInstanceOf(LlmBusyError);
  });

  it("maps other failures to LlmFailedError", async () => {
    const llm = createGeminiLlm({
      apiKey: "k",
      model: "m",
      generateContentStream: async () => {
        throw Object.assign(new Error("boom"), { status: 500 });
      },
    });
    await expect(drain(llm.stream(request, new AbortController().signal))).rejects.toBeInstanceOf(LlmFailedError);
  });
});
