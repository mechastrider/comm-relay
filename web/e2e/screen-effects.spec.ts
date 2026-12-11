import { test, expect } from "./fixtures";

for (const width of [1440, 390]) {
  test("Studio can rehearse effects without broadcasting at width " + width, async ({ page, runtime }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => {
      if (location.pathname === "/overlay/effects/" && location.search.includes("preview")) {
        window.WebSocket = class extends WebSocket {
          constructor(url: string | URL) {
            super(url);
            throw new Error("Isolated effects preview opened a WebSocket");
          }
        };
      }
    });
    await page.goto(runtime.url + "/#/studio");
    await page.locator('[data-studio-add-to-obs-action="done"]').click();
    await page.locator("#studio-surface-recap").click();
    const geometry = () => page.evaluate(() => {
      const root = document.querySelector("#workspace-studio")!.getBoundingClientRect();
      return ["#studio-sources-mount", "#studio-preview-mount", "#studio-inspector-mount", "#overlay-preview-stage"].map(id => {
        const node = document.querySelector(id);
        if (!node) return null;
        const rect = node.getBoundingClientRect();
        const scroll = document.querySelector("#workspace-studio")!.scrollTop;
        return [rect.left - root.left, rect.top - root.top + scroll, rect.width].map(Math.round);
      });
    });
    const adjacent = await geometry();
    await page.getByRole("button", { name: "Effects", exact: true }).click();
    await expect.poll(geometry).toEqual(adjacent);
    const inspector = page.locator("#studio-inspector-mount");
    await expect(page.locator("#studio-follow-url-compact")).toHaveValue(runtime.url + "/overlay/effects/");
    for (const effect of ["effect_snow", "effect_frost", "effect_fireworks"]) {
      await inspector.locator("#studio-effect").selectOption(effect);
      await inspector.locator("#studio-effect-seconds").fill("1");
      await inspector.getByRole("button", { name: "Play preview" }).click();
      const canvas = page.locator("#studio-preview-mount").frameLocator("iframe").locator("canvas");
      const visible = () => canvas.evaluate((el: HTMLCanvasElement) =>
        el.getContext("2d")!.getImageData(0, 0, el.width, el.height).data.some((v, i) => i % 4 === 3 && v > 0));
      await expect.poll(visible).toBe(true);
      await expect.poll(visible).toBe(false);
    }
    await page.locator("#studio-surface-alerts").click();
    await expect(page.locator("#studio-effect")).toHaveCount(0);
    await expect(page.locator("#studio-surface-alerts")).toHaveAttribute("aria-pressed", "true");
    await page.locator("#studio-surface-recap").click();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#studio-surface-effects")).toBeFocused();
    await expect(page.locator("#studio-preview-mount iframe")).toHaveAttribute("src", /overlay\/effects\/\?preview=1&preview_background=/);
  });
}

test("Viewer command editor saves the selected effect and duration", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/audience/commands");
  await page.locator("#commands-create-button").click();
  await page.locator("#command-trigger-input").fill("snowfall");
  await page.locator("#command-action-input").selectOption("effect_snow");
  await page.locator("#command-effect-duration").fill("7.5");
  await page.getByRole("button", { name: "Play preview" }).click();
  await expect(page.locator(".screen-effect-preview")).toHaveAttribute("src", /preview=1.*duration_ms=7500/);
  await page.locator("#commands-save-button").click();
  await expect(page.locator("#commands-list")).toContainText("!snowfall");
  const response = await page.request.get(runtime.url + "/api/commands");
  expect((await response.json()).commands).toContainEqual(expect.objectContaining({
    trigger: "snowfall", action: "effect_snow", duration_ms: 7500,
  }));
});
