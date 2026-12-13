import { test, expect } from "./fixtures";

test("Pult guards draft transitions and preserves catalog context", async ({
  page,
  runtime,
}) => {
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto(runtime.url + "/#/interactive/reactions/actions");
  await expect(page.locator("#interactive-commands-tab")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const grip = page.getByRole("separator", { name: "List width" });
  const initial = Number(await grip.getAttribute("aria-valuenow"));
  await grip.press("ArrowRight");
  await expect(grip).toHaveAttribute("aria-valuenow", String(initial + 16));
  await page.locator("#commands-search").fill("demo");
  await page.locator("#commands-create-button").click();
  const field = page.locator("#command-trigger-input");
  await field.fill("demopult");
  const awards = page.locator('[data-workspace-nav="awards"]:visible');
  await awards.click();
  await expect(page.locator("#discard-changes-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#discard-changes-dialog")).not.toBeVisible();
  await expect(field).toHaveValue("demopult");
  await page.route(
    "**/api/commands/create",
    (route) =>
      route.fulfill({
        status: 422,
        json: { error: "Rejected", fields: { trigger: "Already exists" } },
      }),
    { times: 1 },
  );
  await awards.click();
  await page.locator("#save-and-continue").click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("demopult");
  await awards.click();
  await page.locator("#save-and-continue").click();
  await expect(page.locator("#workspace-awards")).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(field).toHaveValue("demopult");
  await expect(grip).toHaveAttribute("aria-valuenow", String(initial + 16));
  await page.locator("#commands-search").fill("demo");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#commands-list [role=option]").first().click();
  await field.fill("demopult2");
  await page.locator(".pult-back").click();
  await page.locator("#discard-changes-confirm").click();
  await expect(page.locator("#commands-search")).toHaveValue("demo");
  await page.locator(".pult-menu").click();
  await page.locator("#pult-drawer [data-workspace-nav=awards]").click();
  await expect(page.locator("#awards-list-region")).toBeVisible();
  await page.locator("#awards-create-button").click();
  await page.locator("#award-name-input").fill("Narrow Pult");
  await page.locator("#award-splash-input").fill("Thank you {viewer}");
  await page.locator("#award-points-input").fill("42");
  await page.locator(".pult-back").click();
  await page.locator("#save-and-continue").click();
  await expect(page.locator('#awards-list [aria-selected="true"]')).toContainText("Narrow Pult");
});

test("Pult isolates settings leaves and preserves edited values on failure", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/settings/network");
  await page.locator("#server-port").fill("18888");
  await page.route("**/api/config/update?partial=1", (r) => r.abort(), {
    times: 1,
  });
  await page.locator("#settings-providers-tab").click();
  await page.locator("#save-and-continue").click();
  await expect(page.locator("#server-port")).toHaveValue("18888");
  await expect(page.locator(".pult-actions .field-error")).toBeVisible();
  await page.locator("#settings-providers-tab").click();
  await page.locator("#discard-changes-confirm").click();
  const model = page.locator("#ai-settings-panel input[type=text]").nth(1);
  await model.fill("draft-model");
  await page.locator("#settings-tts-tab").click();
  await page.locator("#discard-changes-cancel").click();
  await expect(model).toHaveValue("draft-model");
  await page.locator(".pult-actions button[type=button]").last().click();
  await page.locator("#discard-changes-confirm").click();
  await expect(model).not.toHaveValue("draft-model");
});

