export type SseFrame = { event: string; data: string };

/**
 * Reads a Server-Sent Events byte stream and yields one frame per dispatched event.
 * Follows the WHATWG event-stream rules that matter here: any line ending (CRLF, CR, LF),
 * comment lines, multi-line `data:`, one optional space after the colon, and an
 * unterminated final frame being dropped.
 */
export async function* parseSse(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<SseFrame> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const onAbort = () => {
    reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  let buffer = "";
  let eventName = "";
  let dataLines: string[] = [];

  function* takeLines(final: boolean): Generator<SseFrame> {
    let start = 0;
    for (let i = 0; i < buffer.length; i++) {
      const ch = buffer[i];
      if (ch !== "\n" && ch !== "\r") continue;
      // A CR at the very end may be the first half of a CRLF split across chunks.
      if (ch === "\r" && i === buffer.length - 1 && !final) break;
      const line = buffer.slice(start, i);
      if (ch === "\r" && buffer[i + 1] === "\n") i++;
      start = i + 1;
      const frame = handleLine(line);
      if (frame) yield frame;
    }
    buffer = buffer.slice(start);
  }

  function handleLine(line: string): SseFrame | null {
    if (line === "") {
      if (dataLines.length === 0) {
        eventName = "";
        return null;
      }
      const frame = { event: eventName || "message", data: dataLines.join("\n") };
      eventName = "";
      dataLines = [];
      return frame;
    }
    if (line.startsWith(":")) return null;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") eventName = value;
    else if (field === "data") dataLines.push(value);
    return null;
  }

  try {
    while (!signal?.aborted) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        for (const frame of takeLines(true)) {
          if (signal?.aborted) return;
          yield frame;
        }
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      for (const frame of takeLines(false)) {
        if (signal?.aborted) return;
        yield frame;
      }
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
