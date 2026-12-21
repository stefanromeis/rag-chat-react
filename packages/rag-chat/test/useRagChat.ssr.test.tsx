// @vitest-environment node
import { renderToString } from "react-dom/server";
import { useRagChat } from "../src/chat/useRagChat";

describe("useRagChat on the server", () => {
  it("renders on the server without touching browser globals", () => {
    const fetchSpy = vi.fn();
    function Probe() {
      const { messages, status } = useRagChat({ endpoint: "/x", fetch: fetchSpy as unknown as typeof fetch });
      return (
        <p>
          {status}:{messages.length}
        </p>
      );
    }
    expect(typeof window).toBe("undefined");
    expect(renderToString(<Probe />)).toContain("idle");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
