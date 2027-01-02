import { expect, test } from "./fixtures";

test("history navigates within filtered entries and restores its split and list position", async ({
  page,
  runtime,
}) => {
  const jobs = Array.from({ length: 24 }, (_, i) => ({
    id: "j" + i,
    state: "dispatched",
    revision: 1,
    kind: i === 9 ? "host_reaction" : "speech",
    name: "User " + i,
    original_text: "Line " + i,
    presentation: {},
    created_at: new Date(1760000000000 - i * 1000).toISOString(),
  }));
  await page.route("**/api/ai-messages?*", (r) =>
    r.fulfill({
      json: {
        items: r.request().url().includes("state=") ? [] : jobs,
        service_state: "ready",
      },
    }),
  );
  await page.route("**/api/ai-messages/detail?*", (r) =>
    r.fulfill({ json: { calls: [] } }),
  );
  await page.setViewportSize({ width: 1280, height: 740 });
  await page.goto(runtime.url + "/#/interactive/history");
  const split = page.getByRole("separator"),
    list = page.locator(".pult-list");
  const start = Number(await split.getAttribute("aria-valuenow"));
  await split.press("ArrowRight");
  await expect(split).toHaveAttribute("aria-valuenow", String(start + 16));
  const filter = list.locator("select").first();
  await filter.hover();
  const inset = await list.evaluate((el) => {
    const right = el.getBoundingClientRect().right;
    return right - el.querySelector("select")!.getBoundingClientRect().right;
  });
  expect(inset).toBeGreaterThanOrEqual(16);
  await filter.selectOption("speech");
  await list.getByRole("button", { name: /User 8 / }).click();
  await page.getByRole("button", { name: "Next entry" }).click();
  const active = list.locator('button[aria-pressed="true"]');
  await expect(active).toContainText("User 10");
  const top = await list.evaluate((el) => el.scrollTop);
  expect(top).toBeGreaterThan(0);
  await page.setViewportSize({ width: 390, height: 744 });
  await expect(list).toBeHidden();
  await expect(page.locator("#ai-review .pult-actions")).toBeInViewport();
  await page.locator(".pult-back").click();
  await expect
    .poll(() => list.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  await page.setViewportSize({ width: 1280, height: 740 });
  await list.getByRole("button", { name: /User 8 / }).click();
  await page.goto(runtime.url + "/#/interactive/commands");
  await expect(page.locator("#interactive-commands-panel")).toBeVisible();
  await page.goBack();
  await expect(active).toContainText("User 8");
  await expect(list.locator("select").first()).toHaveValue("speech");
  await expect(split).toHaveAttribute("aria-valuenow", String(start + 16));
  await split.press("Enter");
  await expect(split).toHaveAttribute("aria-valuenow", String(start));
});

test("Studio retains an unpublished draft across surfaces and publishes only by explicit choice", async ({
  page,
  runtime,
}) => {
  await page.setViewportSize({ width: 1440, height: 820 });
  await page.goto(runtime.url + "/#/studio/chat");
  await page.locator('[data-studio-add-to-obs-action="done"]').click();
  const divider = page.getByRole("separator");
  const inspector = page.locator("#studio-inspector-mount");
  const size = () => inspector.evaluate((el) => el.clientWidth);
  const before = await size();
  await divider.press("ArrowLeft");
  await expect.poll(size).toBeGreaterThan(before);
  await page.locator("#overlay-font-size").fill("31");
  await page.locator("#studio-surface-recap").click();
  await expect(page).toHaveURL(/studio\/recap$/);
  await page.goBack();
  await expect(page.locator("#overlay-font-size")).toHaveValue("31");
  await page.locator("[data-workspace-nav=awards]:visible").click();
  await expect(page.locator("#studio-discard-dialog")).toBeVisible();
  await page.getByRole("button", { name: "Publish and leave" }).click();
  await expect(page).toHaveURL(/awards$/);
  const saved = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  expect(saved.overlay.font_size_px).toBe(31);
});

test("reaction switch guards input and failed save keeps the original editor", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/interactive/reactions");
  await page.locator("#reaction-hi").click();
  const instruction = page.getByLabel("Host instruction");
  await instruction.fill("Hello world");
  await page.route(
    "**/api/config/update?ai_section=reaction-hi",
    (r) => r.fulfill({ status: 422, json: { error: "Rejected" } }),
    { times: 1 },
  );
  await page.locator("#reaction-gg").click();
  await page.locator("#save-and-continue").click();
  await expect(instruction).toHaveValue("Hello world");
  await expect(instruction).toBeFocused();
  await page.locator("#reaction-gg").click();
  await page.locator("#save-and-continue").click();
  await expect(page.locator("#reaction-editor")).toHaveAccessibleName(
    "GG reaction",
  );
  await page.locator("#reaction-hi").click();
  await expect(instruction).toHaveValue("Hello world");
});

