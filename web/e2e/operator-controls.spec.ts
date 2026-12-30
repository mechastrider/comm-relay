import { test, expect } from "./fixtures";

test("Live shares visibility and task presentation with the dock", async ({
  page,
  runtime,
}, info) => {
  const config = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  config.leaderboard_visibility.policy = "automatic";
  config.leaderboard_visibility.display_seconds = 15;
  expect(
    (
      await page.request.post(runtime.url + "/api/config/update", {
        data: config,
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await page.locator("#live-leaderboard-tab").click();
  const panel = page.locator(".live-presentation");
  const button = (name: string) =>
    panel.getByRole("button", { name, exact: true });
  await page.route(
    "**/api/leaderboard/show",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await button("Show for 15s").click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await button("Show for 15s").click();
  await expect(panel.getByRole("timer")).toBeVisible();
  await button("Pin").click();
  await expect(button("Resume automatic display")).toBeVisible();
  const dock = await page.context().newPage();
  await dock.goto(runtime.url + "/dock/messages");
  await expect(dock.locator("#leaderboard-pin")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await dock.locator("#leaderboard-hide").click();
  await expect(button("Hide")).toBeDisabled();
  await page.locator("#live-contracts-tab").click();
  await page.locator("#live-contract-title").fill("Cache");
  await page.locator("#live-contract-objective").fill("Find the cache");
  await page.locator("#contract-points").fill("25");
  await page.locator("#live-contract-open").click();
  await button("Leaderboard").click();
  await expect(dock.locator("#contract-show-leaderboard")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await dock.locator("#contract-show-objective").click();
  await expect(button("Objective")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#live-leaderboard-tab").click();
  await button("Hide").click();
  await expect(button("Hide")).toBeDisabled();
  await button("Leaderboard").click();
  await expect(button("Leaderboard")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(button("Hide")).toBeDisabled();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(button("Leaderboard")).toBeInViewport();
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await page.screenshot({ path: info.outputPath("board-" + width + ".png") });
  }
  await dock.close();
});

test("Always visible policy has an in-app switch", async ({
  page,
  runtime,
}) => {
  const config = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  config.leaderboard_visibility.policy = "always";
  expect(
    (
      await page.request.post(runtime.url + "/api/config/update", {
        data: config,
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await page.locator("#live-leaderboard-tab").click();
  const toggle = page.getByRole("switch", { name: "Show leaderboard" });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
});
