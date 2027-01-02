import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

async function open(page: Page, url: string) {
  await page.goto(url + "/#/audience/progression");
  await expect(page.locator("#progression-level-new")).toBeEnabled();
}

async function contained(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  expect(box).not.toBeNull();
  const viewport = page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
}

test("progression guards catalog, record and route changes and retains filters", async ({
  page,
  runtime,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, runtime.url);
  const title = page.locator("#progression-level-title");
  await expect(title).toHaveValue(/\S/);
  const original = await title.inputValue();
  await title.fill("Unsaved level");
  await page.locator("#progression-achievement-tab").click();
  await page.locator("#discard-changes-cancel").click();
  await expect(title).toHaveValue("Unsaved level");
  await expect(page.locator("#progression-level-tab")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#progression-level-new").click();
  await page.keyboard.press("Escape");
  await expect(title).toHaveValue("Unsaved level");
  await page.locator("[data-workspace-nav=awards]:visible").click();
  await page.locator("#discard-changes-cancel").click();
  await expect(title).toHaveValue("Unsaved level");
  await page.locator("#progression-achievement-tab").click();
  await page.locator("#discard-changes-confirm").click();
  await expect(page.locator("#progression-level-list")).toHaveCount(0);
  await page
    .locator("#progression-achievement-search")
    .fill("no matching achievement");
  await page
    .locator("#progression-achievement-filter")
    .selectOption("disabled");
  await expect(page.locator("#progression-achievement-empty")).toBeVisible();
  await page.locator("#progression-level-tab").click();
  await expect(title).toHaveValue(original);
  await page.locator("#progression-achievement-tab").click();
  await expect(page.locator("#progression-achievement-search")).toHaveValue(
    "no matching achievement",
  );
  await expect(page.locator("#progression-achievement-filter")).toHaveValue(
    "disabled",
  );
});

test("progression alerts protect drafts on Escape, backdrop and close and save independently @browser", async ({
  page,
  runtime,
}) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  await open(page, runtime.url);
  await page.locator("#progression-level-title").fill("Retained editor draft");
  await page.locator("#progression-alerts-open").click();
  const dialog = page.locator("#progression-alerts-dialog");
  const sound = page.locator("#progression-alert-sound");
  const original = await sound.inputValue();
  await sound.focus();
  await sound.selectOption("chime");
  await page.keyboard.press("Escape");
  await expect(page.locator("#discard-changes-dialog")).toBeVisible();
  await page.locator("#discard-changes-cancel").click();
  await expect(sound).toHaveValue("chime");
  await expect(sound).toBeFocused();
  await page.mouse.click(2, 2);
  await page.locator("#discard-changes-cancel").click();
  await expect(dialog).toBeVisible();
  await page.locator("#progression-alerts-close").click();
  await page.locator("#discard-changes-confirm").click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator("#progression-alerts-open")).toBeFocused();
  await expect(page.locator("#progression-level-title")).toHaveValue(
    "Retained editor draft",
  );
  await page.locator("#progression-alerts-open").click();
  await expect(sound).toHaveValue(original);
  await page.locator("#progression-level-alert-enabled").check();
  const voice = page.getByLabel("Congratulate in the host’s voice");
  await expect(voice).not.toBeChecked();
  await voice.check();
  await page.locator("#progression-level-alert-enabled").uncheck();
  await page.locator("#progression-submit-8").click();
  await expect(page.locator("#progression-settings-status")).toContainText(
    /saved/i,
  );
  await page.locator("#progression-alerts-close").click();
  await expect(page.locator("#progression-level-form")).toContainText(
    "Alerts for this category are disabled",
  );
  const settings = await (
    await page.request.get(runtime.url + "/api/progression/settings")
  ).json();
  expect(settings.level_enabled).toBe(false);
  expect(settings.host_voice).toBe(true);
  await page.locator("#progression-achievement-tab").click();
  await page.locator("#discard-changes-confirm").click();
  await page.locator("#progression-level-tab").click();
  await page.locator("#progression-level-test").click();
  await expect(page.frameLocator("#progression-preview iframe").locator(".alert-progression-level")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#progression-preview")).not.toBeVisible();
  await expect(page.locator("#progression-level-test")).toBeFocused();
});

