import { normalizeHighlights } from "../src/stream/normalizeHighlights";

describe("normalizeHighlights", () => {
  it("sorts and merges overlapping ranges", () => {
    expect(normalizeHighlights("abcdef", [[4, 6], [0, 2], [1, 3]])).toEqual([[0, 3], [4, 6]]);
  });

  it("merges touching ranges", () => {
    expect(normalizeHighlights("abcdef", [[0, 2], [2, 4]])).toEqual([[0, 4]]);
  });

  it("drops invalid ranges", () => {
    expect(normalizeHighlights("abc", [[2, 9], [-1, 1], [2, 2], "x", [1.5, 2]])).toEqual([]);
  });

  it("returns [] for anything that is not an array", () => {
    expect(normalizeHighlights("abc", undefined)).toEqual([]);
    expect(normalizeHighlights("abc", "0,1")).toEqual([]);
  });

  it("uses UTF-16 offsets", () => {
    const passage = "Stop 🛑 then wipe";
    const start = passage.indexOf("wipe");
    const [range] = normalizeHighlights(passage, [[start, start + 4]]);
    expect(passage.slice(range![0], range![1])).toBe("wipe");
  });
});