for (const width of [1100, 800, 390]) {
  test(
    "Pult editor actions stay reachable at " + width,
    async ({ page, runtime }) => {
      await page.setViewportSize({
        width,
        height: width === 800 ? 600 : width === 390 ? 844 : 760,
      });
      await page.route("**/api/config", async (route) => {
        const response = await route.fetch();
        const config = await response.json();
        config.admin.time_locale = "ru-RU";
        await route.fulfill({ response, json: config });
      });
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", "ru");
      for (const route of [
        "interactive/commands",
        "awards",
        "settings/network",
        "settings/providers",
        "settings/providers/tts",
      ]) {
        await page.goto(runtime.url + "/#/" + route);
        const kind =
          route === "awards"
            ? "awards"
            : route === "interactive/commands"
              ? "commands"
              : "";
        if (kind && width === 390)
          await page.locator("#" + kind + "-create-button").click();
        const save = page.locator(".pult-actions button[type=submit]");
        await expect(save).toBeInViewport({ ratio: 1 });
        await expect(save).toHaveCSS(
          "min-height",
          width === 390 ? "44px" : "38px",
        );
        const body = page
          .locator(
            ".pult-detail .audience-catalog-editor__body,.pult-detail .settings-section__body,.pult-detail .ai-fields",
          )
          .first();
        await body.evaluate((el) => (el.scrollTop = el.scrollHeight));
        await expect(save).toBeInViewport({ ratio: 1 });
        expect(
          await body.evaluate((el) => el.scrollWidth - el.clientWidth),
        ).toBeLessThanOrEqual(2);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
      }
    },
  );
}

test("Pult saves just the current dictionary before creating another", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/interactive/dictionaries");
  const add = page.getByRole("button", { name: "Add dictionary" });
  const name = page.getByRole("textbox", { name: "Dictionary name" });
  await add.click();
  await name.fill("First Pult");
  await add.click();
  await page.locator("#save-and-continue").click();
  await expect(name).not.toHaveValue("First Pult");
  await name.fill("Second Pult");
  const saved = page.waitForResponse((response) =>
    response.url().endsWith("/api/config/update?ai_section=dictionaries"),
  );
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(
    page.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeDisabled();
  const data = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  expect(
    data.ai_messages.dictionaries.map((d: { name: string }) => d.name),
  ).toEqual(expect.arrayContaining(["First Pult", "Second Pult"]));
});

test("Pult recalls routes, protects Back and respects direct links", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/audience/history");
  await expect(page).toHaveURL(runtime.url + "/#/awards/history");
  const nav = (item: string) =>
    page.locator("[data-workspace-nav=" + item + "]:visible");
  await nav("interactive").click();
  await nav("awards").click();
  await expect(page).toHaveURL(runtime.url + "/#/awards/history");
  await nav("awards").click();
  await expect(page).toHaveURL(runtime.url + "/#/awards");
  await page.locator("#awards-create-button").click();
  await page.locator("#award-name-input").fill("Back test");
  await expect(page.locator("#footer-settings-state")).toHaveClass(/settings-state--dirty/);
  await page.keyboard.press("Alt+ArrowLeft");
  await page.locator("#discard-changes-cancel").click();
  await expect(page.locator("#discard-changes-dialog")).not.toBeVisible();
  await expect(page.locator("#award-name-input")).toHaveValue("Back test");
  await page.keyboard.press("Alt+ArrowLeft");
  await page.locator("#discard-changes-confirm").click();
  await expect(page).toHaveURL(runtime.url + "/#/awards/history");
  await page.keyboard.press("Alt+ArrowRight");
  await expect(page).toHaveURL(runtime.url + "/#/awards");
});

test("Pult search opens the server leaf and a concurrent proxy edit survives", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/settings");
  const search = page.getByRole("searchbox", { name: "Find a setting" });
  await search.fill("port");
  await page.locator("#settings-network-tab").click();
  await page.locator("#server-port").fill("18888");
  const config = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  config.network.socks5.address = "127.0.0.1:10080";
  const update = await page.request.post(
    runtime.url + "/api/config/update?partial=1",
    { data: { network: config.network } },
  );
  expect(update.ok()).toBe(true);
  await page.locator("[data-section-save]").click();
  await expect(
    page.locator(".pult-page .pult-actions [role=status]"),
  ).toHaveText("Section saved.");
  const saved = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  expect(saved.network.socks5.address).toBe("127.0.0.1:10080");
  expect(saved.server_port).toBe(18888);
});