test("progression errors stay local and retry preserves the settings draft", async ({
  page,
  runtime,
}) => {
  await open(page, runtime.url);
  await page.route("**/api/progression/settings/update", (route) =>
    route.fulfill({ status: 503, json: { error: "Settings unavailable" } }),
  );
  await page.locator("#progression-alerts-open").click();
  await page.locator("#progression-alert-sound").selectOption("chime");
  await page.locator("#progression-submit-8").click();
  await expect(page.locator("#progression-settings-status")).toContainText(
    "Settings unavailable",
  );
  await expect(page.locator("#progression-alert-sound")).toHaveValue("chime");
  await page.unroute("**/api/progression/settings/update");
  await page.locator("#progression-submit-8").click();
  await expect(page.locator("#progression-settings-status")).toContainText(
    /saved/i,
  );
  await page.locator("#progression-alerts-close").click();
  await expect(page.locator("#progression-status")).toHaveCount(0);
});

test("progression compact editor returns to list with draft protection and keyboard focus @browser", async ({
  page,
  runtime,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, runtime.url);
  const first = page.locator('#progression-level-list [role="option"]').first();
  await expect(page.locator("#progression-level-form")).not.toBeVisible();
  await first.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#progression-level-title")).toBeFocused();
  await expect(page.locator("#progression-level-list")).not.toBeVisible();
  await page.locator("#progression-level-title").fill("Mobile draft");
  await page.locator(".progression-workspace .pult-back").click();
  await page.locator("#discard-changes-cancel").click();
  await expect(page.locator("#progression-level-title")).toHaveValue(
    "Mobile draft",
  );
  await page.locator(".progression-workspace .pult-back").click();
  await page.locator("#discard-changes-confirm").click();
  await expect(first).toBeFocused();
  await expect(page.locator("#progression-level-form")).not.toBeVisible();
});

for (const width of [1440, 1100, 1024, 1023, 520, 390]) {
  test(`progression actions and alert footer fit at ${width}px`, async ({
    page,
    runtime,
  }) => {
    await page.setViewportSize({ width, height: width <= 520 ? 600 : 700 });
    await page.addInitScript(() =>
      localStorage.setItem("commRelay.uiLocale", "ru"),
    );
    await open(page, runtime.url);
    if (width <= 1023)
      await page
        .locator('#progression-level-list [role="option"]')
        .first()
        .click();
    await contained(page, "#progression-alerts-open");
    await contained(page, "#progression-submit-1");
    await page
      .locator("#progression-level-buff-quota")
      .scrollIntoViewIfNeeded();
    await contained(page, "#progression-submit-1");
    await page.locator("#progression-alerts-open").click();
    await contained(page, "#progression-submit-8");
    await contained(page, "#progression-alerts-close");
    await page.locator("#progression-alert-duration").scrollIntoViewIfNeeded();
    await contained(page, "#progression-alert-duration");
    await contained(page, "#progression-submit-8");
    const overflowing = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    expect(overflowing).toBe(false);
  });
}

