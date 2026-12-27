import { NO_ANSWER } from "./prompt.ts";

export type AnswerItem = { type: "token"; text: string } | { type: "no_answer" };

const CITATION = /(\s*)\[(\d+(?:\s*,\s*\d+)*)\]/g;

/** Rewrites complete citations: keeps numbers that point at a source, drops the rest (and the marker if none is left). */
function fixCitations(text: string, sourceCount: number): string {
  return text.replace(CITATION, (_match, space: string, list: string) => {
    const valid = list
      .split(",")
      .map((n) => Number(n.trim()))
      .filter((n) => n >= 1 && n <= sourceCount);
    return valid.length ? `${space}[${valid.join(", ")}]` : "";
  });
}

/** How much of the end of `text` must wait for more input: an unclosed `[1, 2` run or trailing spaces. */
function heldTail(text: string): number {
  const open = /\s*\[[\d,\s]*$/.exec(text);
  if (open) return open[0].length;
  const space = /\s+$/.exec(text);
  return space ? space[0].length : 0;
}

/**
 * Turns the model's raw text into answer tokens: a reply of NO_ANSWER becomes one no_answer item,
 * citations split across chunks are joined, and citation numbers with no matching source are removed.
 */
export async function* citationStream(chunks: AsyncIterable<string>, sourceCount: number): AsyncIterable<AnswerItem> {
  let buffer = "";
  let deciding = true; // still unsure whether the reply is the NO_ANSWER sentinel

  for await (const chunk of chunks) {
    buffer += chunk;
    if (deciding) {
      // Models sometimes wrap the sentinel in markdown: **NO_ANSWER**, `NO_ANSWER`.
      const start = buffer.trimStart().replace(/^[*_`]+/, "");
      if (start.startsWith(NO_ANSWER)) {
        yield { type: "no_answer" };
        return;
      }
      if (NO_ANSWER.startsWith(start)) continue; // "", "N", "NO_" … could still be the sentinel
      deciding = false;
    }
    const keep = heldTail(buffer);
    const ready = buffer.slice(0, buffer.length - keep);
    buffer = buffer.slice(buffer.length - keep);
    const text = fixCitations(ready, sourceCount);
    if (text) yield { type: "token", text };
  }

  if (deciding && buffer.trim() === "") return;
  // A reply that ended as a mere prefix of the sentinel ("NO") is text, not a no-answer.
  // An unclosed citation at the very end ("… gloves [1, 2") can't be completed any more: drop it.
  const text = fixCitations(buffer.replace(/\s*\[[\d,\s]*$/, ""), sourceCount).trimEnd();
  if (text) yield { type: "token", text };
}
