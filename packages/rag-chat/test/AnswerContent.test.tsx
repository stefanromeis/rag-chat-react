import { render, screen } from "@testing-library/react";
import { AnswerContent } from "../src/components/AnswerContent";
import type { AssistantMessage } from "../src/types";

const message = (content: string): AssistantMessage => ({
  id: "a1",
  role: "assistant",
  status: "done",
  content,
  sources: [
    { id: "s1", title: "Guide", passage: "Wipe." },
    { id: "s2", title: "Safety", passage: "Gloves." },
  ],
});

describe("AnswerContent", () => {
  it("never injects HTML", () => {
    const { container } = render(<AnswerContent message={message("<img src=x onerror=alert(1)> <script>x</script> [1]")} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain("<img src=x onerror=alert(1)>");
  });

  it("renders citations as buttons named by source number", () => {
    render(<AnswerContent message={message("a [1] b [1] c [2]")} />);
    expect(screen.getAllByRole("button", { name: "Source 1" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Source 2" })).toHaveLength(1);
  });

  it("renders an ordered list", () => {
    render(<AnswerContent message={message("1. Stop [1]\n2. Brush")} />);
    const list = screen.getByRole("list");
    expect(list.tagName).toBe("OL");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("numbers an ordered list from its first item", () => {
    render(<AnswerContent message={message("3. Third\n4. Fourth")} />);
    expect(screen.getByRole("list").getAttribute("start")).toBe("3");
  });

  it("renders headings, strong, em, code and line breaks", () => {
    const { container } = render(<AnswerContent message={message("## Title\n**b** *i* `c`\nnext")} />);
    expect(screen.getByRole("heading", { level: 3, name: "Title" })).toBeTruthy();
    expect(container.querySelector("strong")?.textContent).toBe("b");
    expect(container.querySelector("em")?.textContent).toBe("i");
    expect(container.querySelector("code")?.textContent).toBe("c");
    expect(container.querySelector("br")).not.toBeNull();
  });
});
