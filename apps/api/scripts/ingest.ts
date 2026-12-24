// Re-ingests corpus/fx8 into `passages`: chunk, embed with gte-small, replace all rows.
// Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from apps/api/.env.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { chunkDocument } from "../src/corpus/chunk.ts";
import { toRows } from "../src/embed/embedder.ts";
import { createNodeEmbedder } from "../src/embed/nodeEmbedder.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in apps/api/.env");

const dir = fileURLToPath(new URL("../../../corpus/fx8/", import.meta.url));
const files = readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "README.md");
const fileFor = new Map<string, string>();
const chunks = files.flatMap((file) => {
  const docChunks = chunkDocument(readFileSync(dir + file, "utf8"));
  for (const c of docChunks) fileFor.set(c.documentId, file);
  return docChunks;
});

const rows = await toRows(
  chunks,
  await createNodeEmbedder(),
  (documentId) => `https://github.com/stefanromeis/rag-chat-react/blob/main/corpus/fx8/${fileFor.get(documentId)}`,
);

const db = createClient(url, key, { auth: { persistSession: false } });
const del = await db.from("passages").delete().neq("id", "");
if (del.error) throw del.error;
const ins = await db.from("passages").insert(rows.map((r) => ({ ...r, embedding: JSON.stringify(r.embedding) })));
if (ins.error) throw ins.error;
// Cached answers quote old passages: drop them so they are rebuilt from the new text.
const cache = await db.from("answer_cache").delete().neq("key", "");
if (cache.error) throw cache.error;
console.log(`Ingested ${rows.length} passages from ${files.length} documents.`);
