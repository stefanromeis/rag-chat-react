import { parseCitations } from "./parseCitations.js";

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  /** Literal: never parsed for citations or emphasis. */
  | { type: "code"; text: string }
  | { type: "cite"; n: number; sourceIndex: number; occurrence: number };

export type Block =
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; start?: number; items: Inline[][] }
  | { type: "heading"; children: Inline[] };

const UNFINISHED_CITATION = /\[\d*(?:\s*,\s*\d*)*$/;
const HEADING = /^#{1,3}\s+(.*)$/;
const LIST_ITEM = /^\s*(?:([-*])|(\d+)\.)\s+(.*)$/;
const CODE = /`([^`\n]+)`/g;
const EMPHASIS: Array<{ type: "strong" | "em"; re: RegExp }> = [
  { type: "strong", re: /\*\*(?=\S)([^\n]*?\S)\*\*/ },
  { type: "em", re: /(?<![\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/ },
  { type: "em", re: /(?<!\w)_(?=\S)([^_\n]*?\S)_(?!\w)/ },
];

type RawBlock = { type: "paragraph" | "heading"; text: string } | { type: "list"; ordered: boolean; start?: number; items: string[] };

function splitBlocks(content: string): RawBlock[] {
  const blocks: RawBlock[] = [];
  let current: RawBlock | null = null;
  let blank = false;
  for (const line of content.split(/\r?\n/)) {
    if (line.trim() === "") {
      blank = true;
      if (current?.type !== "list") current = null; // a list may continue after a blank line ("loose" list)
      continue;
    }
    const afterBlank = blank;
    blank = false;
    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: "heading", text: heading[1]! });
      current = null;
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      const ordered = item[2] !== undefined;
      if (current?.type === "list" && current.ordered === ordered) current.items.push(item[3]!);
      else {
        current = { type: "list", ordered, items: [item[3]!] };
        const start = ordered ? Number(item[2]) : 1;
        if (start !== 1) current.start = start;
        blocks.push(current);
      }
      continue;
    }
    if (current?.type === "list" && !afterBlank) current.items[current.items.length - 1] += "\n" + line.trim();
    else if (current?.type === "paragraph") current.text += "\n" + line;
    else blocks.push((current = { type: "paragraph", text: line }));
  }
  return blocks;
}

/**
 * A deliberately small, safe markdown subset for answers: paragraphs, lists, headings,
 * **strong**, *em* / _em_, `code`. Everything else stays literal text. Citations are
 * numbered by occurrence across the whole answer, in reading order.
 */
export function parseMarkdown(content: string, sourceCount: number, options: { streaming?: boolean } = {}): Block[] {
  const text = options.streaming ? content.replace(UNFINISHED_CITATION, "") : content;
  const seen = new Map<number, number>();

  const push = (out: Inline[], node: Inline) => {
    const last = out[out.length - 1];
    if (node.type === "text" && last?.type === "text") last.text += node.text;
    else if (node.type !== "text" || node.text !== "") out.push(node);
  };

  const citations = (value: string, out: Inline[]) => {
    for (const part of parseCitations(value, sourceCount)) {
      if (part.type === "text") push(out, part);
      else {
        const occurrence = seen.get(part.n) ?? 0;
        seen.set(part.n, occurrence + 1);
        out.push({ ...part, occurrence });
      }
    }
  };

  const emphasis = (value: string, out: Inline[]) => {
    let rest = value;
    while (rest) {
      let best: { type: "strong" | "em"; match: RegExpExecArray } | null = null;
      for (const { type, re } of EMPHASIS) {
        const match = re.exec(rest);
        if (match && (!best || match.index < best.match.index)) best = { type, match };
      }
      if (!best) {
        citations(rest, out);
        return;
      }
      citations(rest.slice(0, best.match.index), out);
      const children: Inline[] = [];
      emphasis(best.match[1]!, children);
      out.push({ type: best.type, children });
      rest = rest.slice(best.match.index + best.match[0].length);
    }
  };

  const inline = (value: string): Inline[] => {
    const out: Inline[] = [];
    let cursor = 0;
    for (const match of value.matchAll(CODE)) {
      emphasis(value.slice(cursor, match.index), out);
      out.push({ type: "code", text: match[1]! });
      cursor = match.index + match[0].length;
    }
    emphasis(value.slice(cursor), out);
    return out;
  };

  return splitBlocks(text).map((block): Block =>
    block.type === "list"
      ? { ...block, items: block.items.map(inline) }
      : { type: block.type, children: inline(block.text) },
  );
}
