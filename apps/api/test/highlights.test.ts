import { findHighlights } from "../src/answer/highlights.ts";
import type { Passage } from "../src/retrieve.ts";

const passage = (text: string): Passage => ({ id: "p", documentId: "d", title: "T", page: 1, text, score: 0.9 });
const slices = (p: Passage, ranges: [number, number][] | undefined) => (ranges ?? []).map(([s, e]) => p.text.slice(s, e));

describe("findHighlights", () => {
  it("highlights the passage sentence an answer sentence cites", () => {
    const p = passage("Wet the roller. Use only a brass or nylon brush, never steel. Rinse.");
    const map = findHighlights("Use a brass or nylon brush [1].", [p]);
    expect(slices(p, map.get(0))).toEqual(["Use only a brass or nylon brush, never steel."]);
  });

  it("gives no highlight below the overlap threshold", () => {
    const p = passage("Wet the roller. Use only a brass or nylon brush, never steel.");
    expect(findHighlights("The emergency stop halts every drive [1].", [p]).has(0)).toBe(false);
  });

  it("uses UTF-16 offsets", () => {
    const p = passage("Set 60 °C 🔥. Then wipe the blade.");
    const map = findHighlights("Wipe the blade [1].", [p]);
    expect(slices(p, map.get(0))).toEqual(["Then wipe the blade."]);
  });

  it("only highlights the passages a sentence cites, merging repeats", () => {
    const a = passage("Wear nitrile gloves when cleaning. Keep the area ventilated.");
    const b = passage("Wear nitrile gloves when cleaning.");
    const map = findHighlights("Wear nitrile gloves when cleaning [1]. Always wear nitrile gloves when cleaning [1].", [a, b]);
    expect(slices(a, map.get(0))).toEqual(["Wear nitrile gloves when cleaning."]);
    expect(map.has(1)).toBe(false);
  });
});
