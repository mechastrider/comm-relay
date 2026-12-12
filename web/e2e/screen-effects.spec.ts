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
    const seconds = inspector.locator("#studio-effect-seconds");
    await seconds.fill("5");
    await seconds.press("ArrowUp");
    await expect(seconds).toHaveValue("6");
    await seconds.press("ArrowDown");
    await expect(seconds).toHaveValue("5");
    for (const effect of ["effect_snow", "effect_frost", "effect_fireworks"]) {
      await inspector.locator("#studio-effect").selectOption(effect);
      await inspector.locator("#studio-effect-seconds").fill("1");
      await inspector.locator("#studio-effect-density").press("End");
      await inspector.getByRole("button", { name: "Play preview" }).click();
      await expect(page.locator("#overlay-preview-frame")).toHaveAttribute("src", /effect_density_pct=300/);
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

test("@browser Viewer command editor saves the selected effect and duration", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/audience/commands");
  await page.locator("#commands-create-button").click();
  await page.locator("#command-trigger-input").fill("snowfall");
  await page.locator("#command-action-input").selectOption("effect_snow");
  await page.getByLabel("Trigger from chat phrases").check();
  await page.locator("#effect-phrase-groups").fill("с новым годом|с наступающим");
  await page.locator("#effect-phrase-sample").fill("Всех с новым гоодм!");
  await page.getByRole("button", { name: "Check match" }).click();
  await expect(page.locator("#effect-phrase-result")).toHaveText("No matching rules");
  await page.getByLabel("Allow one typo per phrase", { exact: false }).check();
  await page.getByRole("button", { name: "Check match" }).click();
  await expect(page.locator("#effect-phrase-result")).toHaveText("Typo · с новым гоодм");
  const seconds = page.locator("#command-effect-duration");
  await seconds.fill("7.5");
  await seconds.press("ArrowUp");
  await expect(seconds).toHaveValue("8.5");
  await seconds.press("ArrowDown");
  await expect(seconds).toHaveValue("7.5");
  await page.locator("#command-effect-density").press("Home");
  await page.getByRole("button", { name: "Play preview" }).click();
  await expect(page.locator(".screen-effect-preview")).toHaveAttribute("src", /preview=1.*duration_ms=7500/);
  await page.locator("#commands-save-button").click();
  await expect(page.locator("#commands-list")).toContainText("!snowfall");
  const response = await page.request.get(runtime.url + "/api/commands");
  expect((await response.json()).commands).toContainEqual(expect.objectContaining({
    trigger: "snowfall", action: "effect_snow", phrase_rule: {enabled:true,allow_typo:true,groups:[["с новым годом","с наступающим"]],pause_seconds:30}, duration_ms: 7500, effect_density_pct: 10,
  }));
});

test("Density changes the rendered coverage and replay varies each effect", async ({ page, runtime }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T10:01:00Z"));
  // Deterministic independent runs make the visual comparison repeatable.
  await page.addInitScript(() => {
    let seed = Number(location.hash.slice(1));
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  });
  async function sample(effect: string, density: number, seed: number) {
    await page.goto(runtime.url + "/overlay/effects/?preview=1&effect=" + effect +
      "&duration_ms=3000&effect_density_pct=" + density + "&sample=" + seed + "#" + seed);
    await page.clock.runFor(1400);
    return page.locator("canvas").evaluate((el: HTMLCanvasElement) => {
      const rgba = el.getContext("2d")!.getImageData(0, 0, el.width, el.height).data;
      let coverage = 0, signature = 0;
      for (let i = 3; i < rgba.length; i += 4) {
        if (rgba[i] > 45) coverage++;
        signature = (Math.imul(signature, 31) + rgba[i]) | 0;
      }
      return { coverage, signature };
    });
  }
  for (const effect of ["effect_snow", "effect_frost", "effect_fireworks"]) {
    const sparse = await sample(effect, 10, 11);
    const dense = await sample(effect, 300, 11);
    const replay = await sample(effect, 300, 31);
    expect(dense.coverage, effect).toBeGreaterThan(sparse.coverage);
    expect(replay.signature, effect).not.toEqual(dense.signature);
  }
});

test("@browser Studio plays each firework burst and reports mute", async ({page, runtime}) => {
  await page.evaluate(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.context.state === "running") performance.mark("effect-noise");
      return start.apply(this, args);
    };
  });
  await page.goto(runtime.url + "/#/studio");
  await page.locator('[data-studio-add-to-obs-action="done"]').click();
  await page.locator("#studio-surface-effects").click();
  await page.locator("#studio-effect").selectOption("effect_fireworks");
  await page.locator("#studio-effect-seconds").fill("3");
  const inspector = page.locator("#studio-inspector-mount");
  const play = inspector.getByRole("button", {name: "Play preview"});
  await play.click();
  await expect(inspector.getByRole("status")).toHaveText("Preview with sound");
  const count = () => page.evaluate(() => performance.getEntriesByName("effect-noise").length);
  await expect.poll(count).toBe(3);
  await page.locator("#studio-effect-volume").press("Home");
  await play.click();
  await expect(inspector.getByRole("status")).toHaveText("Sound muted");
  await expect(page.locator("#overlay-preview-frame")).toHaveAttribute("src", /effect_fireworks_volume=0/);
  expect(await count()).toBe(3);

  await page.evaluate(() => { Object.defineProperty(window, "AudioContext", {value: undefined}); });
  await page.locator("#studio-effect-volume").press("End");
  await play.click();
  await expect(inspector.getByRole("status")).toContainText("Audio unavailable");
});
