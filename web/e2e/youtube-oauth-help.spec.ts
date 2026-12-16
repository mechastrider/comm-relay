import { test, expect } from "./fixtures";

test("YouTube OAuth help uses the configured callback and preserves the draft", { tag: "@browser" }, async ({ page, runtime }) => {
  await page.route("**/api/config", async route => {
    const response = await route.fetch();
    const config = await response.json();
    config.server_port = 18765;
    await route.fulfill({ response, json: config });
  });
  const links: string[] = [];
  await page.route("**/api/support/open", async route => {
    links.push(route.request().postDataJSON().url);
    await route.fulfill({ json: { opened: true } });
  });
  await page.goto(runtime.url + "/?help#/settings/platforms/youtube");
  const mode = page.locator("#youtube-connection-mode");
  await expect(mode).toHaveValue("page");
  const help = page.getByRole("button", { name: "How to set up OAuth" });
  await expect(help).toBeHidden();
  await mode.selectOption("api");
  const client = page.locator("#youtube-client-id");
  await client.fill("draft-client");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {value: {
      writeText: async (text: string) => { document.body.dataset.copied = text; },
    }});
  });
  await help.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Set up Google OAuth for YouTube" });
  const uri = "http://127.0.0.1:18765/oauth/youtube/callback";
  await expect(dialog.locator("code")).toHaveText(uri);
  await dialog.getByRole("button", { name: "Copy redirect URI" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-copied", uri);
  const paths = ["projectcreate", "apis/library/youtube.googleapis.com", "auth/branding", "auth/audience", "auth/scopes", "auth/clients"];
  const buttons = dialog.locator(".about-actions button");
  await expect(buttons).toHaveCount(paths.length);
  for (const button of await buttons.all()) {
    await Promise.all([page.waitForResponse("**/api/support/open"), button.click()]);
  }
  expect(links).toEqual(paths.map(path => "https://console.cloud.google.com/" + path));
  await page.keyboard.press("Escape");
  await expect(help).toBeFocused();
  await expect(client).toHaveValue("draft-client");
  await expect(page.locator("[data-section-save]")).toBeEnabled();
});

test("Russian OAuth help keeps manual fallbacks and close action reachable", async ({ page, runtime }) => {
  await page.route("**/api/config", async route => {
    const response = await route.fetch();
    const config = await response.json();
    config.admin.time_locale = "ru-RU";
    await route.fulfill({ response, json: config });
  });
  await page.route("**/api/support/open", route => route.fulfill({status: 500, json: {}}));
  await page.goto(runtime.url + "/?help#/settings/platforms/youtube");
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {value: undefined}));
  await page.locator("#youtube-connection-mode").selectOption("api");
  await page.getByRole("button", { name: "Как настроить OAuth" }).click();
  const dialog = page.getByRole("dialog", { name: "Настройка Google OAuth для YouTube" });
  await dialog.getByRole("button", { name: "Открыть Clients" }).click();
  await expect(dialog.getByRole("alert")).toContainText("https://console.cloud.google.com/auth/clients");
  await dialog.getByRole("button", { name: "Копировать адрес" }).click();
  await expect(dialog.getByRole("status")).toContainText("вручную");
  const close = dialog.getByRole("button", { name: "Закрыть" });
  for (const [width, height] of [[1100, 760], [800, 600], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const body = dialog.locator(".dialog-body");
    await expect.poll(() => body.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await dialog.locator("li").last().scrollIntoViewIfNeeded();
    await expect(dialog.locator("li").last()).toBeInViewport();
    await expect(close).toBeInViewport();
  }
  await close.click();
  await expect(dialog).toBeHidden();
});
