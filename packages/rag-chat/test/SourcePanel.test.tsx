import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RagChat } from "../src/components/RagChat";
import { answerSources, answerText } from "../src/mock/scenarios";
import type { Source } from "../src/types";
import { controlledTransport } from "./controlledTransport";

async function setup(sources: Source[] = answerSources, text = answerText) {
  const ctl = controlledTransport();
  const user = userEvent.setup();
  const view = render(<RagChat transport={ctl.transport} />);
  await user.type(screen.getByRole("textbox", { name: "Question" }), "Q?{Enter}");
  await act(async () => {
    ctl.push({ type: "sources", sources });
    ctl.push({ type: "token", text });
    ctl.push({ type: "done" });
  });
  const dialog = () => view.container.querySelector<HTMLDialogElement>("dialog.rc-panel")!;
  const openFirst = async () => {
    const cite = screen.getAllByRole("button", { name: "Source 1" })[0]!;
    await user.click(cite);
    return cite;
  };
  return { ctl, user, view, dialog, openFirst };
}

describe("SourcePanel", () => {
  it("opens as a modal dialog labelled by the source title and focuses the heading", async () => {
    const { dialog, openFirst } = await setup();
    expect(dialog().open).toBe(false);
    await openFirst();
    expect(dialog().open).toBe(true);
    const heading = within(dialog()).getByRole("heading", { name: "Maintenance Guide FX-8, rev. 4" });
    expect(dialog().getAttribute("aria-labelledby")).toBe(heading.id);
    expect(document.activeElement).toBe(heading);
    expect(dialog().textContent).toContain("p. 41");
  });

  it("highlights every range", async () => {
    const { dialog, openFirst } = await setup();
    await openFirst();
    const marks = [...dialog().querySelectorAll("mark")].map((m) => m.textContent);
    expect(marks).toEqual([
      "Use a soft brass or nylon brush with the approved cleaning fluid.",
      "Never use a steel brush: it scores the ceramic surface and ruins the cell structure.",
    ]);
    expect(dialog().querySelector(".rc-paper")!.textContent).toBe(answerSources[0]!.passage);
  });

  it("says when a source is cited twice", async () => {
    const { dialog, openFirst } = await setup();
    await openFirst();
    expect(within(dialog()).getByText("Cited twice in this answer")).toBeTruthy();
  });

  it("switches sources with the numbered buttons", async () => {
    const { user, dialog, openFirst } = await setup();
    await openFirst();
    const switcher = within(dialog()).getByRole("list", { name: "Sources" });
    expect(within(switcher).getAllByRole("button")).toHaveLength(3);
    expect(within(switcher).getByRole("button", { name: /^Source 1/ }).getAttribute("aria-current")).toBe("true");
    await user.click(within(switcher).getByRole("button", { name: /^Source 3/ }));
    expect(within(dialog()).getByRole("heading", { name: "Safety Manual FX-8" })).toBeTruthy();
    expect(within(switcher).getByRole("button", { name: /^Source 3/ }).getAttribute("aria-current")).toBe("true");
    expect(within(switcher).getByRole("button", { name: /^Source 1/ }).getAttribute("aria-current")).toBeNull();
    expect(within(dialog()).queryByText(/Cited twice/)).toBeNull();
  });

  it("shows Open page link only with a url", async () => {
    const { user, dialog, openFirst } = await setup();
    await openFirst();
    expect(within(dialog()).queryByRole("link")).toBeNull();
    await user.click(within(dialog()).getByRole("button", { name: /^Source 3/ }));
    const link = within(dialog()).getByRole("link", { name: /Open page 12/ });
    expect(link.getAttribute("href")).toBe(answerSources[2]!.url);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noreferrer");
  });

  it("Escape (the dialog's cancel event) closes and returns focus to the citation that opened it", async () => {
    const { dialog, openFirst } = await setup();
    const cite = await openFirst();
    act(() => {
      dialog().dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    expect(dialog().open).toBe(false);
    expect(document.activeElement).toBe(cite);
    expect(cite.getAttribute("aria-pressed")).toBe("false");
  });

  it("Close button closes and returns focus", async () => {
    const { user, dialog, openFirst } = await setup();
    const cite = await openFirst();
    await user.click(within(dialog()).getByRole("button", { name: "Close" }));
    expect(dialog().open).toBe(false);
    expect(document.activeElement).toBe(cite);
  });

  it("a click on the backdrop closes", async () => {
    const { dialog, openFirst } = await setup();
    await openFirst();
    fireEvent.click(dialog());
    expect(dialog().open).toBe(false);
  });

  it("swipe down on the handle closes, a short drag does not", async () => {
    const { dialog, openFirst } = await setup();
    await openFirst();
    const handle = dialog().querySelector(".rc-handle")!;
    fireEvent.pointerDown(handle, { clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 40, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientY: 40, pointerId: 1 });
    expect(dialog().open).toBe(true);
    fireEvent.pointerDown(handle, { clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 120, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientY: 120, pointerId: 1 });
    expect(dialog().open).toBe(false);
  });

  it("closes and focuses the input when its message disappears", async () => {
    const { user, dialog, openFirst } = await setup();
    await openFirst();
    await user.click(screen.getByRole("button", { name: "Ask again" }));
    expect(dialog().open).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Question" }));
  });

  it("keeps focus where the user put it while another answer streams", async () => {
    const { ctl, user, dialog, openFirst } = await setup();
    await user.type(screen.getByRole("textbox", { name: "Question" }), "Second{Enter}");
    await act(async () => ctl.push({ type: "token", text: "Streaming " }));
    await openFirst();
    const close = within(dialog()).getByRole("button", { name: "Close" });
    act(() => close.focus());
    await act(async () => {
      ctl.push({ type: "token", text: "more " });
      ctl.push({ type: "token", text: "words" });
    });
    expect(document.activeElement).toBe(close);
  });

  it("never renders a javascript: url as a link", async () => {
    const evil: Source[] = [{ id: "e", title: "Evil", passage: "x", page: 2, url: "javascript:alert(1)" }];
    const { user, dialog } = await setup(evil, "See [1].");
    await user.click(screen.getByRole("button", { name: "Source 1" }));
    expect(within(dialog()).queryByRole("link")).toBeNull();
  });

  it("renders 12 sources in the switcher without crashing and a source without page or url", async () => {
    const many: Source[] = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, title: `Doc ${i + 1}`, passage: `Passage ${i + 1}` }));
    const { user, dialog } = await setup(many, "See [12].");
    await user.click(screen.getByRole("button", { name: "Source 12" }));
    expect(within(dialog()).getAllByRole("button", { name: /^Source \d+/ })).toHaveLength(12);
    expect(within(dialog()).getByRole("heading", { name: "Doc 12" })).toBeTruthy();
    expect(dialog().textContent).not.toContain("p. ");
    expect(dialog().querySelectorAll("mark")).toHaveLength(0);
  });
});
