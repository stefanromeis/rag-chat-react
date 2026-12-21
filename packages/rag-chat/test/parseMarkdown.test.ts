import { parseMarkdown } from "../src/text/parseMarkdown";

describe("parseMarkdown", () => {
  it("parses a paragraph with a citation", () => {
    expect(parseMarkdown("Wipe it [1].", 3)).toEqual([
      {
        type: "paragraph",
        children: [
          { type: "text", text: "Wipe it " },
          { type: "cite", n: 1, sourceIndex: 0, occurrence: 0 },
          { type: "text", text: "." },
        ],
      },
    ]);
  });

  it("parses an ordered list with citations numbered across items", () => {
    expect(parseMarkdown("1. Stop the press [1]\n2. Use a brush [1]", 3)).toEqual([
      {
        type: "list",
        ordered: true,
        items: [
          [{ type: "text", text: "Stop the press " }, { type: "cite", n: 1, sourceIndex: 0, occurrence: 0 }],
          [{ type: "text", text: "Use a brush " }, { type: "cite", n: 1, sourceIndex: 0, occurrence: 1 }],
        ],
      },
    ]);
  });

  it("parses an unordered list with - and *", () => {
    expect(parseMarkdown("- a\n* b", 3)).toEqual([
      { type: "list", ordered: false, items: [[{ type: "text", text: "a" }], [{ type: "text", text: "b" }]] },
    ]);
  });

  it("keeps citation markers inside inline code literal", () => {
    expect(parseMarkdown("Use `[1]` literally", 3)).toEqual([
      {
        type: "paragraph",
        children: [
          { type: "text", text: "Use " },
          { type: "code", text: "[1]" },
          { type: "text", text: " literally" },
        ],
      },
    ]);
  });

  it("parses strong and em", () => {
    expect(parseMarkdown("**Never** use steel [1]", 3)[0]).toMatchObject({
      children: [
        { type: "strong", children: [{ type: "text", text: "Never" }] },
        { type: "text", text: " use steel " },
        { type: "cite", n: 1 },
      ],
    });
    expect(parseMarkdown("an *em* and _em_", 3)[0]).toMatchObject({
      children: [
        { type: "text", text: "an " },
        { type: "em", children: [{ type: "text", text: "em" }] },
        { type: "text", text: " and " },
        { type: "em", children: [{ type: "text", text: "em" }] },
      ],
    });
  });

  it("keeps unmatched markers literal", () => {
    expect(parseMarkdown("a ** b", 3)).toEqual([{ type: "paragraph", children: [{ type: "text", text: "a ** b" }] }]);
    expect(parseMarkdown("price * 2", 3)).toEqual([{ type: "paragraph", children: [{ type: "text", text: "price * 2" }] }]);
    expect(parseMarkdown("snake_case_name", 3)).toEqual([
      { type: "paragraph", children: [{ type: "text", text: "snake_case_name" }] },
    ]);
  });

  it("splits paragraphs on blank lines and keeps single newlines as breaks", () => {
    expect(parseMarkdown("Para one.\n\nPara two.", 3)).toHaveLength(2);
    expect(parseMarkdown("line one\nline two", 3)).toEqual([
      { type: "paragraph", children: [{ type: "text", text: "line one\nline two" }] },
    ]);
  });

  it("parses headings", () => {
    expect(parseMarkdown("## Cleaning\nBody", 3)).toEqual([
      { type: "heading", children: [{ type: "text", text: "Cleaning" }] },
      { type: "paragraph", children: [{ type: "text", text: "Body" }] },
    ]);
  });

  it("numbers occurrences across blocks", () => {
    const blocks = parseMarkdown("A [2]\n\n- B [2]", 3);
    expect(blocks[1]).toMatchObject({ items: [[{ type: "text" }, { type: "cite", n: 2, occurrence: 1 }]] });
  });

  it("renders an unclosed marker literally while streaming and hides an unfinished citation", () => {
    expect(parseMarkdown("Writing **bo", 3, { streaming: true })).toEqual([
      { type: "paragraph", children: [{ type: "text", text: "Writing **bo" }] },
    ]);
    expect(parseMarkdown("Wipe it [1", 3, { streaming: true })).toEqual([
      { type: "paragraph", children: [{ type: "text", text: "Wipe it " }] },
    ]);
  });

  it("keeps a loose ordered list together across blank lines", () => {
    const blocks = parseMarkdown("1. Drain [1]\n\n2. Open [2]\n\n3. Close", 3);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ type: "list", ordered: true, items: [[{}, {}], [{}, {}], [{ text: "Close" }]] });
    expect(blocks[0]).not.toHaveProperty("start");
  });

  it("keeps the first number of an ordered list", () => {
    expect(parseMarkdown("3. Third\n4. Fourth", 3)[0]).toMatchObject({ type: "list", ordered: true, start: 3 });
  });

  it("ends a list at a blank line followed by text", () => {
    expect(parseMarkdown("- a\n\nAfter", 3).map((b) => b.type)).toEqual(["list", "paragraph"]);
  });

  it("returns nothing for empty content", () => {
    expect(parseMarkdown("", 3)).toEqual([]);
    expect(parseMarkdown("\n\n", 3)).toEqual([]);
  });
});
