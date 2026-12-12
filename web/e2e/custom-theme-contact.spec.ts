import { test, expect } from "./fixtures";

test("Archived theme survives opening the contact dialog and can be replaced", async ({ page, runtime }) => {
  await page.route("**/api/config", async route => {
    const response = await route.fetch();
    const config = await response.json();
    config.overlay.presets[0].theme = "cockpit_panel";
    config.admin.time_locale = "ru-RU";
    await route.fulfill({ response, json: config });
  });
  await page.goto(runtime.url + "/?legacy-preset#/studio");
  await page.locator('[data-studio-add-to-obs-action="done"]').click();
  const panel = page.getByRole("radio", { name: "Cockpit Panel · архивная" });
  await expect(panel).toBeChecked();
  const contact = page.getByRole("button", { name: /Обсудить свою тему/ });
  await contact.click();
  const dialog = page.getByRole("dialog", { name: "Своя тема для OBS" });
  await expect(dialog).toBeVisible();
  await page.route("**/api/support/open", route => route.fulfill({ status: 500, json: {} }));
  const request = page.waitForRequest("**/api/support/open");
  await dialog.getByRole("button", { name: "Предложить идею на GitHub" }).click();
  expect((await request).postDataJSON().url).toBe("https://github.com/mechastrider/comm-relay/issues");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(contact).toBeFocused();
  await expect(panel).toBeChecked();
  await expect(page.locator("#studio-publish:visible, #studio-compact-publish:visible")).toBeDisabled();
  await page.getByRole("radio", { name: "MW5 Mercs" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator("#overlay-theme-picker").getByRole("radio")).toHaveCount(5);
  await contact.click();
  await dialog.getByRole("button", { name: "Закрыть" }).click();
  await expect(page.getByRole("radio", { name: "MW5 Mercs" })).toBeChecked();
});

test("About centers the panel and keeps its contact actions reachable", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/about");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const panel = page.locator(".about-panel");
    await expect(panel).toBeVisible();
    const bounds = await panel.boundingBox();
    const workspace = await page.locator("#workspace-about").boundingBox();
    expect(bounds).toBeTruthy();
    expect(Math.abs(bounds!.x + bounds!.width / 2 - workspace!.x - workspace!.width / 2)).toBeLessThan(2);
    expect(bounds!.width).toBeLessThanOrEqual(800);
    if (width === 1440) expect(bounds!.width).toBeGreaterThan(720);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const telegram = panel.getByRole("button", { name: "Write on Telegram" });
    await telegram.scrollIntoViewIfNeeded();
    await expect(telegram).toBeInViewport();
    const donate = panel.getByRole("button", { name: "Support on DonationAlerts" });
    await donate.scrollIntoViewIfNeeded();
    await expect(donate).toBeInViewport();
    const fillsRow = await donate.evaluate(button =>
      Math.abs(button.clientWidth - button.parentElement!.clientWidth) < 4);
    expect(fillsRow).toBe(width === 390);
  }
  await page.route("**/api/support/open", route => route.fulfill({ json: { opened: true } }));
  const request = page.waitForRequest("**/api/support/open");
  await page.getByRole("button", { name: "Support on DonationAlerts" }).click();
  expect((await request).postDataJSON().url).toBe("https://www.donationalerts.com/r/mechastrider");
});
