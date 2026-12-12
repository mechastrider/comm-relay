import { test, expect } from "./fixtures";

test("Cancel and confirm simulator resets @simulator", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/simulator/");
  const dock = await page.context().newPage();
  const overlay = await page.context().newPage();
  await dock.goto(runtime.url + "/dock/messages");
  await overlay.goto(runtime.url + "/overlay");
  const status = page.getByRole("status");
  const viewer = page.getByRole("button", { name: "Reset viewer" });
  const all = page.getByRole("button", { name: "Reset entire simulation" });
  const resets: unknown[] = [];
  page.on("request", request => {
    if (request.url().endsWith("/api/simulator/reset")) resets.push(request.postDataJSON());
  });
  await page.locator("#actor").selectOption("boris");
  await page.locator("#nickname").fill("Test");
  await page.locator("#message").fill("hello");
  await page.locator("form button[type=submit]").first().click();
  await expect(status).toContainText("hello");
  for (const surface of [dock, overlay]) {
    await expect(surface.getByText("hello", { exact: true }).first()).toBeVisible();
  }
  page.once("dialog", dialog => dialog.dismiss());
  await viewer.click();
  expect(resets).toHaveLength(0);
  page.once("dialog", dialog => dialog.accept());
  await viewer.click();
  await expect(status).toContainText("Boris");
  for (const surface of [dock, overlay]) {
    await expect(surface.getByText("hello", { exact: true })).toHaveCount(0);
    await surface.close();
  }
  await expect(page.locator("#nickname")).toHaveValue("Test");
  await page.setViewportSize({ width: 340, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  page.once("dialog", dialog => dialog.dismiss());
  await all.click();
  expect(resets).toHaveLength(1);
  page.once("dialog", dialog => dialog.accept());
  await all.click();
  await expect(status).toContainText("Simulation reset");
  await expect(page.locator("#nickname")).toHaveValue("");
  expect(resets).toEqual([
    { scope: "viewer", actor: "boris", confirmed: true },
    { scope: "all", confirmed: true },
  ]);
  await page.locator("#unlock-form button").click();
  await expect(status).toContainText("Achievement unlocked");
});
