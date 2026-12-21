import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RagChat } from "../src/components/RagChat";
import { answerSources, noAnswerSources } from "../src/mock/scenarios";
import type { RagEvent } from "../src/types";
import { controlledTransport } from "./controlledTransport";

async function setup(events: RagEvent[], question = "Q?") {
  const ctl = controlledTransport();
  const user = userEvent.setup();
  const view = render(<RagChat transport={ctl.transport} />);
  await user.type(screen.getByRole("textbox", { name: "Question" }), `${question}{Enter}`);
  await act(async () => events.forEach((e) => ctl.push(e)));
  return { ctl, user, view };
}

const answer = (text: string): RagEvent[] => [
  { type: "sources", sources: answerSources },
  { type: "token", text },
  { type: "done" },
];

describe("answer states", () => {
  it("done answer: chips list only cited sources; Copy writes formatForCopy", async () => {
    const { user } = await setup(answer("Brush it [1]. Gloves [3]. Again [1]."));
    const chips = screen.getByRole("list", { name: "Cited sources" });
    expect(within(chips).getAllByRole("button")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Copy" }));
    const copied = await navigator.clipboard.readText();
    expect(copied).toContain("Brush it [1].");
    expect(copied).toContain("Sources:\n[1] Maintenance Guide FX-8, rev. 4, p. 41");
    expect(await screen.findByText("Copied with source list")).toBeTruthy();
  });

  it("a chip opens its source", async () => {
    const { user } = await setup(answer("Gloves [3]."));
    await user.click(within(screen.getByRole("list", { name: "Cited sources" })).getByRole("button"));
    // SourcePanel arrives in Task 6; the hook state is visible through the chip's pressed state
    expect(within(screen.getByRole("list", { name: "Cited sources" })).getByRole("button").getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("Ask again re-asks", async () => {
    const { ctl, user } = await setup(answer("A [1]."));
    await user.click(screen.getByRole("button", { name: "Ask again" }));
    expect(ctl.calls).toHaveLength(2);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Question" }));
    expect(ctl.calls[1]!.request.question).toBe("Q?");
  });

  it("not found shows checked passages with low-match badges, and Edit question refills and focuses the input", async () => {
    const { user } = await setup([{ type: "sources", sources: noAnswerSources }, { type: "no_answer", reason: "Nothing on warranty." }], "Warranty?");
    expect(screen.getByRole("heading", { name: "Not found in your documents" })).toBeTruthy();
    expect(screen.getByText("Nothing on warranty.")).toBeTruthy();
    const checked = screen.getByRole("list", { name: "Passages checked" });
    expect(within(checked).getAllByRole("button")).toHaveLength(3);
    expect(within(checked).getAllByText("low match")).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "Edit question" }));
    const input = screen.getByRole("textbox", { name: "Question" });
    expect(input).toHaveProperty("value", "Warranty?");
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole("heading", { name: "Not found in your documents" })).toBeNull();
  });

  it("not found without sources hides the passages list", async () => {
    await setup([{ type: "no_answer" }]);
    expect(screen.queryByRole("list", { name: "Passages checked" })).toBeNull();
  });

  it("retryable error dims partial text and offers Try again", async () => {
    const { ctl, user, view } = await setup([
      { type: "token", text: "Partial" },
      { type: "error", kind: "server", message: "The model timed out.", retryable: true },
    ]);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Something went wrong");
    expect(alert.textContent).toContain("The model timed out.");
    expect(view.container.querySelector(".rc-answer-text.rc-dim")?.textContent).toBe("Partial");
    expect(screen.queryByRole("button", { name: "Edit question" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(ctl.calls).toHaveLength(2);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Question" }));
  });

  it("non-retryable error offers Edit question, not Try again", async () => {
    await setup([{ type: "error", kind: "server", message: "Outside these manuals.", retryable: false }]);
    expect(screen.getByRole("button", { name: "Edit question" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("stopped shows the stopped line and keeps the text", async () => {
    const { user } = await setup([{ type: "sources", sources: answerSources }, { type: "token", text: "Half [1]" }]);
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.getByText("You stopped this answer. The text above is incomplete.", { selector: "p" })).toBeTruthy();
    expect(screen.getByRole("article").textContent).toContain("Half");
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
  });

  it("only the last answer has action buttons", async () => {
    const { ctl, user } = await setup(answer("First [1]."));
    await user.type(screen.getByRole("textbox", { name: "Question" }), "Q2{Enter}");
    await act(async () => answer("Second [1].").forEach((e) => ctl.push(e)));
    await waitFor(() => expect(screen.getAllByRole("list", { name: "Cited sources" })).toHaveLength(2));
    expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Ask again" })).toHaveLength(1);
  });
});
