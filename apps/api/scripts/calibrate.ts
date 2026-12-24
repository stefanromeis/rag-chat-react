// Prints the best retrieval score for each demo question (corpus/fx8/README.md) and for off-topic
// questions, so MIN_SCORE can sit between them. `--write` saves test/fixtures/scores.json.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { createNodeEmbedder } from "../src/embed/nodeEmbedder.ts";
import { createSupabaseStore } from "../src/retrieve.ts";

const readme = readFileSync(fileURLToPath(new URL("../../../corpus/fx8/README.md", import.meta.url)), "utf8");
const table = readme.split("## Demo questions")[1]!.split("\n## ")[0]!;
const rows = table.split("\n").filter((l) => l.startsWith("|") && !l.includes("---") && !l.includes("What it shows"));
const answerable: string[] = [];
const unanswerable: string[] = [];
for (const row of rows) {
  const [, kind, question] = row.split("|").map((c) => c.trim());
  if (!question) continue;
  (/not found|near miss/i.test(kind!) ? unanswerable : answerable).push(question);
}
const offTopic = [
  "What's the capital of France?",
  "Write me a poem",
  "How do I bake bread?",
  "What does a new anilox roller cost?",
  ...unanswerable,
];

const embed = await createNodeEmbedder();
const store = createSupabaseStore(createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }));
const best = async (q: string) => (await store.match(await embed(q), 1))[0]?.score ?? 0;

const scores = { answerable: {} as Record<string, number>, offTopic: {} as Record<string, number> };
for (const q of answerable) scores.answerable[q] = await best(q);
for (const q of offTopic) scores.offTopic[q] = await best(q);
console.table({ ...Object.fromEntries(Object.entries(scores.answerable).map(([q, s]) => [`✓ ${q}`, s.toFixed(4)])), ...Object.fromEntries(Object.entries(scores.offTopic).map(([q, s]) => [`✗ ${q}`, s.toFixed(4)])) });
const low = Math.min(...Object.values(scores.answerable));
const high = Math.max(...Object.values(scores.offTopic));
console.log(`lowest answerable ${low.toFixed(4)}, highest off-topic ${high.toFixed(4)}, midpoint ${((low + high) / 2).toFixed(4)}`);
if (process.argv.includes("--write")) writeFileSync(fileURLToPath(new URL("../test/fixtures/scores.json", import.meta.url)), JSON.stringify(scores, null, 2) + "\n");
