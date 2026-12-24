import { retrieve, toSources, type Passage, type Store } from "../src/retrieve.ts";

const passage = (id: string, score: number): Passage => ({
  id,
  documentId: "fx8-maintenance",
  title: "Maintenance Guide FX-8, rev. 4",
  page: 3,
  url: "https://example.test/m.md",
  text: `Passage ${id}.`,
  score,
});

const storeWith = (passages: Passage[]): Store => ({ match: async (_embedding, count) => passages.slice(0, count) });
const embed = async () => Array(384).fill(0);

describe("retrieve", () => {
  it("grounded when the best score clears the cutoff", async () => {
    const result = await retrieve("q", { embed, store: storeWith([passage("b", 0.7), passage("a", 0.9)]) }, { minScore: 0.8 });
    expect(result.grounded).toBe(true);
    expect(result.passages.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("not grounded below the cutoff, passages still returned", async () => {
    const result = await retrieve("q", { embed, store: storeWith([passage("a", 0.79)]) }, { minScore: 0.8 });
    expect(result.grounded).toBe(false);
    expect(result.passages).toHaveLength(1);
  });

  it("not grounded when nothing matches", async () => {
    const result = await retrieve("q", { embed, store: storeWith([]) }, { minScore: 0.8 });
    expect(result).toEqual({ passages: [], grounded: false });
  });
});

describe("toSources", () => {
  it("keeps position order and maps fields", () => {
    const sources = toSources([passage("a", 0.9), passage("b", 1.2)]);
    expect(sources).toEqual([
      { id: "a", documentId: "fx8-maintenance", title: "Maintenance Guide FX-8, rev. 4", page: 3, url: "https://example.test/m.md", passage: "Passage a.", score: 0.9 },
      { id: "b", documentId: "fx8-maintenance", title: "Maintenance Guide FX-8, rev. 4", page: 3, url: "https://example.test/m.md", passage: "Passage b.", score: 1 },
    ]);
  });
});

describe("calibrated cutoff", () => {
  it("separates the demo questions from off-topic ones", async () => {
    const { MIN_SCORE } = await import("../src/retrieve.ts");
    const { default: scores } = await import("./fixtures/scores.json", { with: { type: "json" } });
    for (const score of Object.values(scores.answerable)) expect(score).toBeGreaterThanOrEqual(MIN_SCORE);
    // Clearly off-topic questions never reach the model. Near misses (on-topic but unanswered, like the
    // register sensor) score above the cutoff on purpose: the model's NO_ANSWER rule handles them.
    for (const q of ["What's the capital of France?", "Write me a poem", "How do I bake bread?", "What does the warranty cover?"]) {
      expect(scores.offTopic[q as keyof typeof scores.offTopic]).toBeLessThan(MIN_SCORE);
    }
  });
});
