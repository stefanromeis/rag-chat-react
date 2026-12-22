import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";
import { LlmBusyError, LlmFailedError, type Llm } from "./llm.ts";

type StreamFn = (params: GenerateContentParameters) => Promise<AsyncIterable<{ text?: string | undefined }>>;

/** Gemini (free tier in the demo) behind the provider-neutral Llm interface. */
export function createGeminiLlm(options: { apiKey: string; model: string; generateContentStream?: StreamFn }): Llm {
  const generate: StreamFn =
    options.generateContentStream ??
    ((params) => {
      const ai = new GoogleGenAI({ apiKey: options.apiKey });
      return ai.models.generateContentStream(params);
    });

  return {
    async *stream(request, signal) {
      try {
        const chunks = await generate({
          model: options.model,
          contents: request.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
          config: { systemInstruction: request.system, abortSignal: signal },
        });
        for await (const chunk of chunks) {
          if (chunk.text) yield chunk.text;
        }
      } catch (error) {
        if (signal.aborted) throw error;
        const status = (error as { status?: unknown }).status;
        if (status === 429 || /RESOURCE_EXHAUSTED/.test(String((error as Error).message))) throw new LlmBusyError(undefined, { cause: error });
        throw new LlmFailedError(undefined, { cause: error });
      }
    },
  };
}
