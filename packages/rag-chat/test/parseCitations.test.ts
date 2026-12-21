import { citedSources, parseCitations } from "../src/text/parseCitations";

const cites = (content: string, n = 3) => parseCitations(content, n).filter((p) => p.type === "cite");

describe("parseCitations", () => {
  it("splits text and a single citation", () => {
    expect(parseCitations("Wipe it [1].", 3)).toEqual([
      { type: "text", text: "Wipe it " },
      { type: "cite", n: 1, sourceIndex: 0, occurrence: 0 },
      { type: "text", text: "." },
    ]);
  });

  it("counts occurrences per source and handles adjacent markers", () => {
    expect(cites("A [1][3] B [1]")).toEqual([
      { type: "cite", n: 1, sourceIndex: 0, occurrence: 0 },
      { type: "cite", n: 3, sourceIndex: 2, occurrence: 0 },
      { type: "cite", n: 1, sourceIndex: 0, occurrence: 1 },
    ]);
  });

  it("splits comma lists into separate citations", () => {
    expect(cites("A [1, 3]").map((p) => p.n)).toEqual([1, 3]);
    expect(cites("A [1,3]").map((p) => p.n)).toEqual([1, 3]);
  });

  it("leaves out-of-range and non-numeric markers as text", () => {
    expect(parseCitations("see [7] and [a]", 3)).toEqual([{ type: "text", text: "see [7] and [a]" }]);
    expect(parseCitations("x [0] y [1, 9]", 3)).toEqual([{ type: "text", text: "x [0] y [1, 9]" }]);
  });

  it("hides a trailing unfinished marker while streaming", () => {
    for (const tail of ["[", "[1", "[1,", "[1, 2"]) {
      expect(parseCitations(`Wipe it ${tail}`, 3, { streaming: true })).toEqual([{ type: "text", text: "Wipe it " }]);
    }
  });

  it("shows an unfinished marker as is when not streaming", () => {
    expect(parseCitations("Wipe it [1", 3)).toEqual([{ type: "text", text: "Wipe it [1" }]);
  });

  it("returns no parts for empty content", () => {
    expect(parseCitations("", 3)).toEqual([]);
  });
});

describe("citedSources", () => {
  it("lists cited sources in first-cited order with counts", () => {
    expect(citedSources(parseCitations("[2] x [1] y [2]", 3))).toEqual([
      { sourceIndex: 1, count: 2 },
      { sourceIndex: 0, count: 1 },
    ]);
  });
});
