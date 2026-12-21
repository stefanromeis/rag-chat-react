export type CitationPart =
  | { type: "text"; text: string }
  /** `sourceIndex` is `n - 1`; `occurrence` counts from 0 per source. */
  | { type: "cite"; n: number; sourceIndex: number; occurrence: number };

const MARKER = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
const UNFINISHED_TAIL = /\[\d*(?:\s*,\s*\d*)*$/;

/**
 * Splits answer text into text and citation parts. `[n]` and `[n, m]` are citations
 * when every number is within 1..sourceCount; anything else stays text as written.
 * With `streaming`, an unfinished marker at the very end (`[`, `[1`, `[1,`) is held back.
 */
export function parseCitations(
  content: string,
  sourceCount: number,
  options: { streaming?: boolean } = {},
): CitationPart[] {
  const text = options.streaming ? content.replace(UNFINISHED_TAIL, "") : content;
  const parts: CitationPart[] = [];
  const seen = new Map<number, number>();
  const pushText = (value: string) => {
    if (!value) return;
    const last = parts[parts.length - 1];
    if (last?.type === "text") last.text += value;
    else parts.push({ type: "text", text: value });
  };

  let cursor = 0;
  for (const match of text.matchAll(MARKER)) {
    const numbers = match[1]!.split(",").map((s) => Number(s.trim()));
    const inRange = numbers.every((n) => n >= 1 && n <= sourceCount);
    pushText(text.slice(cursor, match.index));
    cursor = match.index + match[0].length;
    if (!inRange) {
      pushText(match[0]);
      continue;
    }
    for (const n of numbers) {
      const occurrence = seen.get(n) ?? 0;
      seen.set(n, occurrence + 1);
      parts.push({ type: "cite", n, sourceIndex: n - 1, occurrence });
    }
  }
  pushText(text.slice(cursor));
  return parts;
}

/** Cited sources in first-cited order, with how often each is cited. */
export function citedSources(parts: CitationPart[]): Array<{ sourceIndex: number; count: number }> {
  const counts = new Map<number, number>();
  for (const part of parts) {
    if (part.type === "cite") counts.set(part.sourceIndex, (counts.get(part.sourceIndex) ?? 0) + 1);
  }
  return [...counts].map(([sourceIndex, count]) => ({ sourceIndex, count }));
}