test("progression long catalog scrolls independently and load failure can be retried", async ({
  page,
  runtime,
}) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.route("**/api/progression/levels", (route) =>
    route.fulfill({ status: 503, json: { error: "Levels unavailable" } }),
  );
  await page.goto(runtime.url + "/#/audience/progression");
  await expect(page.locator(".progression-load-status")).toContainText(
    "Levels unavailable",
  );
  await page.unroute("**/api/progression/levels");
  const { levels } = await (
    await page.request.get(runtime.url + "/api/progression/levels")
  ).json();
  await page.route("**/api/progression/levels", (route) =>
    route.fulfill({
      json: {
        levels: [
          ...levels,
          ...Array.from({ length: 40 }, (_, i) => ({
            ...levels[0],
            id: `fixture-${i}`,
            title: `Long catalog level ${i}`,
            min_xp: 10000 + i,
          })),
        ],
      },
    }),
  );
  await page.locator("#progression-retry").click();
  const list = page.locator("#progression-level-list");
  await expect(list.getByRole("option")).toHaveCount(levels.length + 40);
  await list.getByRole("option").first().focus();
  await page.keyboard.press("End");
  await expect(list.getByRole("option").last()).toBeFocused();
  await contained(page, "#progression-alerts-open");
  await contained(page, "#progression-submit-1");
  await page.locator(".progression-maintenance summary").click();
  await page.locator("#progression-reconcile").click();
  await expect(page.locator("#progression-maintenance-status")).not.toBeEmpty();
  await expect(page.locator("#progression-status")).toHaveCount(0);
});

test("streamer copies a character achievement and retains its vector icon @browser", async ({
  page,
  runtime,
}) => {
  await open(page, runtime.url);
  await page.locator("#progression-achievement-tab").click();
  await page.locator("#progression-achievement-new").click();
  const name = page.locator("#progression-achievement-name");
  await name.fill("Frequent visitor");
  await page
    .locator("#progression-achievement-metric")
    .selectOption("character_reply_count");
  await expect(
    page.locator("#progression-achievement-condition"),
  ).toContainText("Any character");
  await page.locator("#progression-achievement-icon").setInputFiles({
    name: "badge.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="gold"/></svg>',
    ),
  });
  await expect(page.locator(".achievement-icon-previews img")).toHaveCount(2);
  await page.locator("#progression-submit-5").click();
  await expect(page.locator("#progression-achievement-list")).toContainText(
    "Frequent visitor",
  );
  await page.getByRole("button", { name: "Create a copy" }).click();
  await name.fill("Frequent visitor II");
  await page.locator("#progression-achievement-target").fill("10");
  await page.locator("#progression-submit-5").click();
  await expect(page.locator("#progression-achievement-list")).toContainText(
    "Frequent visitor II",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator("#progression-achievement-tab").click();
  await page.getByRole("option", { name: /Frequent visitor II/ }).click();
  await expect(
    page.locator(".achievement-icon-previews img").first(),
  ).toBeVisible();
  await expect(name).toHaveValue("Frequent visitor II");
  await page.getByRole("button", { name: "Remove icon" }).click();
  await page.locator("#progression-submit-5").click();
  const response = await page.request.get(
    runtime.url + "/api/progression/achievements",
  );
  const { achievements } = await response.json();
  expect(
    achievements.find((a: { name: string }) => a.name === "Frequent visitor")
      .icon_asset,
  ).toMatch(/\.svg$/);
  expect(
    achievements.find((a: { name: string }) => a.name === "Frequent visitor II")
      .icon_asset,
  ).toBeFalsy();
});

