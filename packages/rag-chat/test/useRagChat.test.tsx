import { act, renderHook, waitFor } from "@testing-library/react";
import { useRagChat } from "../src/chat/useRagChat";
import type { AssistantMessage, Source } from "../src/types";
import { controlledTransport } from "./controlledTransport";

const sources: Source[] = [
  { id: "s1", title: "Guide", passage: "Wipe the roller." },
  { id: "s2", title: "Safety", passage: "Wear gloves." },
];

function setup() {
  const ctl = controlledTransport();
  const hook = renderHook(() => useRagChat({ transport: ctl.transport }));
  const lastAnswer = () => hook.result.current.messages.at(-1) as AssistantMessage;
  return { ctl, hook, result: hook.result, lastAnswer };
}

async function answer(ctl: ReturnType<typeof controlledTransport>, text: string) {
  await act(async () => {
    ctl.push({ type: "sources", sources });
    ctl.push({ type: "token", text });
    ctl.push({ type: "done" });
  });
}

describe("useRagChat", () => {
  it("streams an answer into messages", async () => {
    const { ctl, result, lastAnswer } = setup();
    act(() => result.current.ask("Q?"));
    expect(result.current.status).toBe("streaming");
    await act(async () => {
      ctl.push({ type: "sources", sources });
      ctl.push({ type: "token", text: "Wipe it " });
      ctl.push({ type: "token", text: "[1]." });
    });
    await waitFor(() => expect(lastAnswer().content).toBe("Wipe it [1]."));
    await act(async () => ctl.push({ type: "done" }));
    await waitFor(() => expect(result.current.status).toBe("idle"));
    expect(lastAnswer()).toMatchObject({ status: "done", sources, content: "Wipe it [1]." });
    expect(result.current.messages[0]).toMatchObject({ role: "user", content: "Q?" });
  });

  it("sends trimmed history with the question", async () => {
    const { ctl, result } = setup();
    act(() => result.current.ask("Q1"));
    await answer(ctl, "A1");
    await waitFor(() => expect(result.current.status).toBe("idle"));
    act(() => result.current.ask("Q2"));
    expect(ctl.calls[0]!.request).toEqual({ question: "Q1", history: [] });
    expect(ctl.calls[1]!.request).toEqual({
      question: "Q2",
      history: [{ role: "user", content: "Q1" }, { role: "assistant", content: "A1" }],
    });
  });

  it("ignores ask while streaming", () => {
    const { ctl, result } = setup();
    act(() => {
      result.current.ask("Q1");
      result.current.ask("Q2");
    });
    act(() => result.current.ask("Q3"));
    expect(ctl.calls).toHaveLength(1);
    expect(result.current.messages).toHaveLength(2);
  });

  it("ignores empty questions", () => {
    const { ctl, result } = setup();
    act(() => result.current.ask("   "));
    expect(ctl.calls).toHaveLength(0);
    expect(result.current.messages).toEqual([]);
  });

  it("stop aborts the signal and marks the message stopped", async () => {
    const { ctl, result, lastAnswer } = setup();
    act(() => result.current.ask("Q?"));
    await act(async () => ctl.push({ type: "token", text: "Part" }));
    await waitFor(() => expect(lastAnswer().content).toBe("Part"));
    act(() => result.current.stop());
    expect(ctl.calls[0]!.signal.aborted).toBe(true);
    await act(async () => {});
    expect(lastAnswer()).toMatchObject({ status: "stopped", content: "Part" });
    expect(lastAnswer().error).toBeUndefined();
    expect(result.current.status).toBe("idle");
  });

  it("can ask again right after stop", async () => {
    const { ctl, result } = setup();
    act(() => result.current.ask("Q1"));
    act(() => result.current.stop());
    act(() => result.current.ask("Q2"));
    expect(ctl.calls).toHaveLength(2);
    await act(async () => {});
    expect(result.current.messages.map((m) => m.role === "assistant" && m.status)).toEqual([false, "stopped", false, "streaming"]);
  });

  it("stream end without done becomes a cut-off error", async () => {
    const { ctl, result, lastAnswer } = setup();
    act(() => result.current.ask("Q?"));
    await act(async () => {
      ctl.push({ type: "token", text: "Part" });
      ctl.end();
    });
    await waitFor(() => expect(lastAnswer().status).toBe("error"));
    expect(lastAnswer()).toMatchObject({ content: "Part", error: { kind: "cut_off", retryable: true } });
  });

  it("transport throwing a non-abort error becomes a retryable error", async () => {
    const { ctl, result, lastAnswer } = setup();
    act(() => result.current.ask("Q?"));
    await act(async () => ctl.fail(new Error("boom")));
    await waitFor(() => expect(lastAnswer().status).toBe("error"));
    expect(lastAnswer().error).toEqual({ kind: "network", message: "Something went wrong", retryable: true });
    expect(result.current.status).toBe("idle");
  });

  it("retry re-asks the last question without duplicating it", async () => {
    const { ctl, result, lastAnswer } = setup();
    act(() => result.current.ask("Q1"));
    await answer(ctl, "A1");
    act(() => result.current.ask("Q2"));
    await act(async () => ctl.push({ type: "error", kind: "server", message: "x", retryable: true }));
    await waitFor(() => expect(lastAnswer().status).toBe("error"));
    act(() => result.current.retry());
    expect(result.current.messages.filter((m) => m.role === "user").map((m) => m.content)).toEqual(["Q1", "Q2"]);
    expect(lastAnswer().status).toBe("streaming");
    expect(ctl.calls[2]!.request).toEqual({
      question: "Q2",
      history: [{ role: "user", content: "Q1" }, { role: "assistant", content: "A1" }],
    });
  });

  it("editLast returns the question and removes the pair", async () => {
    const { ctl, result } = setup();
    act(() => result.current.ask("Q?"));
    let edited: string | null = "unset";
    act(() => {
      edited = result.current.editLast();
    });
    expect(edited).toBeNull();
    expect(result.current.messages).toHaveLength(2);
    await act(async () => ctl.push({ type: "no_answer" }));
    await waitFor(() => expect(result.current.status).toBe("idle"));
    act(() => {
      edited = result.current.editLast();
    });
    expect(edited).toBe("Q?");
    expect(result.current.messages).toEqual([]);
  });

  it("aborts on unmount without state-update warnings", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { ctl, hook, result } = setup();
    act(() => result.current.ask("Q?"));
    hook.unmount();
    expect(ctl.calls[0]!.signal.aborted).toBe(true);
    ctl.push({ type: "token", text: "late" });
    await new Promise((r) => setTimeout(r, 10));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("openSource / closeSource", async () => {
    const { ctl, result, lastAnswer } = setup();
    act(() => result.current.ask("Q?"));
    await answer(ctl, "A [2] [2]");
    const id = lastAnswer().id;
    act(() => result.current.openSource(id, 1, 1));
    expect(result.current.activeSource).toEqual({ messageId: id, index: 1, occurrence: 1, source: sources[1] });
    act(() => result.current.closeSource());
    expect(result.current.activeSource).toBeNull();
    act(() => result.current.openSource(id, 5));
    expect(result.current.activeSource).toBeNull();
    act(() => result.current.openSource("nope", 0));
    expect(result.current.activeSource).toBeNull();
  });

  it("activeSource closes when its message goes away", async () => {
    const { ctl, result, lastAnswer } = setup();
    act(() => result.current.ask("Q?"));
    await answer(ctl, "A [1]");
    act(() => result.current.openSource(lastAnswer().id, 0));
    expect(result.current.activeSource).not.toBeNull();
    act(() => result.current.retry());
    expect(result.current.activeSource).toBeNull();
    await answer(ctl, "B [1]");
    await waitFor(() => expect(result.current.status).toBe("idle"));
    act(() => result.current.openSource(lastAnswer().id, 0));
    expect(result.current.activeSource).not.toBeNull();
    act(() => {
      result.current.editLast();
    });
    expect(result.current.activeSource).toBeNull();
  });

  it("uses fetch transport when given an endpoint", async () => {
    const fetchSpy = vi.fn(
      async () => new Response("event: done\ndata: {}\n\n", { headers: { "Content-Type": "text/event-stream" } }),
    );
    const { result } = renderHook(() => useRagChat({ endpoint: "/api/ask", fetch: fetchSpy as unknown as typeof fetch }));
    act(() => result.current.ask("Q?"));
    await waitFor(() => expect(result.current.status).toBe("idle"));
    expect(fetchSpy).toHaveBeenCalledWith("/api/ask", expect.objectContaining({ method: "POST" }));
    expect((result.current.messages[1] as AssistantMessage).status).toBe("done");
  });

  it("throws a clear error without endpoint or transport", () => {
    const { result } = renderHook(() => useRagChat({}));
    expect(() => result.current.ask("Q?")).toThrow(/endpoint or a transport/);
  });

  it("gives every message a unique id", async () => {
    const { ctl, result } = setup();
    act(() => result.current.ask("Q1"));
    await answer(ctl, "A1");
    act(() => result.current.ask("Q2"));
    const ids = result.current.messages.map((m) => m.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  });
});
