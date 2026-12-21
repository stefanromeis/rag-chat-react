import { expect, test, type Page } from "@playwright/test";

async function ask(page: Page, scenario: string, question = "How do I clean the anilox roller?") {
  await page.goto("/playground");
  await page.getByLabel("Scenario").selectOption(scenario);
  await page.getByLabel("Question").fill(question);
  await page.getByRole("button", { name: "Ask" }).click();
}

test("answer scenario streams to done", async ({ page }) => {
  await ask(page, "answer");
  const answer = page.locator('[data-status="done"]');
  await expect(answer).toBeVisible();
  await expect(answer.getByRole("button", { name: "[1]" })).toHaveCount(2);
  await expect(answer.getByRole("button", { name: "[3]" })).toHaveCount(1);
});

test("error scenario can be retried", async ({ page }) => {
  await ask(page, "error_retryable");
  await expect(page.locator('[data-status="error"]')).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("The model timed out.");
  await page.getByLabel("Scenario").selectOption("answer");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator('[data-status="done"]')).toBeVisible();
  await expect(page.locator(".user")).toHaveCount(1);
});

test("source opens with highlighted passage", async ({ page }) => {
  await ask(page, "answer");
  await expect(page.locator('[data-status="done"]')).toBeVisible();
  await page.getByRole("button", { name: "[1]" }).nth(1).click();
  const panel = page.getByRole("complementary", { name: "Source" });
  await expect(panel).toContainText("Maintenance Guide FX-8, rev. 4");
  await expect(panel).toContainText("occurrence 2");
  await expect(panel.locator("mark")).toHaveCount(2);
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toContainText("No source open");
});

test("no answer can be edited", async ({ page }) => {
  await ask(page, "no_answer", "What is the warranty period?");
  await expect(page.locator('[data-status="no_answer"]')).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByLabel("Question")).toHaveValue("What is the warranty period?");
  await expect(page.locator("article")).toHaveCount(0);
});

test("stop keeps the partial answer", async ({ page }) => {
  await ask(page, "slow");
  await expect(page.locator('[data-phase="writing"]')).toBeVisible({ timeout: 5000 });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.locator('[data-status="stopped"]')).toBeVisible();
});

const endStates: Array<[scenario: string, status: string, text?: string]> = [
  ["answer", "done"],
  ["no_answer", "no_answer", "Not found in your documents"],
  ["error_retryable", "error", "server: The model timed out."],
  ["error_fatal", "error", "(not retryable)"],
  ["http_500", "error", "http: Request failed (500)"],
  ["cut_off", "error", "cut_off: The answer was cut off."],
  ["slow", "done"],
];

for (const [scenario, status, text] of endStates) {
  test(`${scenario} reaches ${status}`, async ({ page }) => {
    test.setTimeout(20_000);
    await ask(page, scenario);
    const answer = page.locator(`[data-status="${status}"]`);
    await expect(answer).toBeVisible({ timeout: 15_000 });
    if (text) await expect(answer).toContainText(text);
  });
}
