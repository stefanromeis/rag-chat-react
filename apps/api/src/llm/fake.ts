import type { Llm, LlmRequest } from "./llm.ts";

/** A scripted Llm for tests: yields the chunks, or throws the error. Records each request and signal. */
export function fakeLlm(script: string[] | Error): Llm & { calls: { request: LlmRequest; signal: AbortSignal }[] } {
  const calls: { request: LlmRequest; signal: AbortSignal }[] = [];
  return {
    calls,
    async *stream(request, signal) {
      calls.push({ request, signal });
      if (script instanceof Error) throw script;
      for (const chunk of script) {
        if (signal.aborted) return;
        yield chunk;
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
  };
}
