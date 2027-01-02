import { test, expect, selectWorkspaceTab } from "./fixtures";

test("settings merge concurrent edits but retain a conflicting draft", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/settings/data");
  const name = page.locator("#streamer-display-name");
  const save = page.locator("[data-section-save]");
  const config = async () =>
    (await page.request.get(runtime.url + "/api/config")).json();
  const external = async (data: Record<string, unknown>) => {
    const response = await page.request.post(
      runtime.url + "/api/config/update?partial=1",
      { data },
    );
    expect(response.ok(), await response.text()).toBe(true);
  };
  await name.fill("Local");
  await external({ activity_xp: 4 });
  await save.click();
  await expect
    .poll(config)
    .toMatchObject({ streamer_display_name: "Local", activity_xp: 4 });
  await expect(page.locator("#activity-xp")).toHaveValue("4");
  await name.fill("Draft");
  await external({ streamer_display_name: "Remote" });
  await save.click();
  await expect(page.locator(".pult-actions")).toContainText("another window");
  await expect(name).toHaveValue("Draft");
  expect(await config()).toMatchObject({ streamer_display_name: "Remote" });
});

test("direct hash navigation can be cancelled and replayed once @browser", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/settings/data");
  const name = page.locator("#streamer-display-name");
  await name.fill("Draft");
  const jump = () =>
    page.evaluate(() => {
      location.hash = "/about";
    });
  await jump();
  await page.locator("#discard-changes-cancel").click();
  await expect(page).toHaveURL(runtime.url + "/#/settings/data");
  await expect(name).toHaveValue("Draft");
  await jump();
  await page.locator("#save-and-continue").click();
  await expect(page).toHaveURL(runtime.url + "/#/about");
  await page.goBack();
  await expect(name).toHaveValue("Draft");
  await page.goForward();
  await expect(page).toHaveURL(runtime.url + "/#/about");
});

test("a dirty level stays open when collapsing to a single pane @browser", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/audience/progression");
  const title = page.locator("#progression-level-title");
  await title.fill("Changed title");
  await page.setViewportSize({ width: 390, height: 700 });
  await expect(title).toBeInViewport();
  await expect(title).toHaveValue("Changed title");
  await page.locator(".progression-workspace .pult-back").click();
  await page.locator("#discard-changes-cancel").click();
  await expect(title).toBeVisible();
});

test("dictionary edits survive filtering and reveal a collapsed invalid reference", async ({
  page,
  runtime,
}) => {
  const config = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  config.ai_messages.dictionaries = [
    { id: "lore", name: "Lore", enabled: true },
  ];
  config.ai_messages.articles = [
    {
      id: "entry",
      dictionary_id: "lore",
      title: "Original",
      aliases: [],
      text: "Old",
    },
  ];
  const response = await page.request.post(runtime.url + "/api/config/update", {
    data: config,
  });
  expect(response.ok(), await response.text()).toBe(true);
  await page.goto(runtime.url + "/?dict#/interactive/dictionaries");
  await page.getByRole("button", { name: "Lore (1) Enabled" }).click();
  await page.getByLabel("Search titles and aliases").fill("Original");
  const row = page.locator("details").filter({ hasText: "Original" });
  await row.locator("summary").click();
  const title = page.getByLabel("Article title");
  await title.selectText();
  await title.pressSequentially("Renamed");
  await expect(title).toHaveValue("Renamed");
  const ref = page.getByLabel("Reference text");
  await ref.fill("");
  await page
    .locator("details[open] summary")
    .filter({ hasText: "Renamed" })
    .click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(ref).toBeFocused();
  await expect(ref).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator(".pult-detail")).not.toContainText(
    "ai_messages.articles",
  );
});

test("an unannounced task guards reload across workspaces without publishing", async ({
  page,
  runtime,
}) => {
  const guarded = () =>
    page.evaluate(
      () =>
        !window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    );
  await selectWorkspaceTab(page, "live", "contracts");
  const title = page.locator("#live-contract-title");
  await title.fill("Draft only");
  await page.goto(runtime.url + "/#/about");
  await expect(page.locator("#live-contract-title")).not.toBeAttached();
  await expect.poll(guarded).toBe(true);
  await page.goBack();
  await expect(title).toHaveValue("Draft only");
  await title.fill("");
  await expect.poll(guarded).toBe(false);
});

test("dock keeps names and actions reachable @browser", async ({
  page,
  runtime,
}, info) => {
  await page.route("**/api/messages/recent?*", (route) =>
    route.fulfill({
      json: {
        messages: ["twitch", "youtube", "goodgame"].map((platform, i) => ({
          platform,
          id: String(i + 1),
          username: "LongViewerName",
          user_id: "viewer",
          message: "Message",
          timestamp: new Date().toISOString(),
        })),
      },
    }),
  );
  await page.goto(runtime.url + "/dock/messages");
  const users = page.locator(".message-list__user");
  await expect(users).toHaveCount(3);
  for (const width of [300, 320, 321, 360, 390, 460, 600]) {
    await page.setViewportSize({ width, height: 720 });
    await expect
      .poll(() =>
        users.evaluateAll((items) =>
          Math.min(...items.map((item) => item.clientWidth)),
        ),
      )
      .toBeGreaterThan(55);
    const buttons = page.locator(".message-list__actions button");
    await expect(buttons).toHaveCount(12);
    expect(
      await buttons.evaluateAll((items) =>
        items.every((item) => {
          const r = item.getBoundingClientRect();
          return item.contains(
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
          );
        }),
      ),
    ).toBe(true);
    if (width === 300 || width === 460)
      await page.screenshot({
        path: info.outputPath("dock-" + width + ".png"),
      });
  }
});

