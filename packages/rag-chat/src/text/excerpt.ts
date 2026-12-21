import type { Range, Source } from "../types.js";

/** Short preview text: the given range, else the start of the passage, cut at a word boundary. */
export function excerpt(source: Source, range?: Range, maxChars = 160): string {
  const text = (range ? source.passage.slice(range[0], range[1]) : source.passage).trim();
  if (text.length <= maxChars) return text;
  let cut = text.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > 0) cut = cut.slice(0, lastSpace);
  return cut.trimEnd() + "…";
}
