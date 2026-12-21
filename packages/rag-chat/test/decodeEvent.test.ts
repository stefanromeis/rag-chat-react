import { decodeEvent, ProtocolError } from "../src/stream/decodeEvent";

describe("decodeEvent", () => {
  it("decodes a token", () => {
    expect(decodeEvent({ event: "token", data: '{"text":"Hi [1]"}' })).toEqual({ type: "token", text: "Hi [1]" });
  });

  it("normalises a legacy single highlight to highlights", () => {
    expect(decodeEvent({ event: "sources", data: '[{"id":"a","title":"T","passage":"Pass","highlight":[0,1]}]' })).toEqual({
      type: "sources",
      sources: [{ id: "a", title: "T", passage: "Pass", highlights: [[0, 1]] }],
    });
  });

  it("keeps documentId, clamps score, sorts highlights", () => {
    expect(
      decodeEvent({
        event: "sources",
        data: '[{"id":"a","documentId":"d1","score":1.4,"title":"T","passage":"Pass","highlights":[[2,4],[0,1]]}]',
      }),
    ).toEqual({
      type: "sources",
      sources: [{ id: "a", documentId: "d1", score: 1, title: "T", passage: "Pass", highlights: [[0, 1], [2, 4]] }],
    });
  });

  it("drops optional fields of the wrong type and omits empty highlights", () => {
    expect(
      decodeEvent({
        event: "sources",
        data: '[{"id":"a","title":"T","passage":"P","page":"41","url":5,"documentId":3,"score":"high","highlights":[[5,9]]}]',
      }),
    ).toEqual({ type: "sources", sources: [{ id: "a", title: "T", passage: "P" }] });
  });

  it("keeps page and url", () => {
    expect(
      decodeEvent({ event: "sources", data: '[{"id":"a","title":"T","passage":"P","page":41,"url":"https://x"}]' }),
    ).toEqual({ type: "sources", sources: [{ id: "a", title: "T", passage: "P", page: 41, url: "https://x" }] });
  });

  it("decodes no_answer with and without reason", () => {
    expect(decodeEvent({ event: "no_answer", data: "{}" })).toEqual({ type: "no_answer" });
    expect(decodeEvent({ event: "no_answer", data: '{"reason":"nope"}' })).toEqual({ type: "no_answer", reason: "nope" });
  });

  it("decodes done", () => {
    expect(decodeEvent({ event: "done", data: "{}" })).toEqual({ type: "done" });
    expect(decodeEvent({ event: "done", data: '{"usage":{"tokens":12}}' })).toEqual({ type: "done", usage: { tokens: 12 } });
  });

  it("decodes a backend error as kind server", () => {
    expect(decodeEvent({ event: "error", data: '{"message":"x","retryable":true,"code":"timeout"}' })).toEqual({
      type: "error",
      kind: "server",
      message: "x",
      retryable: true,
      code: "timeout",
    });
  });

  it("returns null for unknown events", () => {
    expect(decodeEvent({ event: "ping", data: "{}" })).toBeNull();
  });

  it("throws ProtocolError for invalid JSON", () => {
    expect(() => decodeEvent({ event: "token", data: "{oops" })).toThrow(ProtocolError);
  });

  it("throws ProtocolError for a wrong shape", () => {
    expect(() => decodeEvent({ event: "token", data: '{"text":5}' })).toThrow(ProtocolError);
    expect(() => decodeEvent({ event: "sources", data: '{"id":"a"}' })).toThrow(ProtocolError);
    expect(() => decodeEvent({ event: "sources", data: '[{"id":"a","title":"T"}]' })).toThrow(ProtocolError);
    expect(() => decodeEvent({ event: "error", data: '{"message":"x"}' })).toThrow(ProtocolError);
  });
});
