import type { Range } from "@stefanromeis/rag-chat/core";
import type { Passage } from "../retrieve.ts";

const MIN_OVERLAP = 0.25;

const words = (text: string) => new Set(text.toLowerCase().match(/\p{L}{3,}/gu) ?? []);

function jaccard(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  const union = a.size + b.size - shared;
  return union === 0 ? 0 : shared / union;
}

/** Sentences of a passage with their UTF-16 ranges (JavaScript string indices). */
function sentenceRanges(text: string): { range: Range; words: Set<string> }[] {
  const out: { range: Range; words: Set<string> }[] = [];
  for (const match of text.matchAll(/[^.!?\n]+[.!?]*/g)) {
    const raw = match[0];
    const lead = raw.length - raw.trimStart().length;
    const sentence = raw.trim();
    if (!sentence) continue;
    const start = match.index + lead;
    out.push({ range: [start, start + sentence.length], words: words(sentence) });
  }
  return out;
}

function merge(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const r of sorted) {
    const prev = out[out.length - 1];
    if (prev && r[0] <= prev[1]) prev[1] = Math.max(prev[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/**
 * For each answer sentence that cites `[n]`, highlights the sentence of passage n that shares the most
 * words with it (when they share enough). Keys are 0-based passage positions.
 */
export function findHighlights(answer: string, passages: Passage[]): Map<number, Range[]> {
  const found = new Map<number, Range[]>();
  const passageSentences = passages.map((p) => sentenceRanges(p.text));
  const answerSentences = answer.split(/(?<=[.!?](?:\s*\[[\d,\s]+\])?)\s+|\n+/);

  for (const sentence of answerSentences) {
    const cited = [...sentence.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)].flatMap((m) => m[1]!.split(",").map((n) => Number(n.trim()) - 1));
    if (cited.length === 0) continue;
    const sentenceWords = words(sentence.replace(/\[[\d,\s]+\]/g, ""));
    for (const index of new Set(cited)) {
      const candidates = passageSentences[index];
      if (!candidates) continue;
      let best: { range: Range; score: number } | undefined;
      for (const c of candidates) {
        const score = jaccard(sentenceWords, c.words);
        if (!best || score > best.score) best = { range: c.range, score };
      }
      if (best && best.score >= MIN_OVERLAP) found.set(index, merge([...(found.get(index) ?? []), best.range]));
    }
  }
  return found;
}
