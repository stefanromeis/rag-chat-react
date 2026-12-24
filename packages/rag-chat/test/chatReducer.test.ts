import { buildHistory, chatReducer, initialChatState } from "../src/chat/chatReducer";
import { getPhase } from "../src/chat/selectors";
import type { AssistantMessage, ChatAction, ChatMessage, ChatState, RagEvent, Source } from "../src/types";

const sources: Source[] = [
  { id: "s1", title: "Guide", passage: "Wipe the roller." },
  { id: "s2", title: "Safety", passage: "Wear gloves." },
];

const ask = (state = initialChatState, question = "Q?", n = 1): ChatState =>
  chatReducer(state, { type: "ask", userId: `u${n}`, assistantId: `a${n}`, question });

const events = (state: ChatState, list: RagEvent[], assistantId = "a1"): ChatState =>
  list.reduce((s, event) => chatReducer(s, { type: "event", assistantId, event }), state);

const last = (state: ChatState) => state.messages[state.messages.length - 1] as AssistantMessage;

describe("chatReducer", () => {
  it("ask adds the question and a streaming answer", () => {
    const asked = ask();
    expect(asked.status).toBe("streaming");
    expect(asked.messages).toEqual([
      { id: "u1", role: "user", content: "Q?" },
      { id: "a1", role: "assistant", content: "", sources: [], status: "streaming" },
    ]);
  });

  it("stores sources and appends tokens", () => {
    const s = events(ask(), [{ type: "sources", sources }, { type: "token", text: "Hel" }, { type: "token", text: "lo [1]" }]);
    expect(last(s).content).toBe("Hello [1]");
    expect(last(s).sources).toEqual(sources);
    expect(s.status).toBe("streaming");
  });

  it("a second sources event replaces sources and keeps the text", () => {
    const highlighted: Source[] = [{ ...sources[0]!, highlights: [[0, 4]] }, sources[1]!];
    const state = events(ask(), [
      { type: "sources", sources },
      { type: "token", text: "Hi" },
      { type: "sources", sources: highlighted },
    ]);
    expect(last(state).content).toBe("Hi");
    expect(last(state).sources[0]!.highlights).toEqual([[0, 4]]);
  });

  it("done → status done, chat idle", () => {
    const s = events(ask(), [{ type: "token", text: "A" }, { type: "done" }]);
    expect(last(s).status).toBe("done");
    expect(s.status).toBe("idle");
  });

  it("no_answer → status no_answer with reason, keeps the checked sources, chat idle", () => {
    const s = events(ask(), [{ type: "sources", sources }, { type: "no_answer", reason: "Not covered" }]);
    expect(last(s)).toMatchObject({ status: "no_answer", noAnswerReason: "Not covered", sources });
    expect(s.status).toBe("idle");
  });

  it("error → status error with kind/message/retryable/code, keeps partial content", () => {
    const s = events(ask(), [
      { type: "token", text: "Partial" },
      { type: "error", kind: "server", message: "The model timed out.", retryable: true, code: "timeout" },
    ]);
    expect(last(s)).toMatchObject({
      status: "error",
      content: "Partial",
      error: { kind: "server", message: "The model timed out.", retryable: true, code: "timeout" },
    });
    expect(s.status).toBe("idle");
  });

  it("stop → status stopped, keeps partial content, chat idle", () => {
    const s = chatReducer(events(ask(), [{ type: "token", text: "Part" }]), { type: "stop", assistantId: "a1" });
    expect(last(s)).toMatchObject({ status: "stopped", content: "Part" });
    expect(last(s).error).toBeUndefined();
    expect(s.status).toBe("idle");
  });

  it("end without a terminal event → cut-off error", () => {
    const s = chatReducer(events(ask(), [{ type: "token", text: "Part" }]), { type: "end", assistantId: "a1" });
    expect(last(s)).toMatchObject({
      status: "error",
      content: "Part",
      error: { kind: "cut_off", message: "The answer was cut off.", retryable: true },
    });
    expect(s.status).toBe("idle");
  });

  it("end after a terminal event changes nothing", () => {
    const done = events(ask(), [{ type: "token", text: "A" }, { type: "done" }]);
    expect(chatReducer(done, { type: "end", assistantId: "a1" })).toBe(done);
    const stopped = chatReducer(ask(), { type: "stop", assistantId: "a1" });
    expect(chatReducer(stopped, { type: "end", assistantId: "a1" })).toBe(stopped);
  });

  it("ignores events for an assistant message that is no longer streaming", () => {
    const done = events(ask(), [{ type: "token", text: "A" }, { type: "done" }]);
    expect(events(done, [{ type: "token", text: "late" }])).toBe(done);
    const stopped = chatReducer(ask(), { type: "stop", assistantId: "a1" });
    expect(events(stopped, [{ type: "token", text: "late" }])).toBe(stopped);
  });

  it("ignores events for an unknown message id", () => {
    const s = ask();
    expect(events(s, [{ type: "token", text: "x" }], "nope")).toBe(s);
  });

  it("retry removes the last user+assistant pair", () => {
    const first = events(ask(), [{ type: "token", text: "A1" }, { type: "done" }]);
    const second = events(ask(first, "Q2", 2), [{ type: "error", kind: "server", message: "x", retryable: true }], "a2");
    const retried = chatReducer(second, { type: "retry" });
    expect(retried.messages.map((m) => m.id)).toEqual(["u1", "a1"]);
    expect(retried.status).toBe("idle");
  });

  it("retry does nothing while streaming", () => {
    const s = ask();
    expect(chatReducer(s, { type: "retry" } as ChatAction)).toBe(s);
  });
});