for (const locale of ["ru-RU", "en-GB"]) {
  test(
    "compact dock preserves history across keyboard tabs and retries locally " +
      locale,
    async ({ page, runtime }, info) => {
      await page.setViewportSize({ width: 300, height: 580 });
      await page.request.post(runtime.url + "/api/config/update?partial=1", {
        data: { admin: { time_locale: locale } },
      });
      const messages = Array.from({ length: 32 }, (_, i) => ({
        id: "m" + i,
        user_id: "user",
        username: "Sam",
        display_name: "Sam",
        platform: "twitch",
        message: "Message number " + i,
        timestamp: new Date(1760000000000 + i * 1000).toISOString(),
        is_ai_message: i === 31,
        ai_state: i === 31 ? "review_pending" : "",
      }));
      const job = {
        id: "review",
        platform: "twitch",
        message_id: "m31",
        name: "Sam",
        revision: 6,
        state: "review_pending",
        character_name: "Pilot",
        reason: "Please check",
        prepared: { display_text: "OK", segments: [{ text: "Test reply" }] },
      };
      await page.routeWebSocket("**/ws", () => {});
      await page.route("**/api/messages/recent?*", (r) =>
        r.fulfill({ json: { messages } }),
      );
      await page.route("**/api/ai-messages?*", (r) =>
        r.fulfill({ json: { items: [job] } }),
      );
      let count = 0;
      await page.route("**/api/ai-messages/reject", (r) =>
        r.fulfill({
          status: ++count === 1 ? 409 : 200,
          json: { state: "rejected" },
        }),
      );
      await page.goto(runtime.url + "/dock/messages");
      const panel = page.locator("#message-panel"),
        review = page.locator(".ai-inline-review");
      await expect(page.locator("html")).toHaveAttribute(
        "lang",
        locale.slice(0, 2),
      );
      await expect(page.locator("#leaderboard-timed-actions")).toBeHidden();
      await expect(page.locator("#leaderboard-always-actions")).toBeVisible();
      await expect(review).toContainText("Please check");
      await expect(review.getByText(/Pilot/)).toBeVisible();
      await review.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath("dock-" + locale + ".png"),
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(300);
      const reject = review.locator(".ai-inline-review__actions button").last();
      await reject.click();
      await expect(reject).toBeEnabled();
      await expect(review).toContainText("Test reply");
      await reject.click();
      await expect(review).toHaveCount(0);
      await panel.evaluate((el) => {
        el.scrollTop = 150;
      });
      await page.locator("#open-chat").press("ArrowRight");
      await expect(page.locator("#contracts-frame")).toBeVisible();
      await page.locator("#open-contracts").press("ArrowRight");
      await expect(page.locator("#scenes-frame")).toBeVisible();
      await page.locator("#open-scenes").press("ArrowRight");
      await expect(page.locator("#queue-frame")).toBeVisible();
      await page.locator("#open-queue").press("Home");
      await expect(panel).toBeVisible();
      await expect.poll(() => panel.evaluate((el) => el.scrollTop)).toBe(150);
      await expect(review).toHaveCount(0);
      await expect(panel).toContainText("Message number 31");
      expect(count).toBe(2);
    },
  );
}

for (const locale of ["ru-RU", "en-GB"]) {
  test(
    "workspace widths, actions and navigation " + locale,
    async ({ page, runtime }, info) => {
      await page.request.post(runtime.url + "/api/config/update?partial=1", {
        data: { admin: { time_locale: locale } },
      });
      await page.evaluate(
        (locale) => localStorage.setItem("commRelay.uiLocale", locale),
        locale,
      );
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute(
        "lang",
        locale.slice(0, 2),
      );
      for (const [route, selector] of [
        ["interactive/commands", "#commands-create-button"],
        ["interactive/reactions", "#reaction-hi"],
        ["interactive/dictionaries", ".audience-catalog-list__header button"],
        ["audience/progression", "#progression-level-new"],
        ["audience", "#audience-viewers-table-body th button"],
        ["live/recap", "#live-recap-show"],
        ["studio", "#studio-surface-chat"],
      ]) {
        await page.setViewportSize({ width: 1100, height: 760 });
        await page.goto(runtime.url + "/#/" + route);
        const action = page.locator(selector).first();
        await expect(action).toBeVisible();
        if (route === "studio")
          await page.locator('[data-studio-add-to-obs-action="done"]').click();
        if (
          !["live/recap", "studio", "interactive/dictionaries"].includes(route)
        )
          await action.click();
        for (const [width, height] of [
          [1100, 760],
          [800, 600],
          [390, 844],
        ]) {
          await page.setViewportSize({ width, height });
          await page.evaluate(async () => {
            await new Promise((r) => requestAnimationFrame(r));
            for (const animation of document.getAnimations()) {
              if (animation instanceof CSSTransition) animation.finish();
            }
          });
          if (route === "live/recap")
            await expect(page.locator("#live-recap-show")).toBeInViewport();
          if (route === "audience" && width === 390) {
            await page.locator("#audience-sheet-close").click();
            await expect(
              page.locator("#audience-viewers-table-body"),
            ).toBeVisible();
          }
          if (width === 390)
            await expect(page.locator('.pult-split[data-pane="both"]')).toHaveCount(0);
          const overflow = await page
            .locator(
              ".pult-split:visible,.pult-detail:visible,.pult-actions:visible,.profile-layout:visible,.studio-layout:visible,.live-recap:visible,.audience-table-region:visible",
            )
            .evaluateAll((els) =>
              els
                .filter((el) => el.scrollWidth > el.clientWidth + 1)
                .map((el) => [el.className, el.scrollWidth - el.clientWidth]),
            );
          await page.screenshot({
            path: info.outputPath(
              route.replace("/", "-") + "-" + width + ".png",
            ),
          });
          expect.soft(overflow, route + " " + width).toEqual([]);
        }
        if (route === "audience") await page.keyboard.press("Escape");
      }
    },
  );
}
