import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

// The live page talks to the Supabase function; these tests answer for it, so no model is called.
const API = "**/functions/v1/ask";
const answer = readFileSync(new URL("./fixtures/live-answer.sse", import.meta.url), "utf8");
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" };
const NOTICE =
  "Live answers from the fictional FX-8 manuals, written by Gemini (free tier). Questions are sent to Google and may be used to improve its products.";

async function serve(page: Page, body: string) {
  await page.route(API, (route: Route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ status: 204, headers: { ...cors, "access-control-allow-methods": "POST" } })
      : route.fulfill({ status: 200, headers: { ...cors, "content-type": "text/event-stream" }, body }),
  );
}
const lastAnswer = (page: Page) => page.locator("article.rc-msg-assistant").last();
const panel = (page: Page) => page.locator("dialog.rc-panel");
const suggestion = (page: Page, text: string) => page.getByRole("list", { name: "Try asking" }).getByRole("button", { name: text });

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).include(".rc-root").analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("asks a suggestion and shows a cited answer", async ({ page }) => {
  await serve(page, answer);
  await page.goto("/live");
  await suggestion(page, "How do I clean the anilox roller?").click();
  await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
  const cite = page.getByRole("button", { name: "Source 1", exact: true }).first();
  await cite.click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).locator("mark")).toHaveCount(3);
});

test("shows the data notice", async ({ page }) => {
  await page.goto("/live");
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expect(page).toHaveTitle("RAG Chat — Live demo");
});

test("root lands on the live demo", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/live$/);
  await expect(page.locator(".pg-notice")).toBeVisible();
});

test("rate limit shows the friendly message", async ({ page }) => {
  const message = "The live demo has reached its limit for now. Try one of the suggested questions, or come back later.";
  await serve(page, `event: error\ndata: ${JSON.stringify({ message, retryable: false, code: "rate_limited" })}\n\n`);
  await page.goto("/live");
  await suggestion(page, "How do I change the doctor blade?").click();
  await expect(page.getByRole("alert")).toContainText(message);
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`axe finds no violations on /live in ${theme} theme`, async ({ page }) => {
    await serve(page, answer);
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/live");
    await expect(page.locator(".rc-root")).toBeVisible();
    await expectNoAxeViolations(page);
    await suggestion(page, "How do I clean the anilox roller?").click();
    await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
    await expectNoAxeViolations(page);
  });
}

for (const width of [1000, 1440]) {
  test(`at ${width}px the open source panel covers neither the toolbar nor the notice`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await serve(page, answer);
    await page.goto("/live");
    await suggestion(page, "How do I clean the anilox roller?").click();
    await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
    await page.getByRole("button", { name: "Source 1", exact: true }).first().click();
    await expect(panel(page)).toBeVisible();
    await expect
      .poll(async () => {
        const side = (await panel(page).boundingBox())!;
        const bar = (await page.locator(".pg-toolbar").boundingBox())!;
        const notice = (await page.locator(".pg-notice").boundingBox())!;
        const sheet = (await page.locator(".rc-sheet").boundingBox())!;
        return [bar, notice, sheet].every((box) => box.x + box.width <= side.x);
      })
      .toBe(true);
  });
}