test("operator saves a fixed cast and sees current character names @browser", async ({
  page,
  runtime,
}) => {
  const config = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  const cast = ["jake", "ryana", "fahad", "malthus", "bounty_hunter", "rom"];
  config.ai_messages.characters = cast.map((id) => ({
    id,
    label: id.toUpperCase(),
    voice_id: "voice",
    default_delivery: "neutral",
    images: [{ id: "portrait", asset: "asset_test.png" }],
  }));
  const saveCatalog = async () => {
    const response = await page.request.post(
      runtime.url + "/api/config/update?ai_section=characters",
      { data: config },
    );
    expect(response.ok(), await response.text()).toBeTruthy();
  };
  await saveCatalog();
  await page.reload();
  await open(page, runtime.url);
  await page.locator("#progression-achievement-tab").click();
  await page.locator("#progression-achievement-new").click();
  await page.locator("#progression-achievement-name").fill("На всех частотах");
  await page
    .locator("#progression-achievement-metric")
    .selectOption("character_reply_list");
  const subjects = page.locator("#progression-achievement-subjects");
  await expect(subjects.getByRole("option", { name: "FAHAD" })).toHaveCount(1);
  await subjects.selectOption(cast);
  await expect(page.locator("#progression-achievement-target")).toHaveValue(
    "6",
  );
  await page.locator("#progression-submit-5").click();
  const rule = page.getByRole("option", { name: /На всех частотах/ });
  await expect(rule).toContainText("FAHAD");
  config.ai_messages.characters[2].label = "Engineer";
  config.ai_messages.characters.push({
    ...config.ai_messages.characters[0],
    id: "extra",
    label: "Seventh",
  });
  await saveCatalog();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator("#progression-achievement-tab").click();
  await expect(rule).toContainText("Engineer");
  await rule.click();
  await expect(subjects).toHaveValues(cast);
  await expect(page.locator("#progression-achievement-target")).toHaveValue(
    "6",
  );
});

test("operator saves an AI response condition with a character-scoped image @browser", async ({
  page,
  runtime,
}) => {
  const cfg = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  cfg.ai_messages.characters = ["pilot", "engineer"].map((id) => ({
    id,
    label: id.toUpperCase(),
    voice_id: "voice",
    default_delivery: "neutral",
    images: [
      {
        id: id + "-image",
        description: id + " portrait",
        asset: "asset_test.png",
      },
    ],
  }));
  const saved = await page.request.post(
    runtime.url + "/api/config/update?ai_section=characters",
    { data: cfg },
  );
  expect(saved.ok(), await saved.text()).toBeTruthy();
  await page.reload();
  await open(page, runtime.url);
  await page.locator("#progression-achievement-tab").click();
  await page.locator("#progression-achievement-new").click();
  await page.locator("#progression-achievement-name").fill("Repair invoice");
  await page
    .locator("#progression-achievement-metric")
    .selectOption("ai_response_count");
  const character = page.getByLabel("Character", { exact: true });
  const image = page.getByLabel("Character image", { exact: true });
  await character.selectOption("pilot");
  await image.selectOption("pilot-image");
  await page.setViewportSize({ width: 390, height: 844 });
  await character.selectOption("engineer");
  await expect(image).toHaveValue("");
  await expect(image.locator("option")).toHaveText([
    "Any",
    "engineer portrait",
  ]);
  await image.selectOption("engineer-image");
  // Reload only after the save-triggered status refresh has finished.
  const refreshed = page.waitForResponse(response => response.url().endsWith("/api/progression/status"));
  const created = page.waitForResponse(response => response.url().endsWith("/api/progression/achievements/create"));
  await page.locator("#progression-submit-5").click();
  expect((await created).ok()).toBeTruthy();
  await (await refreshed).finished();
  const rule = page.getByRole("option", { name: /Repair invoice/ });
  await page.reload();
  await page.locator("#progression-achievement-tab").click();
  await expect(rule).toContainText("engineer portrait");
  await rule.click();
  await expect(image).toHaveValue("engineer-image");
});