test("settings search uses localized field labels", async ({
  page,
  runtime,
}) => {
  for (const [locale, terms] of [
    [
      "ru-RU",
      {
        ключ: "providers",
        модель: "providers",
        пауза: "speech",
        "контекст стрима": "speech",
        модерация: "speech", профиль: "speech",
        "голосовой диалог": "speech", "окно продолжения": "speech",
        пароль: "proxy",
        порт: "network",
        XP: "data",
      },
    ],
    [
      "en-GB",
      { key: "providers", model: "providers", port: "network", xp: "data" },
    ],
  ] as const) {
    const config = await (
      await page.request.get(runtime.url + "/api/config")
    ).json();
    config.admin.time_locale = locale;
    expect(
      (
        await page.request.post(runtime.url + "/api/config/update", {
          data: config,
        })
      ).ok(),
    ).toBe(true);
    await page.goto(runtime.url + "/?" + locale + "#/settings/data");
    for (const [term, section] of Object.entries(terms)) {
      await page.locator(".pult-tree input").fill(term);
      await expect(
        page.locator("#settings-" + section + "-tab"),
        term,
      ).toBeVisible();
    }
  }
});

test("guarded save puts focus on the invalid speech setting @browser", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/settings/speech");
  const input = page.locator('#ai-settings-panel input[max="20"]').first();
  await input.fill("25");
  await page.locator("#settings-data-tab").click();
  await page.locator("#save-and-continue").click();
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(input).toBeInViewport();
  await expect(input).toHaveValue("25");
});

test("compact tabs and fourth connector have independent accessible controls", async ({
  page,
  runtime,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let connected = false;
  await page.route("**/api/diagnostics", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.connectors.twitch = { enabled: true, state: "connected" };
    json.connectors.youtube = { enabled: true, state: "connecting" };
    json.connectors.goodgame = {
      enabled: true,
      state: connected ? "connected" : "reconnecting",
    };
    await route.fulfill({ response, json });
  });
  await page.goto(runtime.url + "/?narrow#/interactive/commands");
  const menu = page.locator("#workspace-interactive .pult-more");
  await expect(menu).toBeVisible();
  await expect(page.locator('[role="tablist"] select')).toHaveCount(0);
  await expect(page.locator("#connector-issues")).toHaveText("1");
  await expect(page.locator("#connector-issues")).toBeInViewport({ ratio: 1 });
  await menu.selectOption("history");
  await expect(page.locator("#interactive-history-tab")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#interactive-commands-tab")).toBeFocused();
  connected = true;
  await expect(page.locator("#connector-issues")).toHaveCount(0);
});

test("save status fits intermediate widths in both languages @browser", async ({
  page,
  runtime,
}) => {
  for (const locale of ["ru-RU", "en-GB"]) {
    await page.request.post(runtime.url + "/api/config/update?partial=1", {
      data: { admin: { time_locale: locale } },
    });
    await page.goto(runtime.url + "/?" + locale + "#/settings/data");
    const status = page.locator("#footer-settings-state");
    await page.locator("#streamer-display-name").fill(locale);
    for (const width of [860, 861, 900, 990]) {
      await page.setViewportSize({ width, height: 700 });
      await expect(status).toBeInViewport({ ratio: 1 });
    }
    await page.locator("[data-section-save]").click();
    await expect(status).toHaveClass(/settings-state--saved/);
    await expect(status).toBeInViewport({ ratio: 1 });
  }
});

test("Studio preview fits its pane after narrowing and on direct entry @browser", async ({
  page,
  runtime,
}) => {
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto(runtime.url + "/#/studio/chat");
  await page.locator('[data-studio-add-to-obs-action="done"]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  const sources = {
    chat: "/overlay",
    leaderboard: "/overlay/leaderboard",
    alerts: "/overlay/alert",
    recap: "/overlay/recap",
    effects: "/overlay/effects/",
  };
  const previewReady = async (entry: keyof typeof sources) => {
    await expect
      .poll(() =>
        page
          .locator("#overlay-preview-frame")
          .evaluate(
            (frame: HTMLIFrameElement, path) =>
              frame.contentDocument?.readyState === "complete" &&
              new URL(frame.src).pathname === path &&
              frame.contentWindow?.location.href === frame.src,
            sources[entry],
          ),
      )
      .toBe(true);
  };
  for (const entry of Object.keys(sources) as (keyof typeof sources)[]) {
    const button = page.locator("#studio-surface-" + entry);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await previewReady(entry);
    await expect(page.locator(".studio-layout")).toBeVisible();
    await expect
      .poll(() =>
        page
          .locator(".studio-preview-mount:visible, .studio-layout:visible")
          .evaluateAll((nodes) =>
            nodes.every((el) => el.scrollWidth <= el.clientWidth + 1),
          ),
      )
      .toBe(true);
    if (entry === "chat") {
      await page.reload();
      await previewReady(entry);
      await expect(page.locator(".studio-preview-mount")).toBeVisible();
      await expect
        .poll(() =>
          page
            .locator(".studio-preview-mount")
            .evaluate((el) => el.scrollWidth - el.clientWidth),
        )
        .toBeLessThanOrEqual(1);
    }
  }
});

test("the proxy shortcut uses the same unsaved changes prompt as the settings tree", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/settings/platforms");
  const field = page.locator("#twitch-channel");
  await field.fill("test_channel");
  const shortcut = page
    .locator('a[href="#/settings/network/proxy"]:visible')
    .last();
  await shortcut.click();
  await page.locator("#discard-changes-cancel").click();
  await expect(field).toHaveValue("test_channel");
  await shortcut.click();
  await page.locator("#discard-changes-confirm").click();
  await expect(page).toHaveURL(runtime.url + "/#/settings/network/proxy");
});
