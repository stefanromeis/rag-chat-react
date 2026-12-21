import type { AskRequest, RagEvent, Transport } from "../src/types";

export type ControlledCall = {
  request: AskRequest;
  signal: AbortSignal;
  push(event: RagEvent): void;
  end(): void;
  fail(error: unknown): void;
};

/** A transport whose events the test pushes by hand. Aborting rejects like fetch does. */
export function controlledTransport() {
  const calls: ControlledCall[] = [];
  const transport: Transport = (request, signal) => {
    const queue: RagEvent[] = [];
    let finished = false;
    let error: unknown = null;
    let wake: (() => void) | null = null;
    const poke = () => wake?.();
    const call: ControlledCall = {
      request,
      signal,
      push(event) {
        queue.push(event);
        poke();
      },
      end() {
        finished = true;
        poke();
      },
      fail(e) {
        error = e;
        poke();
      },
    };
    signal.addEventListener("abort", () => call.fail(new DOMException("Aborted", "AbortError")));
    calls.push(call);
    return (async function* () {
      for (;;) {
        if (queue.length > 0) {
          yield queue.shift()!;
          continue;
        }
        if (error) throw error;
        if (finished) return;
        await new Promise<void>((resolve) => (wake = resolve));
        wake = null;
      }
    })();
  };
  const current = () => calls[calls.length - 1]!;
  return {
    transport,
    calls,
    push: (event: RagEvent) => current().push(event),
    end: () => current().end(),
    fail: (error: unknown) => current().fail(error),
  };
}