for (const width of [390, 1440]) {
  test("unsaved progression checks stay local at width " + width, async ({page, runtime}, info) => {
    await page.setViewportSize({width, height: 760});
    await open(page, runtime.url);
    const traffic: string[] = [];
    page.on("websocket", socket => traffic.push(socket.url()));
    page.on("request", request => {
      if (request.method() === "POST" && request.url().includes("/api/progression/")) traffic.push(request.url());
    });
    const dialog = page.locator("#progression-preview");
    const card = page.frameLocator("#progression-preview iframe");
    for (const kind of ["level", "achievement"]) {
      if (kind === "achievement") {
        await page.locator("#progression-achievement-tab").click();
        await page.locator("#discard-changes-confirm").click();
      }
      await page.locator("#progression-" + kind + "-new").click();
      const input = page.locator(kind === "level" ? "#progression-level-title" : "#progression-achievement-name");
      await input.fill("Draft " + kind);
      await page.locator("#progression-" + kind + "-test").click();
      await expect(card.getByText("Draft " + kind)).toBeVisible();
      await contained(page, "#progression-preview");
      await contained(page, "#progression-preview iframe");
      await dialog.screenshot({path: info.outputPath(kind + "-preview.png")});
      await dialog.locator("footer button").first().click();
      await expect(card.locator(".alert-splash")).toHaveCount(1);
      await dialog.locator("footer button").last().click();
      await expect(input).toHaveValue("Draft " + kind);
    }
    expect(traffic).toEqual([]);
  });
}

test("achievement collections retain secret prerequisites and edit the derived target", async ({
  page,
  runtime,
}, info) => {
  const response = await page.request.post(
    runtime.url + "/api/progression/achievements/create",
    {
      data: {
        id: "hidden_leaf",
        name: "Hidden leaf",
        secret: true,
        enabled: true,
        metric: "message_count",
        target: 99,
      },
    },
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, runtime.url);
  await page.locator("#progression-achievement-tab").click();
  await page.locator("#progression-achievement-new").click();
  await page.locator("#progression-achievement-name").fill("Test collection");
  const metric = page.locator("#progression-achievement-metric");
  await metric.selectOption("achievement_all");
  const subjects = page.locator("#progression-achievement-subjects");
  await subjects.focus();
  await expect(subjects).toBeFocused();
  await subjects.selectOption(["achievement_on_point", "hidden_leaf"]);
  await subjects.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("collection-desktop.png") });
  await expect(page.locator("#progression-achievement-target")).toHaveValue(
    "2",
  );
  await expect(
    page.locator("#progression-achievement-repeatable"),
  ).toBeDisabled();
  await page.locator("#progression-submit-5").click();
  const rule = page
    .locator("#progression-achievement-list [role=option]")
    .filter({ hasText: "Test collection", hasNotText: "Parent" });
  await expect(rule).toContainText("Hidden leaf");
  const collectionID = await page
    .locator("#progression-achievement-id")
    .inputValue();
  const parent = await page.request.post(
    runtime.url + "/api/progression/achievements/create",
    {
      data: {
        id: "parent",
        name: "Parent",
        enabled: true,
        metric: "achievement_all",
        subject_ids: [collectionID],
      },
    },
  );
  expect(parent.ok(), await parent.text()).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator("#progression-achievement-tab").click();
  await rule.click();
  await expect(metric).toHaveValue("achievement_all");
  await expect(subjects).toHaveValues(["hidden_leaf", "achievement_on_point"]);
  await expect(
    subjects.getByRole("option", { name: /Test collection/ }),
  ).toHaveCount(0);
  await subjects.selectOption(["parent"]);
  await page.locator("#progression-submit-5").click();
  await page.locator("#discard-changes-confirm").click();
  await expect(page.locator("#collection-error")).toBeVisible();
  await subjects.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("collection-narrow.png") });
  await subjects.selectOption(["hidden_leaf"]);
  await page.locator("#progression-submit-5").click();
  await page.locator("#discard-changes-confirm").click();
  await expect(page.locator("#progression-status")).toContainText(/saved/i);
  await page.reload();
  await page.locator("#progression-achievement-tab").click();
  await rule.click();
  await expect(subjects).toHaveValues(["hidden_leaf"]);
  await expect(page.locator("#progression-achievement-target")).toHaveValue(
    "1",
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(runtime.url + "/#/audience");
  await page.locator("#audience-viewers-table-body tr").first().getByRole("button").click();
  const progress = page.locator(".audience-detail__progression");
  await expect(progress).toContainText("Test collection · earned 0 of 1");
  await expect(progress).not.toContainText("Hidden leaf");
});