describe("buildHistory", () => {
  const user = (id: string, content: string): ChatMessage => ({ id, role: "user", content });
  const answer = (id: string, content: string, status: AssistantMessage["status"]): ChatMessage => ({
    id,
    role: "assistant",
    content,
    sources: [],
    status,
  });

  it("keeps question/answer pairs whose answer is done or stopped, so turns alternate", () => {
    const messages = [
      user("u1", "Q1"), answer("a1", "A1", "done"),
      user("u2", "Q2"), answer("a2", "partial", "error"),
      user("u3", "Q3"), answer("a3", "", "no_answer"),
      user("u4", "Q4"), answer("a4", "A4 part", "stopped"),
      user("u5", "Q5"), answer("a5", "", "stopped"),
    ];
    expect(buildHistory(messages, 10)).toEqual([
      { role: "user", content: "Q1" }, { role: "assistant", content: "A1" },
      { role: "user", content: "Q4" }, { role: "assistant", content: "A4 part" },
    ]);
  });

  it("caps at max and starts with a user turn", () => {
    const messages = [user("u1", "Q1"), answer("a1", "A1", "done"), user("u2", "Q2"), answer("a2", "A2", "done")];
    expect(buildHistory(messages, 3)).toEqual([{ role: "user", content: "Q2" }, { role: "assistant", content: "A2" }]);
    expect(buildHistory(messages, 0)).toEqual([]);
  });
});

describe("getPhase", () => {
  it("searching → writing → done", () => {
    let s = ask();
    expect(getPhase(last(s))).toBe("searching");
    s = events(s, [{ type: "sources", sources }]);
    expect(getPhase(last(s))).toBe("writing");
    s = events(s, [{ type: "token", text: "A" }]);
    expect(getPhase(last(s))).toBe("writing");
    s = events(s, [{ type: "done" }]);
    expect(getPhase(last(s))).toBe("done");
  });

  it("returns the status for finished answers", () => {
    const s = chatReducer(ask(), { type: "stop", assistantId: "a1" });
    expect(getPhase(last(s))).toBe("stopped");
  });
});
