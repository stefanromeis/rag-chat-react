import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RagChat } from "../src/components/RagChat";
import { answerSources } from "../src/mock/scenarios";
import { excerpt } from "../src/text/excerpt";
import { controlledTransport } from "./controlledTransport";

async function setup() {
  const ctl = controlledTransport();
  const user = vi.isFakeTimers() ? userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) }) : userEvent.setup();
  render(<RagChat transport={ctl.transport} />);
  await user.type(screen.getByRole("textbox", { name: "Question" }), "Q?{Enter}");
  await act(async () => {
    ctl.push({ type: "sources", sources: answerSources });
    ctl.push({ type: "token", text: "Brush it [1]. Gloves [3]. Again [1]." });
    ctl.push({ type: "done" });
  });
  const cites = () => screen.getAllByRole("button", { name: "Source 1" });
  const tooltipOf = (el: HTMLElement) => document.getElementById(el.getAttribute("aria-describedby")!)!;
  return { user, cites, tooltipOf };
}

const firstExcerpt = excerpt(answerSources[0]!, answerSources[0]!.highlights?.[0]);

describe("Citation", () => {
  afterEach(() => vi.useRealTimers());

  it("has an accessible name and describes itself with the preview", async () => {
    const { cites, tooltipOf } = await setup();
    expect(cites()).toHaveLength(2);
    const tip = tooltipOf(cites()[0]!);
    expect(tip.getAttribute("role")).toBe("tooltip");
    expect(tip.textContent).toContain(answerSources[0]!.title);
    expect(tip.textContent).toContain(firstExcerpt);
    expect(tip.hidden).toBe(true);
    expect(cites()[0]!.textContent).toBe("1");
  });

  it("shows the preview on keyboard focus and hides it on Escape", async () => {
    const { cites, tooltipOf } = await setup();
    const cite = cites()[0]!;
    act(() => cite.focus());
    expect(tooltipOf(cite).hidden).toBe(false);
    fireEvent.keyDown(cite, { key: "Escape" });
    expect(tooltipOf(cite).hidden).toBe(true);
    act(() => cite.blur());
    expect(tooltipOf(cite).hidden).toBe(true);
  });

  it("shows the preview after hovering 150ms", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { cites, tooltipOf } = await setup();
    const cite = cites()[0]!;
    fireEvent.pointerEnter(cite);
    act(() => vi.advanceTimersByTime(100));
    expect(tooltipOf(cite).hidden).toBe(true);
    act(() => vi.advanceTimersByTime(60));
    expect(tooltipOf(cite).hidden).toBe(false);
    fireEvent.pointerLeave(cite);
    fireEvent.pointerEnter(tooltipOf(cite));
    act(() => vi.advanceTimersByTime(300));
    expect(tooltipOf(cite).hidden).toBe(false); // the preview itself can be hovered (WCAG 1.4.13)
    fireEvent.pointerLeave(tooltipOf(cite));
    act(() => vi.advanceTimersByTime(300));
    expect(tooltipOf(cite).hidden).toBe(true);
  });

  it("click opens the source with its occurrence and marks only that citation pressed", async () => {
    const { user, cites } = await setup();
    await user.click(cites()[1]!);
    expect(cites()[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(cites()[0]!.getAttribute("aria-pressed")).toBe("false");
    expect(cites()[1]!.getAttribute("data-cite-key")).toMatch(/:0:1$/);
  });

  it("does not show the preview when focus comes from a click", async () => {
    const { user, cites, tooltipOf } = await setup();
    await user.click(cites()[0]!);
    expect(tooltipOf(cites()[0]!).hidden).toBe(true);
  });
});
