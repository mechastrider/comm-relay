import { test, expect } from "./fixtures";

test("history compares the selected portrait and texts and discloses the saved provider exchange", async ({ page, runtime }, info) => {
  const job = {
    id: "history-reply", revision: 3, kind: "character_reply", state: "dispatched",
    name: "Lena", character_name: "Mechanic", created_at: "2026-12-10T19:42:00Z",
    original_text: "Next race?", presentation: { image_asset: "mechanic.png" },
    stage_timings: { queue: 53 }, usage: [{ prompt_tokens: 120 }],
    prepared: { character_id: "mechanic", image_id: "smile", display_text: "At 20:00.",
      segments: [{ text: "At eight this evening." }] },
  };
  await page.route("**/api/ai-messages?*", route => route.fulfill({ json: {
    items: new URL(route.request().url()).searchParams.has("state") ? [] : [job],
    service_state: "ready", credentials: {},
  } }));
  await page.route("**/overlay/assets/mechanic.png", route => route.fulfill({
    contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO6pWQAAAABJRU5ErkJggg==", "base64"),
  }));
  await page.route("**/api/ai-messages/detail?*", route => route.fulfill({ json: {
    dialogue: { role: "Mechanic", stream: "Race", omitted: 0, history: [{ question: "Ready?", answer: "Ready." }] },
    calls: ["prepare", "verify"].map(stage => ({ stage, provider: "local", model: "example", elapsed_ms: 820, outcome: "ok" })),
    traces: [{ stage: "prepare", request: { messages: [
      { role: "system", content: "Answer in character.\nUse the supplied context." },
      { role: "user", content: JSON.stringify({ viewer_text: "Next race?", catalog: [{ label: "Mechanic" }] }) },
    ] }, result: { display_text: "At 20:00." } }],
  } }));
  await page.goto(runtime.url + "/#/interactive/history");
  await page.getByRole("button", { name: /Mechanic · Lena/ }).click();
  const dialog = page.getByRole("region", { name: "Message details" });
  await expect(dialog.locator("img")).toBeVisible();
  await expect(dialog.getByText("At eight this evening.")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Model response" })).toBeVisible();
  await dialog.getByText("System instruction", { exact: true }).press("Enter");
  await expect(dialog.getByText("Answer in character. Use the supplied context.", { exact: true })).toBeVisible();
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(dialog.getByRole("button", { name: "Close" })).toBeInViewport();
    const body = dialog.locator(".pult-scroll");
    expect(await body.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const blocks = [
      dialog.getByText("What the character remembered", { exact: true }).locator(".."),
      dialog.getByText(/53 ms/),
      dialog.locator("details").filter({ has: page.locator("pre", { hasText: "prompt_tokens" }) }),
    ];
    const call = dialog.locator(".ai-call").first();
    for (const block of blocks) {
      await block.scrollIntoViewIfNeeded();
      await expect(block).toHaveCSS("border-top-style", "solid");
      await expect(block).toHaveCSS("background-color", await call.evaluate(el => getComputedStyle(el).backgroundColor));
    }
    await dialog.screenshot({path: info.outputPath("history-" + width + ".png")});
  }
  await dialog.getByText("Show JSON").click();
  await expect(dialog.locator("pre").filter({hasText: '"messages"'})).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
});

test("history links follow query changes and show missing sources and keyword matches", async ({
  page,
  runtime,
}) => {
  const config = await (await page.request.get(runtime.url + "/api/config")).json();
  config.ai_messages.keyword_rules = ["Pilot", "Repair"].map((name, i) => ({
    id: "rule_" + i,
    name,
    groups: [["pilot"]],
    instruction: "Keep it short.",
    enabled: false,
    allow_typo: false,
  }));
  expect((await page.request.post(runtime.url + "/api/config/update", { data: config })).ok()).toBe(true);
  const job = {
    id: "reaction",
    revision: 3,
    kind: "keyword_reaction",
    state: "rejected",
    platform: "twitch",
    message_id: "older",
    name: "Lena",
    character_name: "Jake",
    created_at: "2026-12-10T19:42:00Z",
    original_text: "Pilot",
    moderation_stage: "denylist",
    moderation_profile: "standard",
    keyword: { id: "rule_0", name: "Pilot" },
    keyword_candidates: [{ rule_id: "rule_0", name: "Pilot", words: ["pilot"] }],
  };
  await page.route("**/api/ai-messages?*", (route) =>
    route.fulfill({
      json: {
        items: new URL(route.request().url()).searchParams.has("state") ? [] : [job],
        service_state: "ready",
        credentials: {},
      },
    }),
  );
  await page.route("**/api/ai-messages/detail?*", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/messages/recent?*", (route) =>
    route.fulfill({
      json: {
        messages: [
          {
            platform: "twitch",
            id: "fresh",
            username: "Lena",
            display_name: "Lena",
            timestamp: job.created_at,
            message: "🙂 Pilot",
            ai_status: { kind: "keyword_reaction", state: "dispatched" },
            ai_state: "dispatched",
          },
        ],
      },
    }),
  );
  await page.route("**/api/ai-messages/external-control", (route) =>
    route.fulfill({
      json: {
        operator: { hints: { "twitch\0fresh": { ranges: [[3, 8]], label: "Jake · Pilot" } } },
      },
    }),
  );
  await page.goto(runtime.url + "/?history-test#/interactive/history");
  const open = () => page.getByRole("button", { name: /Jake · Lena/ }).click();
  await open();
  await expect(page.locator(".ai-history")).toContainText("Denylist");
  await page.getByRole("link", { name: "Original message" }).click();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(page.getByText(/outside the chat buffer/)).toBeInViewport();
    expect(
      await page.locator("#live-messages-region").evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.evaluate(() => {
    location.hash = "/live?source=twitch%7Cfresh";
  });
  await expect(page.locator('[data-message-id="fresh"]')).toBeFocused();
  await expect(page.locator('u[title="Jake · Pilot"]')).toHaveText("Pilot");
  await page.goto(runtime.url + "/#/interactive/history");
  await open();
  await page.getByRole("link", { name: "Pilot", exact: true }).click();
  await expect(page.getByRole("region", { name: "Pilot", exact: true })).toBeVisible();
  await page.evaluate(() => {
    location.hash = "/interactive/reactions?rule=rule_1";
  });
  await expect(page.getByRole("region", { name: "Repair", exact: true })).toBeVisible();
  await page.goto(runtime.url + "/dock/messages");
  await page.locator("#open-queue").click();
  const dock = page.frameLocator("#queue-frame");
  await dock.getByRole("tab", { name: "Recent" }).click();
  await dock.getByRole("button", { name: /Jake · Lena/ }).click();
  await expect(dock.getByRole("link", { name: "Pilot", exact: true })).toHaveAttribute("target", "_top");
  await dock.getByRole("link", { name: "Original message" }).click();
  await expect(page).toHaveURL(/\/#\/live\?source=twitch%7Colder/);
});
