import { test, expect } from "./fixtures";
import type { WebSocketRoute } from "@playwright/test";

test("achievement alerts play three notes and pulse only when motion is allowed", async ({page, runtime}) => {
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket("**/ws", route => { socket = route; });
  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      start.call(this, when);
      if (this.context.state === "running") {
        const body = document.body;
        body.dataset.notes = String(Number(body.dataset.notes || 0) + 1);
      }
    };
  });
  await page.goto(runtime.url + "/overlay/alert");
  await expect.poll(() => !!socket).toBe(true);
  socket!.send(JSON.stringify({
    type: "viewer_progression", viewer_id: "viewer", display_name: "Nova",
    achievements: [{name: "Spotter"}], sound: "achievement", sound_volume: 70, duration_ms: 10000,
  }));
  const frame = page.locator(".alert-achievement-frame");
  await expect(frame).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-notes", "3");
  const animation = () => frame.evaluate(node => {
    const style = getComputedStyle(node, "::after");
    return [style.animationName, style.animationIterationCount];
  });
  await expect.poll(animation).toEqual(["alert-achievement-pulse", "infinite"]);
  await page.emulateMedia({reducedMotion: "reduce"});
  await expect.poll(animation).toEqual(["none", "1"]);
  await expect(frame).toBeVisible();
});

test("Dock can promise direct XP and confirm the objective before paying", async ({page, runtime}) => {
  await page.setViewportSize({width: 390, height: 720});
  await page.goto(runtime.url + "/dock/messages");
  await page.locator("#open-contracts").click();
  const panel = page.frameLocator("#contracts-frame");
  await panel.locator("#live-contract-title").fill("Cache");
  await panel.locator("#live-contract-objective").fill("Find the hidden cache");
  await panel.locator("#contract-points").fill("27");
  const overlay = await page.context().newPage();
  const connected = overlay.waitForEvent("websocket");
  await overlay.goto(runtime.url + "/overlay/alert");
  await connected;
  await panel.locator("#live-contract-open").click();
  await expect(overlay.locator(".alert-contract-title")).toHaveText("Cache");
  await panel.locator("#live-contract-award").click();
  await panel.locator("#live-contract-viewer-results button").first().click();
  await panel.locator("#live-contract-winner-next").click();
  const confirmation = panel.locator("#live-contract-award-dialog");
  await expect(confirmation).toContainText("Find the hidden cache");
  await expect(confirmation).toContainText("27 XP");
  await panel.locator("#live-contract-award-confirm").click();
  await expect(panel.locator("#live-contracts-draft")).toBeVisible();
  await expect(overlay.locator(".alert-splash--award")).toContainText("Find the hidden cache");
  await expect(overlay.locator(".alert-splash--award")).toContainText("+27 XP");
});

test("Studio shows the selected catalog achievement on replay", async ({page, runtime}) => {
  const {achievements} = await (await page.request.get(runtime.url + "/api/progression/achievements")).json();
  const selected = achievements[0];
  selected.icon_asset = "badge.svg";
  await page.route("**/api/progression/achievements", route => route.fulfill({json: {achievements}}));
  await page.route("**/overlay/assets/badge.svg*", route => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="gold"/></svg>',
  }));
  await page.goto(runtime.url + "/#/studio");
  await page.locator('[data-studio-add-to-obs-action="done"]').click();
  await page.locator("#studio-surface-alerts").click();
  const scenario = page.getByLabel("Alert scenario");
  const frame = page.frameLocator("#overlay-preview-frame");
  await expect(frame.locator(".alert-splash--layout-card .alert-achievement-name")).toHaveText("First contact");
  await expect(frame.locator(".alert-progression-level")).toHaveCount(0);
  await scenario.selectOption("level");
  await expect(frame.locator(".alert-progression-level")).toHaveText("Veteran");
  await expect(frame.locator(".viewer-level-badge--chevron_3 svg:visible")).toHaveCount(1);
  await scenario.selectOption("achievement/" + selected.id);
  const name = page.frameLocator("#overlay-preview-frame").locator(".alert-achievement-name");
  await expect(name).toHaveText(selected.name);
  const icon = frame.locator(".alert-splash--layout-card .alert-achievement-artwork img");
  await expect(icon).toBeVisible();
  await expect.poll(() => icon.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await page.locator("#overlay-preview-replay").click();
  await expect(icon).toBeVisible();
  await expect(frame.locator(".alert-content .alert-emblem, .alert-content img")).toHaveCount(0);
});
