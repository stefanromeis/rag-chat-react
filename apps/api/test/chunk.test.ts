import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chunkDocument } from "../src/corpus/chunk.ts";

const header = (id: string, title: string) => `---\nid: ${id}\ntitle: ${title}\nrevision: 1\n---\n\n`;

describe("chunkDocument", () => {
  it("reads id and title from the header block", () => {
    const chunks = chunkDocument(header("fx8-safety", "Safety Manual FX-8") + "<!-- page: 1 -->\n\nStop the press first.");
    expect(chunks.length).toBeGreaterThan(0);
    for (const c of chunks) {
      expect(c.documentId).toBe("fx8-safety");
      expect(c.title).toBe("Safety Manual FX-8");
    }
  });

  it("never crosses a page marker", () => {
    const md = header("d", "D") + "<!-- page: 2 -->\n\nAlpha text here.\n\n<!-- page: 3 -->\n\nBeta text here.";
    const chunks = chunkDocument(md);
    expect(chunks.map((c) => c.page)).toEqual([2, 3]);
    expect(chunks[0]!.text).toContain("Alpha");
    expect(chunks[0]!.text).not.toContain("Beta");
    expect(chunks[1]!.text).not.toContain("Alpha");
  });

  it("splits long pages at headings, then paragraphs, under maxChars", () => {
    const para = (word: string) => `${word} sentence one is here. ${word} sentence two follows it. `.repeat(10);
    const section = (name: string) => `## ${name}\n\n${para(name)}\n\n${para(name + "b")}\n\n${para(name + "c")}`;
    const md = header("d", "D") + "<!-- page: 1 -->\n\n" + section("First") + "\n\n" + section("Second");
    expect(md.length).toBeGreaterThan(3000);
    const chunks = chunkDocument(md);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    for (const c of chunks) {
      expect(c.text.length).toBeLessThanOrEqual(1200);
      expect(c.text.trimEnd()).toMatch(/[.:a-z]$/i);
      expect(c.text).not.toMatch(/^\s/);
    }
  });

  it("joins hard-wrapped paragraph lines but keeps list lines apart", () => {
    const md = header("d", "D") + "<!-- page: 1 -->\n\nUse a soft\nbrass brush.\n\n1. First step\n2. Second step";
    const text = chunkDocument(md)[0]!.text;
    expect(text).toContain("Use a soft brass brush.");
    expect(text).toContain("1. First step\n2. Second step");
  });

  it("ids are stable", () => {
    const md = header("doc", "D") + "<!-- page: 4 -->\n\nOne.\n\n<!-- page: 5 -->\n\nTwo.";
    const a = chunkDocument(md).map((c) => c.id);
    expect(a).toEqual(["doc-p4-1", "doc-p5-1"]);
    expect(chunkDocument(md).map((c) => c.id)).toEqual(a);
  });

  it("strips markup the panel can't show", () => {
    const md =
      header("d", "D") +
      "<!-- page: 1 -->\n\n# Big title\n\nUse **brass** brushes.\n\n| Interval | Task |\n| --- | --- |\n| Daily | Clean |\n\n<!-- note -->";
    const text = chunkDocument(md).map((c) => c.text).join("\n");
    expect(text).not.toContain("<!--");
    expect(text).not.toContain("revision:");
    expect(text).not.toContain("**");
    expect(text).not.toContain("#");
    expect(text).toContain("Big title");
    expect(text).toContain("Use brass brushes.");
    expect(text).toContain("Daily · Clean");
    expect(text).not.toContain("---");
  });

  it("real corpus: 20 pages, no empty chunks", () => {
    const dir = fileURLToPath(new URL("../../../corpus/fx8/", import.meta.url));
    const files = readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "README.md");
    const chunks = files.flatMap((f) => chunkDocument(readFileSync(dir + f, "utf8")));
    const pages = new Set(chunks.map((c) => `${c.documentId}:${c.page}`));
    expect(pages.size).toBe(20);
    for (const c of chunks) expect(c.text.trim().length).toBeGreaterThan(0);
    expect(new Set(chunks.map((c) => c.id)).size).toBe(chunks.length);
  });
});
