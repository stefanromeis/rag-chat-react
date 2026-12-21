// Regenerates the README screenshots. Skipped in normal runs: SCREENSHOTS=1 pnpm --filter demo e2e screenshots
import { expect, test, type Page } from "@playwright/test";

test.skip(!process.env.SCREENSHOTS, "set SCREENSHOTS=1 to regenerate docs/screenshots");

const out = (name: string) => `../../docs/screenshots/${name}.png`;

async function ask(page: Page, question: string, status: string) {
  const input = page.getByRole("textbox", { name: "Question" });
  await input.fill(question);
  await input.press("Enter");
  await expect(page.locator("article.rc-msg-assistant").last()).toHaveAttribute("data-status", status);
}

test("desktop light, empty state", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/playground");
  await page.getByLabel("Theme").selectOption("light");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out("desktop-light-empty") });
});

test("desktop light, source panel open", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/playground");
  await page.getByLabel("Theme").selectOption("light");
  await ask(page, "How do I clean the anilox roller?", "done");
  await page.getByRole("button", { name: "Source 1", exact: true }).nth(1).click();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: out("desktop-light-source") });
});

test("desktop dark, not found", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/playground");
  await page.getByLabel("Theme").selectOption("dark");
  await page.getByLabel("Scenario").selectOption("no_answer");
  await ask(page, "What does the warranty cover?", "no_answer");
  await page.screenshot({ path: out("desktop-dark-not-found") });
});

test("desktop dark, answer and error", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/playground");
  await page.getByLabel("Theme").selectOption("dark");
  await ask(page, "How do I clean the anilox roller?", "done");
  await page.getByLabel("Scenario").selectOption("error_retryable");
  await ask(page, "And the doctor blade?", "error");
  await page.screenshot({ path: out("desktop-dark-error") });
});

test("mobile light, source sheet", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/playground");
  await page.getByLabel("Theme").selectOption("light");
  await ask(page, "How do I clean the anilox roller?", "done");
  await page.getByRole("button", { name: "Source 1", exact: true }).first().click();
  await page.screenshot({ path: out("mobile-light-sheet") });
});
