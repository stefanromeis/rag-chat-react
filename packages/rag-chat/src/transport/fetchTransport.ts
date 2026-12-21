import { decodeEvent, ProtocolError } from "../stream/decodeEvent.js";
import { parseSse } from "../stream/parseSse.js";
import type { RagEvent, Transport } from "../types.js";

export type FetchTransportOptions = {
  endpoint: string;
  headers?: Record<string, string>;
  fetch?: typeof fetch;
};

const isAbort = (error: unknown) => error instanceof Error && error.name === "AbortError";

/** The default transport: POST JSON to `endpoint`, read the answer as Server-Sent Events. */
export function createFetchTransport(options: FetchTransportOptions): Transport {
  return async function* fetchTransport(request, signal): AsyncGenerator<RagEvent> {
    const doFetch = options.fetch ?? globalThis.fetch;
    let response: Response;
    try {
      response = await doFetch(options.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream", ...options.headers },
        body: JSON.stringify(request),
        signal,
      });
    } catch (error) {
      if (isAbort(error) || signal.aborted) throw error;
      yield { type: "error", kind: "network", message: "Network error", retryable: true };
      return;
    }

    if (!response.ok || !response.body) {
      const status = response.status;
      await response.body?.cancel().catch(() => {}); // release the connection now
      yield {
        type: "error",
        kind: "http",
        message: `Request failed (${status})`,
        retryable: status >= 500 || status === 429,
        code: String(status),
      };
      return;
    }

    const contentType = response.headers.get("Content-Type") ?? "";
    if (!contentType.toLowerCase().includes("text/event-stream")) {
      // e.g. a wrong endpoint answering with the app's index.html: not an answer that was cut off.
      await response.body.cancel().catch(() => {});
      yield { type: "error", kind: "protocol", message: "Invalid response from server", retryable: false };
      return;
    }

    try {
      for await (const frame of parseSse(response.body, signal)) {
        const event = decodeEvent(frame);
        if (event) yield event;
      }
    } catch (error) {
      if (error instanceof ProtocolError) {
        yield { type: "error", kind: "protocol", message: "Invalid response from server", retryable: false };
        return;
      }
      if (isAbort(error) || signal.aborted) throw error;
      yield { type: "error", kind: "network", message: "Network error", retryable: true };
      return;
    }
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  };
}
