import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRagChat } from "../src/chat/useRagChat";
import { RagChatProvider } from "../src/components/context";
import { RagChat } from "../src/components/RagChat";
import { Suggestions } from "../src/components/Suggestions";
import { controlledTransport } from "./controlledTransport";

const documents = [
  { title: "Maintenance Guide FX-8", pages: 120 },
  { title: "Safety Manual FX-8", pages: 1 },
];
const suggestions = ["How do I clean the anilox roller?", "Which gloves do I need?", "Q3", "Q4", "Q5"];

describe("EmptyState", () => {
  it("shows heading, intro, document chips and up to 4 suggestions", () => {
    render(<RagChat transport={controlledTransport().transport} documents={documents} suggestions={suggestions} />);
    expect(screen.getByRole("heading", { name: "Ask about your documents" })).toBeTruthy();
    expect(screen.getByText("Answers cite their sources. You'll be told when the documents don't cover it.")).toBeTruthy();
    const docs = screen.getByRole("list", { name: "Your documents" });
    expect(within(docs).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Maintenance Guide FX-8120 pages",
      "Safety Manual FX-81 page",
    ]);
    const tries = screen.getByRole("list", { name: "Try asking" });
    expect(within(tries).getAllByRole("button")).toHaveLength(4);
  });

  it("works without documents or suggestions", () => {
    render(<RagChat transport={controlledTransport().transport} />);
    expect(screen.getByRole("heading", { name: "Ask about your documents" })).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Your documents" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Try asking" })).toBeNull();
  });

  it("clicking a suggestion asks it", async () => {
    const ctl = controlledTransport();
    render(<RagChat transport={ctl.transport} suggestions={suggestions} />);
    await userEvent.click(screen.getByRole("button", { name: suggestions[1] }));
    expect(ctl.calls[0]!.request.question).toBe(suggestions[1]);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Question" }));
  });

  it("custom emptyState replaces the default", () => {
    render(<RagChat transport={controlledTransport().transport} emptyState={<p>Custom welcome</p>} />);
    expect(screen.getByText("Custom welcome")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Ask about your documents" })).toBeNull();
  });

  it("is hidden once there are messages", async () => {
    render(<RagChat transport={controlledTransport().transport} suggestions={suggestions} />);
    await userEvent.click(screen.getByRole("button", { name: suggestions[0] }));
    expect(screen.queryByRole("heading", { name: "Ask about your documents" })).toBeNull();
  });

  it("Suggestions works inside a custom layout with RagChatProvider", async () => {
    const ctl = controlledTransport();
    function Custom() {
      const chat = useRagChat({ transport: ctl.transport });
      return (
        <RagChatProvider chat={chat}>
          <Suggestions items={["Custom Q"]} />
        </RagChatProvider>
      );
    }
    render(<Custom />);
    await userEvent.click(screen.getByRole("button", { name: "Custom Q" }));
    expect(ctl.calls[0]!.request.question).toBe("Custom Q");
  });
});
