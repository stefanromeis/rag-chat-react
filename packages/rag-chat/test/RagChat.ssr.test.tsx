// @vitest-environment node
import { renderToString } from "react-dom/server";
import { RagChat } from "../src/components/RagChat";

describe("RagChat on the server", () => {
  it("renders without browser globals", () => {
    const html = renderToString(<RagChat endpoint="/x" />);
    expect(html).toContain("rc-root");
    expect(html).toContain('aria-label="Question"');
  });
});
