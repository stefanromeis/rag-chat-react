import { parseSse } from "../src/stream/parseSse";
import { collect, streamOf } from "./helpers";

describe("parseSse", () => {
  it("parses event and JSON data", async () => {
    expect(await collect(parseSse(streamOf('event: token\ndata: {"text":"Hi"}\n\n')))).toEqual([
      { event: "token", data: '{"text":"Hi"}' },
    ]);
  });

  it("handles a frame split across chunks mid-line", async () => {
    expect(await collect(parseSse(streamOf("event: tok", 'en\ndata: {"te', 'xt":"a"}\n', "\n")))).toEqual([
      { event: "token", data: '{"text":"a"}' },
    ]);
  });

  it("keeps a multi-byte character split across chunks intact", async () => {
    const bytes = new TextEncoder().encode('event: token\ndata: {"text":"Grüße"}\n\n');
    const cut = bytes.indexOf(0xc3) + 1; // inside "ü"
    const [frame] = await collect(parseSse(streamOf(bytes.slice(0, cut), bytes.slice(cut))));
    expect(JSON.parse(frame!.data).text).toBe("Grüße");
  });

  it("accepts CRLF line endings", async () => {
    expect(await collect(parseSse(streamOf("event: done\r\ndata: {}\r\n\r\n")))).toEqual([{ event: "done", data: "{}" }]);
  });

  it("accepts a CRLF split between chunks", async () => {
    expect(await collect(parseSse(streamOf("event: done\r", "\ndata: {}\r", "\n\r\n")))).toEqual([
      { event: "done", data: "{}" },
    ]);
  });

  it("joins multi-line data with \\n", async () => {
    expect(await collect(parseSse(streamOf("data: a\ndata: b\n\n")))).toEqual([{ event: "message", data: "a\nb" }]);
  });

  it("ignores comment lines and blank keep-alives", async () => {
    expect(await collect(parseSse(streamOf(": ping\n\n", '\n\nevent: token\ndata: {"text":"x"}\n\n')))).toEqual([
      { event: "token", data: '{"text":"x"}' },
    ]);
  });

  it("strips exactly one space after the colon", async () => {
    expect(await collect(parseSse(streamOf("data:  x\n\n")))).toEqual([{ event: "message", data: " x" }]);
  });

  it("drops an unterminated final frame", async () => {
    expect(await collect(parseSse(streamOf("event: done\ndata: {}")))).toEqual([]);
  });

  it("stops reading when the signal aborts", async () => {
    const controller = new AbortController();
    let cancelled = false;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(encoder.encode("data: 1\n\n"));
        c.enqueue(encoder.encode("data: 2\n\n"));
      },
      cancel() {
        cancelled = true;
      },
    });
    const frames: string[] = [];
    for await (const frame of parseSse(stream, controller.signal)) {
      frames.push(frame.data);
      controller.abort();
    }
    expect(frames).toEqual(["1"]);
    expect(cancelled).toBe(true);
  });
});
