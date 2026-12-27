// Frames for the README GIF. Skipped in normal runs:
//   DEMO_GIF=1 pnpm --filter demo e2e demo-gif && node apps/demo/scripts/encode-gif.mjs
// /live answers from the recorded fixture, streamed word by word, so the GIF is deterministic and calls no model.
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

test.skip(!process.env.DEMO_GIF, "set DEMO_GIF=1 to regenerate docs/demo.gif frames");

const FRAMES = new URL("../test-results/gif-frames/", import.meta.url);
const fixture = readFileSync(new URL("./fixtures/live-answer.sse", import.meta.url), "utf8");

/** Re-chunks the fixture's token events into single words so the answer visibly streams. */
function wordFrames(sse: string): string[] {
  return sse
    .split("\n\n")
    .filter((block) => block.trim())
    .flatMap((block) => {
      const [eventLine, dataLine] = block.split("\n");
      if (eventLine !== "event: token") return [block + "\n\n"];
      const { text } = JSON.parse(dataLine!.slice(6)) as { text: string };
      return (text.match(/\S+\s*|\s+/g) ?? []).map((word) => `event: token\ndata: ${JSON.stringify({ text: word })}\n\n`);
    });
}

async function streamFromFixture(page: Page) {
  await page.addInitScript((frames: string[]) => {
    const realFetch = window.fetch;
    window.fetch = async (input, init) => {
      if (!String(input instanceof Request ? input.url : input).includes("/functions/v1/ask")) return realFetch(input, init);
      const encoder = new TextEncoder();
      const body = new ReadableStream({
        async start(controller) {
          await new Promise((r) => setTimeout(r, 700)); // "searching"
          for (const frame of frames) {
            controller.enqueue(encoder.encode(frame));
            await new Promise((r) => setTimeout(r, frame.startsWith("event: token") ? 45 : 300));
          }
          controller.close();
        },
      });
      return new Response(body, { headers: { "content-type": "text/event-stream" } });
    };
  }, wordFrames(fixture));
}

test("demo GIF frames", async ({ page }) => {
  test.setTimeout(60_000);
  rmSync(FRAMES, { recursive: true, force: true });
  mkdirSync(FRAMES, { recursive: true });
  let n = 0;
  const shot = async (delayMs: number) => {
    await page.screenshot({ path: new URL(`${String(n++).padStart(3, "0")}-${delayMs}.png`, FRAMES).pathname });
  };

  await page.setViewportSize({ width: 1000, height: 640 });
  await page.emulateMedia({ colorScheme: "light" });
  await streamFromFixture(page);
  await page.goto("/live");
  await page.evaluate(() => document.fonts.ready);
  await shot(1200);

  await page.getByRole("list", { name: "Try asking" }).getByRole("button", { name: "How do I clean the anilox roller?" }).click();
  const answer = page.locator("article.rc-msg-assistant").last();
  while ((await answer.getAttribute("data-status")) !== "done") await shot(120);
  await shot(1000);

  await page.getByRole("button", { name: "Source 1", exact: true }).first().click();
  await expect(page.locator("dialog.rc-panel mark").first()).toBeVisible();
  await page.waitForTimeout(400);
  await shot(2500);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await shot(800);
});
