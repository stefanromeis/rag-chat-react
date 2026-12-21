import { excerpt } from "../src/text/excerpt";

describe("excerpt", () => {
  it("returns the cited range", () => {
    expect(excerpt({ id: "a", title: "T", passage: "Turn off the press. Then wipe the roller." }, [20, 41])).toBe(
      "Then wipe the roller.",
    );
  });

  it("without a range uses the passage start, cut at a word boundary with …", () => {
    const passage = "word ".repeat(40).trim();
    const out = excerpt({ id: "a", title: "T", passage }, undefined, 40);
    expect(out.length).toBeLessThanOrEqual(41);
    expect(out.endsWith("…")).toBe(true);
    expect(out.slice(0, -1).endsWith("word")).toBe(true);
  });

  it("returns a short passage whole", () => {
    expect(excerpt({ id: "a", title: "T", passage: "Short." })).toBe("Short.");
  });

  it("cuts a long range too", () => {
    const passage = "a".repeat(10) + " " + "b ".repeat(200);
    expect(excerpt({ id: "a", title: "T", passage }, [0, passage.length], 20).length).toBeLessThanOrEqual(21);
  });
});
