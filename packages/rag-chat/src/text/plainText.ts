import { parseMarkdown, type Inline } from "./parseMarkdown.js";

/** What a screen reader should hear: the answer's words, without markdown or citation markers. */
export function plainText(content: string, sourceCount: number): string {
  const flatten = (nodes: Inline[]): string =>
    nodes
      .map((n) => (n.type === "cite" ? "" : n.type === "strong" || n.type === "em" ? flatten(n.children) : n.text))
      .join("");
  return parseMarkdown(content, sourceCount)
    .map((b) => (b.type === "list" ? b.items.map(flatten).join(" ") : flatten(b.children)))
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}
