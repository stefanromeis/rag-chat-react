import { citationStream } from "../src/answer/citationStream.ts";

async function* from(chunks: string[]) {
  for (const c of chunks) yield c;
}

async function run(chunks: string[], sourceCount = 5) {
  const items = [];
  for await (const item of citationStream(from(chunks), sourceCount)) items.push(item);
  const text = items.map((i) => (i.type === "token" ? i.text : "")).join("");
  return { items, text };
}

describe("citationStream", () => {
  it("passes plain text through", async () => {
    expect((await run(["The roller ", "is brass."])).text).toBe("The roller is brass.");
  });

  it("joins a citation split across chunks", async () => {
    const { items, text } = await run(["Clean it [", "2] daily."], 3);
    expect(text).toBe("Clean it [2] daily.");
    for (const i of items) if (i.type === "token") expect(i.text.endsWith("[")).toBe(false);
  });

  it("drops numbers with no source", async () => {
    expect((await run(["Done [7]."])).text).toBe("Done.");
    expect((await run(["See [1, 7]."])).text).toBe("See [1].");
    expect((await run(["Zero [0] too."])).text).toBe("Zero too.");
  });

  it("keeps brackets that are not citations", async () => {
    expect((await run(["Set [A] then [", "x]."])).text).toBe("Set [A] then [x].");
  });

  it("turns NO_ANSWER into no_answer, even in pieces", async () => {
    expect((await run(["NO_", "ANSWER"])).items).toEqual([{ type: "no_answer" }]);
    expect((await run([" NO_ANSWER\n"])).items).toEqual([{ type: "no_answer" }]);
  });

  it("text that only starts like the sentinel is an answer", async () => {
    const { items, text } = await run(["NO", " lubricant is needed [1]."]);
    expect(text).toBe("NO lubricant is needed [1].");
    expect(items.some((i) => i.type === "no_answer")).toBe(false);
  });

  it("streams long answers before the end", async () => {
    let seenBeforeEnd = false;
    async function* slow() {
      yield "First part of a long answer is here. ";
      seenBeforeEnd = true;
      yield "More.";
    }
    const firstTokens: string[] = [];
    for await (const item of citationStream(slow(), 1)) {
      if (item.type === "token" && !seenBeforeEnd) firstTokens.push(item.text);
    }
    expect(firstTokens.join("").length).toBeGreaterThan(0);
  });

  it("drops an unclosed citation at the end of the stream", async () => {
    expect((await run(["Wear gloves [1, 2"])).text).toBe("Wear gloves");
  });

  it("treats a sentinel wrapped in markdown as no answer", async () => {
    for (const reply of ["**NO_ANSWER**", "`NO_ANSWER`", "NO_ANSWER.", " NO_ANSWER\n"]) {
      expect((await run([reply])).items).toEqual([{ type: "no_answer" }]);
    }
  });

  it("keeps a real answer that mentions the sentinel's words later", async () => {
    const { items } = await run(["Use a brass brush [1]. NO_ANSWER is not a word here."]);
    expect(items.some((i) => i.type === "no_answer")).toBe(false);
  });
});
