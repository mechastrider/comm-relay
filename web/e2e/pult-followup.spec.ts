import { test, expect } from "./fixtures";

for (const width of [1240, 390]) {
  test(
    "Pult suggestions and appended article at " + width,
    async ({ page, runtime }, info) => {
      await page.setViewportSize({ width, height: 670 });
      await page.goto(runtime.url + "/#/awards/history");
      const viewer = page.locator("#reward-history-viewer-filter");
      await viewer.click();
      const menu = page.getByRole("listbox");
      await expect(menu).toBeInViewport({ ratio: 1 });
      await expect(menu.getByRole("option")).toHaveCount(3);
      await viewer.fill("pixel");
      await viewer.press("ArrowDown");
      await expect(menu.locator("[aria-selected=true]")).toHaveText(/PixelFox/);
      await page.screenshot({ path: info.outputPath("viewer.png") });
      await viewer.press("Enter");
      await expect(viewer).toHaveValue(/PixelFox/);
      await expect(menu).toHaveCount(0);
      await viewer.fill("night");
      await viewer.press("Escape");
      await expect(viewer).toHaveValue("night");
      await expect(menu).toHaveCount(0);
      await viewer.click();
      await menu.getByRole("option").first().click();
      await expect(viewer).toHaveValue(/Night Owl/);
      await page.goto(runtime.url + "/#/settings/providers");
      const provider = page
        .locator("select")
        .filter({ has: page.locator("option[value=custom]") })
        .first();
      await provider.click();
      await page.screenshot({ path: info.outputPath("provider.png") });
      await page.keyboard.press("Escape");
      await page.goto(runtime.url + "/#/settings/providers/tts");
      const model = page.locator('input[role="combobox"]');
      await model.fill("eleven");
      await expect(menu).toBeInViewport({ ratio: 1 });
      await menu.getByText("eleven_v4_turbo").click();
      await expect(model).toHaveValue("eleven_v4_turbo");
      await model.fill("custom-free-text");
      await expect(menu).toHaveCount(0);
      await expect(model).toHaveValue("custom-free-text");
      const config = await (
        await page.request.get(runtime.url + "/api/config")
      ).json();
      config.ai_messages.dictionaries = [
        { id: "lore", name: "Lore", enabled: true },
        { id: "equipment", name: "Equipment", enabled: false },
      ];
      config.ai_messages.articles = Array.from({ length: 35 }, (_, i) => ({
        id: "article_" + i,
        dictionary_id: "lore",
        title: "Entry " + i,
        aliases: [],
        text: "Definitions " + i,
      }));
      const saved = await page.request.post(
        runtime.url + "/api/config/update",
        { data: config },
      );
      expect(saved.ok(), await saved.text()).toBe(true);
      page.on("dialog", (dialog) => dialog.accept());
      await page.goto(runtime.url + "/?dict-test#/interactive/dictionaries");
      await page.getByRole("button", { name: "Lore (35) Enabled" }).click();
      const filter = page.getByLabel("Search titles and aliases");
      await filter.fill("Entry 14");
      await page.getByRole("button", { name: "Add article" }).click();
      await expect(filter).toHaveValue("");
      const title = page.getByLabel("Article title").last();
      await expect(title).toBeFocused();
      await expect(title).toBeInViewport({ ratio: 1 });
      await expect(
        page.getByRole("button", { name: "Save changes" }),
      ).toBeInViewport();
      await page.screenshot({ path: info.outputPath("article.png") });
      await title.fill("New item");
      await page.getByRole("button", { name: "Add article" }).click();
      await expect(title).toBeFocused();
      await expect(title).toHaveValue("");
      await expect(title).toBeInViewport({ ratio: 1 });
    },
  );
}

test("desktop close restores the edited field on Escape", async ({
  page,
  runtime,
}, info) => {
  test.skip(info.project.name !== "chromium", "Windows WebView2 bridge");
  await page.context().grantPermissions(["local-network-access"], {
    origin: "http://wails.localhost",
  });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "userAgent", { value: "Windows" }),
  );
  const shell = "cmd/comm-relay-desktop/frontend/";
  await page.route("http://wails.localhost/", (route) =>
    route.fulfill({ path: shell + "index.html" }),
  );
  await page.route("http://wails.localhost/bridge.js", (route) =>
    route.fulfill({ path: shell + "bridge.js" }),
  );
  await page.route("http://wails.localhost/message-audio.js", (route) =>
    route.fulfill({ path: shell + "message-audio.js" }),
  );
  await page.route("http://wails.localhost/shared/message-audio.js", (route) =>
    route.fulfill({ path: "web/shared/message-audio.js" }),
  );
  await page.goto("http://wails.localhost/");
  await page.evaluate((url) => {
    Reflect.set(window, "go", {
      main: {
        DesktopAPI: {
          SetDraftPending: (value: boolean) =>
            (document.body.dataset.pending = String(value)),
        },
      },
    });
    Reflect.set(window, "runtime", {
      Quit: () => (document.body.dataset.quit = "true"),
    });
    Reflect.get(window, "openAdmin")(url + "/#/interactive/reactions");
  }, runtime.url);
  const frame = page.frameLocator("#admin");
  await frame.locator("#reaction-gg").click();
  const field = frame.locator("#reaction-form textarea").first();
  await field.fill("Keep me");
  const body = page.locator("body");
  await expect(body).toHaveAttribute("data-pending", "true");
  const ask = () =>
    page.evaluate(() => Reflect.get(window, "requestDraftClose")());
  await ask();
  const dialog = frame.locator("#desktop-close");
  await expect(dialog.getByRole("button", { name: "Stay" })).toBeFocused();
  await page.screenshot({ path: info.outputPath("close.png") });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("Keep me");
  await expect(body).toHaveAttribute("data-pending", "true");
  await ask();
  await ask();
  await dialog.getByRole("button", { name: "Exit without saving" }).click();
  await expect(body).toHaveAttribute("data-quit", "true");
  await expect(body).toHaveAttribute("data-pending", "false");
});
