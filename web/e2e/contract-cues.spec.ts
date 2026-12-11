import { test, expect } from "./fixtures";

test("Dock can promise direct XP and confirm the objective before paying", async ({page, runtime}) => {
  await page.setViewportSize({width: 390, height: 720});
  await page.goto(runtime.url + "/dock/messages");
  await page.locator("#open-contracts").click();
  const panel = page.frameLocator("#queue-frame");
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
  await page.goto(runtime.url + "/#/studio");
  await page.locator('[data-studio-add-to-obs-action="done"]').click();
  await page.locator("#studio-surface-alerts").click();
  await page.locator(".ai-actions select").first().selectOption("achievement/" + selected.id);
  const name = page.frameLocator("#overlay-preview-frame").locator(".alert-achievement-name");
  await expect(name).toHaveText(selected.name);
});
