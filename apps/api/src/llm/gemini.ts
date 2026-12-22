import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";
import { LlmBusyError, LlmFailedError, type Llm } from "./llm.ts";

type StreamFn = (params: GenerateContentParameters) => Promise<AsyncIterable<{ text?: string | undefined }>>;

const statusOf = (error: unknown) => (error as { status?: unknown }).status;
/** Over quota (429) or overloaded (503): the free tier says "try again later". */
const isBusy = (error: unknown) =>
  statusOf(error) === 429 || statusOf(error) === 503 || /RESOURCE_EXHAUSTED|UNAVAILABLE/.test(String((error as Error)?.message));

/** Gemini (free tier in the demo) behind the provider-neutral Llm interface. */
export function createGeminiLlm(options: { apiKey: string; model: string; retryDelayMs?: number; generateContentStream?: StreamFn }): Llm {
  const generate: StreamFn =
    options.generateContentStream ??
    ((params) => {
      const ai = new GoogleGenAI({ apiKey: options.apiKey });
      return ai.models.generateContentStream(params);
    });

  return {
    async *stream(request, signal) {
      const params: GenerateContentParameters = {
        model: options.model,
        contents: request.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        config: { systemInstruction: request.system, abortSignal: signal },
      };
      let yielded = false;
      for (let attempt = 1; ; attempt++) {
        try {
          for await (const chunk of await generate(params)) {
            if (chunk.text) {
              yielded = true;
              yield chunk.text;
            }
          }
          return;
        } catch (error) {
          if (signal.aborted) throw error;
          // One quiet retry when the free tier is briefly overloaded and nothing has been shown yet.
          if (statusOf(error) === 503 && !yielded && attempt === 1) {
            await new Promise((resolve) => setTimeout(resolve, options.retryDelayMs ?? 1000));
            continue;
          }
          if (isBusy(error)) throw new LlmBusyError(undefined, { cause: error });
          throw new LlmFailedError(undefined, { cause: error });
        }
      }
    },
  };
}
