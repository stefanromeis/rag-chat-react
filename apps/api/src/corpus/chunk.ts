/** One passage of a document, as stored in `passages` and shown in the source panel. */
export type Chunk = { id: string; documentId: string; title: string; page: number; text: string };

const PAGE_MARKER = /<!--\s*page:\s*(\d+)\s*-->/g;

function readHeader(markdown: string): { fields: Record<string, string>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(markdown);
  if (!match) return { fields: {}, body: markdown };
  const fields: Record<string, string> = {};
  for (const line of match[1]!.split("\n")) {
    const sep = line.indexOf(":");
    if (sep > 0) fields[line.slice(0, sep).trim()] = line.slice(sep + 1).trim();
  }
  return { fields, body: markdown.slice(match[0].length) };
}

/** Turns one markdown block (paragraph, list, table, heading) into plain text the panel can show. */
function plainBlock(block: string): string {
  return block
    .split("\n")
    .filter((line) => !/^\s*\|?\s*:?-{3,}/.test(line)) // table separator rows and rules
    .map((line) => {
      let out = line.replace(/<!--[\s\S]*?-->/g, "");
      if (/^\s*\|.*\|\s*$/.test(out)) {
        out = out
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((cell) => cell.trim())
          .join(" · ");
      }
      return out
        .replace(/^\s*#{1,6}\s+/, "")
        .replace(/^\s*>\s?/, "")
        .replace(/\*\*(.+?)\*\*/g, "$1")
        .replace(/__(.+?)__/g, "$1")
        .replace(/(^|\W)\*(\S.*?)\*(?=\W|$)/g, "$1$2")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .trimEnd();
    })
    .filter((line) => line.trim() !== "")
    .reduce<string[]>((lines, line) => {
      // A line that doesn't start a list item or a table row continues the previous line (soft wrap).
      const startsItem = /^\s*([-*+]|\d+[.)])\s/.test(line) || line.includes(" · ");
      const previous = lines[lines.length - 1];
      if (previous !== undefined && !startsItem && !/^\s/.test(line)) lines[lines.length - 1] = `${previous} ${line.trim()}`;
      else lines.push(line);
      return lines;
    }, [])
    .join("\n");
}

/** Splits a page into sections that start at `##`/`###` headings. */
function sections(page: string): string[] {
  const out: string[] = [];
  let current: string[] = [];
  for (const line of page.split("\n")) {
    if (/^#{2,3}\s/.test(line) && current.some((l) => l.trim() !== "")) {
      out.push(current.join("\n"));
      current = [];
    }
    current.push(line);
  }
  out.push(current.join("\n"));
  return out;
}

/** Splits text that is still too long at sentence ends. */
function splitSentences(text: string, maxChars: number): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+(\s+|$)|[^.!?]+$/g) ?? [text];
  const out: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && (current + sentence).trimEnd().length > maxChars) {
      out.push(current.trim());
      current = "";
    }
    current += sentence;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/** Packs blocks into chunks under maxChars, keeping blocks whole where they fit. */
function pack(blocks: string[], maxChars: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const block of blocks.flatMap((b) => (b.length > maxChars ? splitSentences(b, maxChars) : [b]))) {
    const next = current ? `${current}\n\n${block}` : block;
    if (next.length > maxChars && current) {
      out.push(current);
      current = block;
    } else {
      current = next;
    }
  }
  if (current) out.push(current);
  return out;
}

/**
 * Splits one corpus document into passages. Pages come from `<!-- page: N -->` markers and a chunk
 * never spans two pages; long pages split at headings, then paragraphs, then sentences.
 */
export function chunkDocument(markdown: string, options: { maxChars?: number } = {}): Chunk[] {
  const maxChars = options.maxChars ?? 1200;
  const { fields, body } = readHeader(markdown.replace(/\r\n/g, "\n"));
  const documentId = fields.id ?? "document";
  const title = fields.title ?? documentId;

  const parts = body.split(PAGE_MARKER); // [before, page, text, page, text, …]
  const chunks: Chunk[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const page = Number(parts[i]);
    const pageChunks = sections(parts[i + 1] ?? "").flatMap((section) => {
      const blocks = section
        .split(/\n\s*\n/)
        .map(plainBlock)
        .filter((b) => b.trim() !== "");
      return blocks.length ? pack(blocks, maxChars) : [];
    });
    pageChunks.forEach((text, n) => chunks.push({ id: `${documentId}-p${page}-${n + 1}`, documentId, title, page, text }));
  }
  return chunks;
}
