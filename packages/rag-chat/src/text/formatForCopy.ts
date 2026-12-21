import type { AssistantMessage } from "../types.js";
import { citedSources, parseCitations } from "./parseCitations.js";

/**
 * Plain text for the clipboard. "markers" (default) keeps [n] and appends the cited
 * sources; "strip" removes the markers and the space in front of them.
 */
export function formatForCopy(
  message: AssistantMessage,
  options: { citations?: "markers" | "strip" } = {},
): string {
  const parts = parseCitations(message.content, message.sources.length);

  if (options.citations === "strip") {
    let out = "";
    for (const part of parts) out = part.type === "text" ? out + part.text : out.trimEnd();
    return out.trim();
  }

  const cited = citedSources(parts)
    .map((c) => c.sourceIndex)
    .sort((a, b) => a - b);
  if (cited.length === 0) return message.content.trim();
  const lines = cited.map((index) => {
    const source = message.sources[index]!;
    let line = `[${index + 1}] ${source.title}`;
    if (source.page !== undefined) line += `, p. ${source.page}`;
    if (source.url) line += `, ${source.url}`;
    return line;
  });
  return `${message.content.trim()}\n\nSources:\n${lines.join("\n")}`;
}
