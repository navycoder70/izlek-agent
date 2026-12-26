import { test, expect } from "@playwright/test";
test("approval, evidence, configuration and guardrails", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#yes")).toBeVisible();
  await page.waitForTimeout(350);
  if (process.env.SHOTS)
    await page.screenshot({ path: "docs/demo.png", fullPage: true });
  await page.click("#yes");
  await expect(page.locator("#output")).toContainText("DEMO-MK-104");
  await page.uncheck("[value=draft]");
  await page.fill("#name", "Ajan 1");
  await page.click("#save");
  await page.click("#reset");
  await page.click("#open");
  await page.locator(".saved").first().click();
  await expect(page.locator("#status")).toContainText("İzin yok");
  await page.click("#tests");
  await expect(page.locator(".case")).toHaveCount(20);
});
test("mobile English, rejection and report", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./?lang=en");
  await page.click("#no");
  await expect(page.locator("#output")).toContainText("No draft");
  await page.click("#how");
  await expect(page.locator("dialog")).toContainText("Incorrect predictions");
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
