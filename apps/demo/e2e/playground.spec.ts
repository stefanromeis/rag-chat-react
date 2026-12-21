import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const QUESTION = "How do I clean the anilox roller?";

async function ask(page: Page, question = QUESTION) {
  const input = page.getByRole("textbox", { name: "Question" });
  await input.fill(question);
  await input.press("Enter");
}
const lastAnswer = (page: Page) => page.locator("article.rc-msg-assistant").last();
const scenario = (page: Page, name: string) => page.getByLabel("Scenario").selectOption(name);
const panel = (page: Page) => page.locator("dialog.rc-panel");

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).include(".rc-root").analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/playground");
});

test("answer streams with citation tags and opens the source panel", async ({ page }) => {
  await ask(page);
  await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
  const cites = page.getByRole("button", { name: "Source 1", exact: true });
  await expect(cites).toHaveCount(2);
  await cites.nth(1).click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).locator("mark")).toHaveCount(2);
  await expect(panel(page).getByText("Cited twice in this answer")).toBeVisible();
  await expect(panel(page).getByRole("heading", { name: "Maintenance Guide FX-8, rev. 4" })).toBeFocused();
});

test("Escape closes the panel and focus returns to the citation", async ({ page }) => {
  await ask(page);
  await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
  const cite = page.getByRole("button", { name: "Source 1", exact: true }).nth(1);
  await cite.click();
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  await expect(cite).toBeFocused();
});

test("not found shows checked passages and Edit question refills the input", async ({ page }) => {
  await scenario(page, "no_answer");
  await ask(page, "What does the warranty cover?");
  await expect(page.getByRole("heading", { name: "Not found in your documents" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Passages checked" }).getByRole("button")).not.toHaveCount(0);
  await page.getByRole("button", { name: "Edit question" }).click();
  const input = page.getByRole("textbox", { name: "Question" });
  await expect(input).toHaveValue("What does the warranty cover?");
  await expect(input).toBeFocused();
});

test("retryable error → Try again → answer", async ({ page }) => {
  await scenario(page, "error_retryable");
  await ask(page);
  await expect(page.getByRole("alert")).toBeVisible();
  await scenario(page, "answer");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("suggestion click asks", async ({ page }) => {
  const suggestion = page.getByRole("list", { name: "Try asking" }).getByRole("button").first();
  const text = (await suggestion.textContent())!;
  await suggestion.click();
  await expect(page.locator(".rc-bubble").first()).toHaveText(text);
  await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
});

for (const theme of ["light", "dark"] as const) {
  test(`no axe violations in ${theme} theme across states`, async ({ page }) => {
    await page.getByLabel("Theme").selectOption(theme);
    await expect(page.locator(".rc-root")).toHaveAttribute("data-theme", theme);
    // Axe checks roles, names and ARIA here; it cannot measure contrast through glass, so
    // packages/rag-chat/test/contrast.test.ts measures the tokens directly.
    await expectNoAxeViolations(page); // empty

    await ask(page);
    await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
    await expectNoAxeViolations(page); // done
    await page.getByRole("button", { name: "Source 1", exact: true }).first().click();
    await expect(panel(page)).toBeVisible();
    await expectNoAxeViolations(page); // panel open
    await page.keyboard.press("Escape");

    await scenario(page, "no_answer");
    await ask(page, "What does the warranty cover?");
    await expect(lastAnswer(page)).toHaveAttribute("data-status", "no_answer");
    await expectNoAxeViolations(page);

    await scenario(page, "error_retryable");
    await ask(page, "Third question");
    await expect(lastAnswer(page)).toHaveAttribute("data-status", "error");
    await expectNoAxeViolations(page);
  });
}

test("mobile: sheet opens, swipe closes, no horizontal scroll at 375px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await ask(page);
  await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole("button", { name: "Source 1", exact: true }).first().click();
  await expect(panel(page)).toBeVisible();
  const box = (await panel(page).boundingBox())!;
  expect(Math.round(box.y + box.height)).toBe(812); // docked to the bottom
  expect(box.width).toBe(375);
  const handle = (await panel(page).locator(".rc-handle").boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + 150, { steps: 5 });
  await page.mouse.up();
  await expect(panel(page)).toBeHidden();
});

test("reduced transparency gives solid surfaces", async ({ page }) => {
  await page.goto("/playground?transparency=reduce");
  await expect(page.locator(".rc-root")).toHaveAttribute("data-transparency", "reduce");
  const sheet = page.locator(".rc-sheet");
  await expect(sheet).toHaveCSS("backdrop-filter", "none");
  await expect(sheet).toHaveCSS("background-color", "rgb(243, 246, 248)");
  await expectNoAxeViolations(page);
});

test("desktop: the open panel sits beside the chat, not over it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await ask(page);
  await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
  await page.getByRole("button", { name: "Source 1", exact: true }).first().click();
  await expect(panel(page)).toBeVisible();
  await expect
    .poll(async () => {
      const sheet = (await page.locator(".rc-sheet").boundingBox())!;
      const side = (await panel(page).boundingBox())!;
      return sheet.x + sheet.width <= side.x;
    })
    .toBe(true);
});

test("the focused input shows one focus ring, on the input box", async ({ page }) => {
  await page.getByRole("textbox", { name: "Question" }).focus();
  await expect(page.getByRole("textbox", { name: "Question" })).toHaveCSS("outline-style", "none");
  await expect(page.locator(".rc-composer")).toHaveCSS("outline-style", "solid");
});

test("the citation preview is never clipped by the conversation and can be hovered", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await ask(page);
  await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
  // Scroll the first answer line to the top edge of the conversation, then hover its citation.
  await page.locator(".rc-log").evaluate((log) => {
    const cite = log.querySelector(".rc-cite")!;
    log.scrollTop += cite.getBoundingClientRect().top - log.getBoundingClientRect().top - 4;
  });
  const cite = page.getByRole("button", { name: "Source 3", exact: true });
  await cite.hover();
  const preview = page.getByRole("tooltip").filter({ hasText: "Safety Manual FX-8" });
  await expect(preview).toBeVisible();
  const box = (await preview.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(1280);
  // Fully visible: the element at the preview's centre is the preview itself, not the clipping log.
  expect(await preview.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 4));
  })).toBe(true);
  expect(await page.locator(".rc-log").evaluate((log) => log.scrollWidth <= log.clientWidth)).toBe(true);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
  await page.waitForTimeout(300);
  await expect(preview).toBeVisible();
});

test("a long unbroken source title wraps and Close stays in the panel", async ({ page }) => {
  await ask(page);
  await expect(lastAnswer(page)).toHaveAttribute("data-status", "done");
  await page.getByRole("button", { name: "Source 1", exact: true }).first().click();
  await panel(page).locator(".rc-panel-title").evaluate((h) => {
    h.textContent = "ACMEPX4000HydraulicPumpServiceManualRev7FinalApproved2026Edition.pdf";
  });
  const side = (await panel(page).boundingBox())!;
  const close = (await panel(page).getByRole("button", { name: "Close" }).boundingBox())!;
  expect(close.x + close.width).toBeLessThanOrEqual(side.x + side.width);
});
