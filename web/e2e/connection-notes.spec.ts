import { test, expect } from "./fixtures";

test("Connection notes follow the YouTube draft and guard navigation", { tag: "@browser" }, async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/settings/platforms/youtube");
  const notes = page.locator("#connections-youtube-panel details");
  const summary = notes.locator("summary");
  await expect(summary).toHaveText("Connection details");
  await expect(notes).not.toHaveAttribute("open");
  await summary.press("Enter");
  await expect(summary).toHaveCSS("outline-style", "solid");
  await expect(notes).toContainText("Simple mode");
  await expect(page.locator("[data-section-save]")).toBeDisabled();

  const mode = page.locator("#youtube-connection-mode");
  await mode.selectOption("api");
  await expect(notes.locator("ul")).toBeVisible();
  await expect(notes).toContainText("Google Cloud");
  await expect(notes).not.toContainText("Simple mode");
  await expect(page.locator('[data-i18n="conn.youtubeSimpleHint"]')).toBeHidden();
  const link = notes.getByRole("link", { name: "Open diagnostics" });
  await link.click();
  await page.locator("#discard-changes-cancel").click();
  await expect(mode).toHaveValue("api");
  await mode.selectOption("page");
  await expect(notes).toContainText("Simple mode");
  await link.click();
  await expect(page.locator("#settings-diagnostics-body")).toBeVisible();
});

for (const locale of ["ru-RU", "en-GB"]) {
  test("Connection notes fit platform and About pages in " + locale, async ({ page, runtime }) => {
    if (locale === "ru-RU") {
      await page.route("**/api/config", async (route) => {
        const response = await route.fetch();
        const config = await response.json();
        config.admin.time_locale = locale;
        await route.fulfill({ response, json: config });
      });
      await page.reload();
    }
    await expect(page.locator("html")).toHaveAttribute("lang", locale.slice(0, 2));
    for (const [route, text] of [
      ["settings/platforms/twitch", "IRC"],
      ["settings/platforms/youtube", "Simple"],
      ["settings/platforms/vk", "VK Live"],
      ["settings/platforms/goodgame", "GoodGame v2"],
      ["about", "config.pre-migration.json"],
    ]) {
      await page.goto(runtime.url + "/#/" + route);
      const notes = page.locator(".connection-notes:visible");
      await expect(notes.locator("summary")).toHaveText(route === "about"
        ? locale === "ru-RU" ? "Локальная работа и безопасность" : "Local access and security"
        : locale === "ru-RU" ? "Особенности подключения" : "Connection details");
      await notes.locator("summary").press("Space");
      await expect(notes.locator("ul")).toContainText(text);
      await expect(notes.locator("ul")).toBeVisible();
      for (const [width, height] of [[1100, 760], [800, 600], [390, 844]]) {
        await page.setViewportSize({ width, height });
        const last = route === "about" ? notes.locator("li").last() : notes.getByRole("link");
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport();
        await expect.poll(() => notes.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
        if (route !== "about") await expect(page.locator("[data-section-save]")).toBeInViewport();
      }
    }
  });
}
