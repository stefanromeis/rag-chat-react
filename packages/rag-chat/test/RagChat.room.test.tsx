import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RagChat } from "../src/components/RagChat";
import { answerSources } from "../src/mock/scenarios";
import { controlledTransport } from "./controlledTransport";

// The side panel is fixed to the viewport's right edge (440px + 16px). The chat makes room only
// when the panel would actually cover it and enough of the chat is left to read.
async function openPanelWith(rect: { left: number; width: number }, viewport: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: viewport });
  const ctl = controlledTransport();
  const { container } = render(<RagChat transport={ctl.transport} />);
  const root = container.querySelector<HTMLElement>(".rc-root")!;
  root.getBoundingClientRect = () => ({ left: rect.left, right: rect.left + rect.width, width: rect.width, top: 0, bottom: 800, height: 800, x: rect.left, y: 0, toJSON() {} }) as DOMRect;
  await userEvent.type(screen.getByRole("textbox", { name: "Question" }), "Q?{Enter}");
  await act(async () => {
    ctl.push({ type: "sources", sources: answerSources });
    ctl.push({ type: "token", text: "A [1]." });
    ctl.push({ type: "done" });
  });
  await userEvent.click(screen.getByRole("button", { name: "Source 1" }));
  return root;
}

describe("room for the side panel", () => {
  it("full-width chat makes room for the panel", async () => {
    const root = await openPanelWith({ left: 12, width: 1256 }, 1280);
    expect(root.style.paddingRight).toBe("444px"); // 1268 - (1280 - 456)
  });

  it("a chat in a narrow right-hand drawer is left alone", async () => {
    const root = await openPanelWith({ left: 1040, width: 400 }, 1440);
    expect(root.style.paddingRight).toBe("");
  });

  it("a chat in a left column the panel doesn't reach is left alone", async () => {
    const root = await openPanelWith({ left: 0, width: 600 }, 1440);
    expect(root.style.paddingRight).toBe("");
  });

  it("narrow screens use the bottom sheet and never pad", async () => {
    const root = await openPanelWith({ left: 0, width: 800 }, 800);
    expect(root.style.paddingRight).toBe("");
  });
});
