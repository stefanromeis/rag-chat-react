import type { AssistantMessage, Source } from "../types.js";
import { citedSources, parseCitations } from "./parseCitations.js";

/** Below this score a checked passage is labelled "low match". */
export const LOW_MATCH = 0.5;

/** Passages, and distinct documents by documentId (else title). */
export function countPassagesAndDocuments(sources: Source[]): { passages: number; documents: number } {
  return { passages: sources.length, documents: new Set(sources.map((s) => s.documentId ?? s.title)).size };
}

export type CitedChip = { sourceIndex: number; n: number; title: string; page?: number; count: number };

/** The sources an answer actually cites, in first-cited order, with how often each is cited. */
export function citedChips(message: AssistantMessage): CitedChip[] {
  const parts = parseCitations(message.content, message.sources.length);
  return citedSources(parts).map(({ sourceIndex, count }) => {
    const source = message.sources[sourceIndex]!;
    const chip: CitedChip = { sourceIndex, n: sourceIndex + 1, title: source.title, count };
    if (source.page !== undefined) chip.page = source.page;
    return chip;
  });
}
