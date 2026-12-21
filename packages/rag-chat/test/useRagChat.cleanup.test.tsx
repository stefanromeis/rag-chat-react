import { act, render } from "@testing-library/react";
import * as React from "react";
const { Activity } = React as unknown as { Activity: React.FC<{ mode: "visible" | "hidden"; children: React.ReactNode }> };
import { useRagChat, type UseRagChatResult } from "../src/chat/useRagChat";
import type { AskRequest, AssistantMessage, RagEvent, Transport } from "../src/types";
import { controlledTransport } from "./controlledTransport";

describe("useRagChat effect cleanup", () => {
  it.skipIf(!("Activity" in React))("a chat hidden mid-stream comes back stopped, not stuck streaming", async () => {
    const ctl = controlledTransport();
    let chat!: UseRagChatResult;
    function Chat() {
      chat = useRagChat({ transport: ctl.transport });
      return null;
    }
    const view = render(
      <Activity mode="visible">
        <Chat />
      </Activity>,
    );
    act(() => chat.ask("Q?"));
    await act(async () => ctl.push({ type: "token", text: "Part" }));
    view.rerender(
      <Activity mode="hidden">
        <Chat />
      </Activity>,
    );
    view.rerender(
      <Activity mode="visible">
        <Chat />
      </Activity>,
    );
    await act(async () => {});
    expect(ctl.calls[0]!.signal.aborted).toBe(true);
    expect(chat.status).toBe("idle");
    expect(chat.messages.at(-1)).toMatchObject({ status: "stopped", content: "Part" });
    act(() => chat.ask("Again"));
    expect(ctl.calls).toHaveLength(2);
  });
});

describe("useRagChat after a terminal event", () => {
  it("accepts a new question even while the old stream is still closing", async () => {
    const calls: AskRequest[] = [];
    let releaseFirst!: () => void;
    const transport: Transport = (request) => {
      calls.push(request);
      const first = calls.length === 1;
      return (async function* (): AsyncGenerator<RagEvent> {
        try {
          yield { type: "token", text: "A" };
          yield { type: "done" };
          await new Promise(() => {}); // a stream that stays open after done
        } finally {
          if (first) await new Promise<void>((resolve) => (releaseFirst = resolve)); // slow cleanup
        }
      })();
    };
    let chat!: UseRagChatResult;
    function Chat() {
      chat = useRagChat({ transport });
      return null;
    }
    render(<Chat />);
    act(() => chat.ask("Q1"));
    await act(async () => {});
    expect((chat.messages.at(-1) as AssistantMessage).status).toBe("done");
    act(() => chat.ask("Q2"));
    expect(calls.map((c) => c.question)).toEqual(["Q1", "Q2"]);
    releaseFirst?.();
  });
});
