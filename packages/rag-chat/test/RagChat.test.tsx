import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RagChat } from "../src/components/RagChat";
import { useRagChatContext } from "../src/components/context";
import { answerSources } from "../src/mock/scenarios";
import { controlledTransport } from "./controlledTransport";

function setup(props: Partial<React.ComponentProps<typeof RagChat>> = {}) {
  const ctl = controlledTransport();
  const user = userEvent.setup();
  const view = render(<RagChat transport={ctl.transport} {...props} />);
  const input = () => screen.getByRole("textbox", { name: "Question" });
  const status = () => view.container.querySelector<HTMLElement>(".rc-announcer")!;
  return { ctl, user, view, input, status };
}

describe("RagChat", () => {
  it("asks on Enter and clears the input", async () => {
    const { ctl, user, input } = setup();
    await user.type(input(), "Q?{Enter}");
    expect(ctl.calls[0]!.request.question).toBe("Q?");
    expect(input()).toHaveProperty("value", "");
    expect(screen.getByText("Q?")).toBeTruthy();
  });

  it("Shift+Enter inserts a newline", async () => {
    const { ctl, user, input } = setup();
    await user.type(input(), "a{Shift>}{Enter}{/Shift}b");
    expect(input()).toHaveProperty("value", "a\nb");
    expect(ctl.calls).toHaveLength(0);
  });

  it("shows Stop while streaming and stops", async () => {
    const { ctl, user, input } = setup();
    await user.type(input(), "Q?{Enter}");
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(ctl.calls[0]!.signal.aborted).toBe(true);
    expect(screen.getByRole("button", { name: "Ask" })).toBeTruthy();
  });

  it("keeps the input typeable while streaming", async () => {
    const { user, input } = setup();
    await user.type(input(), "Q?{Enter}");
    await user.type(input(), "next");
    expect(input()).toHaveProperty("value", "next");
  });

  it("does not announce tokens, announces the finished answer once", async () => {
    const { ctl, user, input, status } = setup();
    await user.type(input(), "Q?{Enter}");
    await act(async () => {
      ctl.push({ type: "sources", sources: answerSources });
      ctl.push({ type: "token", text: "Wipe it " });
    });
    expect(status().textContent).toBe("");
    await act(async () => {
      ctl.push({ type: "token", text: "[1]." });
      ctl.push({ type: "done" });
    });
    await waitFor(() => expect(status().textContent).toBe("Answer ready: Wipe it."));
    await user.type(input(), "Second{Enter}");
    await act(async () => ctl.push({ type: "token", text: "Streaming words" }));
    expect(status().textContent).not.toContain("Streaming words");
  });

  it("announces the answer as plain text, without markdown or citation markers", async () => {
    const { ctl, user, input, status } = setup();
    await user.type(input(), "Q?{Enter}");
    await act(async () => {
      ctl.push({ type: "sources", sources: answerSources });
      ctl.push({ type: "token", text: "**Never** use a steel brush [1], see `FX-8` [2].\n\n1. Stop\n2. Brush" });
      ctl.push({ type: "done" });
    });
    await waitFor(() =>
      expect(status().textContent).toBe("Answer ready: Never use a steel brush, see FX-8. Stop Brush"),
    );
  });

  it("announces not found and stopped", async () => {
    const { ctl, user, input, status } = setup();
    await user.type(input(), "Q1{Enter}");
    await act(async () => ctl.push({ type: "no_answer" }));
    await waitFor(() => expect(status().textContent).toBe("Not found in your documents"));
    await user.type(input(), "Q2{Enter}");
    await user.click(screen.getByRole("button", { name: "Stop" }));
    await waitFor(() => expect(status().textContent).toBe("You stopped this answer. The text above is incomplete."));
  });

  it("shows searching then writing status", async () => {
    const { ctl, user, input } = setup();
    await user.type(input(), "Q?{Enter}");
    expect(screen.getByText("Searching your documents…")).toBeTruthy();
    await act(async () => ctl.push({ type: "sources", sources: answerSources }));
    expect(screen.getByText("Writing from 3 passages in 2 documents")).toBeTruthy();
  });

  it("renders the conversation as a log", () => {
    setup();
    expect(screen.getByRole("log", { name: "Conversation" }).getAttribute("aria-live")).toBe("off");
  });

  it("sets data-theme and data-transparency", () => {
    const { view } = setup({ theme: "dark", transparency: "reduce" });
    const root = view.container.querySelector(".rc-root")!;
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(root.getAttribute("data-transparency")).toBe("reduce");
    view.rerender(<RagChat transport={controlledTransport().transport} />);
    expect(view.container.querySelector(".rc-root")!.getAttribute("data-theme")).toBe("system");
    expect(view.container.querySelector(".rc-root")!.getAttribute("data-transparency")).toBe("auto");
  });

  it("useRagChatContext outside a provider throws", () => {
    function Probe() {
      useRagChatContext();
      return null;
    }
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/inside <RagChat> or <RagChatProvider>/);
    spy.mockRestore();
  });
});
