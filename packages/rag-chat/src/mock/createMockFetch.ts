import { answerSources, answerText, noAnswerSources, tokenize, type ScenarioName } from "./scenarios.js";

export type MockFetchOptions = {
  scenario: ScenarioName | ((question: string) => ScenarioName);
  /** Delay between tokens. Default 30. 0 makes every scenario (including "slow") instant. */
  tokenDelayMs?: number;
};

type Frame = { event: string; data: unknown; delay: number };

function frames(name: ScenarioName, tokenDelay: number): Frame[] {
  const searchDelay = tokenDelay * 10;
  const tokens = (text: string, delay = tokenDelay) => tokenize(text).map((t) => ({ event: "token", data: { text: t }, delay }));
  const sources = (list: unknown, delay = searchDelay) => ({ event: "sources", data: list, delay });
  switch (name) {
    case "answer":
      return [sources(answerSources), ...tokens(answerText), { event: "done", data: {}, delay: tokenDelay }];
    case "slow":
      return [
        sources(answerSources, tokenDelay === 0 ? 0 : 2000),
        ...tokens(answerText, tokenDelay === 0 ? 0 : 150),
        { event: "done", data: {}, delay: tokenDelay },
      ];
    case "no_answer":
      return [
        sources(noAnswerSources),
        { event: "no_answer", data: { reason: "None of the retrieved passages mention this." }, delay: searchDelay },
      ];
    case "error_retryable":
      return [
        sources(answerSources),
        ...tokens("Stop the press and lock out the drive, then"),
        { event: "error", data: { message: "The model timed out.", retryable: true, code: "timeout" }, delay: searchDelay },
      ];
    case "error_fatal":
      return [
        {
          event: "error",
          data: {
            message: "This question is outside what these manuals cover. Try asking about a specific part or procedure.",
            retryable: false,
          },
          delay: searchDelay,
        },
      ];
    case "cut_off":
      return [sources(answerSources), ...tokens("Stop the press and lock out the drive, then clean the anilox")];
    case "http_500":
      return [];
  }
}

const abortError = () => new DOMException("Aborted", "AbortError");

/**
 * A fake `fetch` that answers every request with a scripted Server-Sent Events stream,
 * so the real transport, parser and hook run end to end without a backend.
 */
export function createMockFetch(options: MockFetchOptions): typeof fetch {
  const tokenDelay = options.tokenDelayMs ?? 30;
  return async (_input: RequestInfo | URL, init?: RequestInit) => {
    const signal = init?.signal ?? undefined;
    if (signal?.aborted) throw abortError();
    let question = "";
    try {
      question = String(JSON.parse(String(init?.body ?? "{}")).question ?? "");
    } catch {
      // keep the empty question
    }
    const name = typeof options.scenario === "function" ? options.scenario(question) : options.scenario;
    if (name === "http_500") return new Response("Internal Server Error", { status: 500 });

    const script = frames(name, tokenDelay);
    const encoder = new TextEncoder();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const onAbort = () => {
          clearTimeout(timer);
          try {
            controller.error(abortError());
          } catch {
            // already closed
          }
        };
        signal?.addEventListener("abort", onAbort, { once: true });
        let i = 0;
        const next = () => {
          const frame = script[i++];
          if (!frame) {
            signal?.removeEventListener("abort", onAbort);
            controller.close();
            return;
          }
          timer = setTimeout(() => {
            controller.enqueue(encoder.encode(`event: ${frame.event}\ndata: ${JSON.stringify(frame.data)}\n\n`));
            next();
          }, frame.delay);
        };
        next();
      },
      cancel() {
        clearTimeout(timer);
      },
    });
    return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
  };
}
