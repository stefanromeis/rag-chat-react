/** The only shape of LLM the backend knows. Providers live behind it (see gemini.ts). */
export type LlmMessage = { role: "user" | "assistant"; content: string };
export type LlmRequest = { system: string; messages: LlmMessage[] };

export interface Llm {
  /** Yields the answer text as it arrives. Rejects with LlmBusyError or LlmFailedError. */
  stream(request: LlmRequest, signal: AbortSignal): AsyncIterable<string>;
}

/** The provider is over quota or rate-limiting us; trying again later can work. */
export class LlmBusyError extends Error {
  constructor(message = "The model provider is busy", options?: ErrorOptions) {
    super(message, options);
    this.name = "LlmBusyError";
  }
}

/** Any other provider failure. */
export class LlmFailedError extends Error {
  constructor(message = "The model provider failed", options?: ErrorOptions) {
    super(message, options);
    this.name = "LlmFailedError";
  }
}
