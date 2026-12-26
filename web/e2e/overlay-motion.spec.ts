import { test, expect } from "./fixtures";

test("Polar Night snow varies per row and banner opens from a strip", async ({ page, runtime }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = ".message::after, .alert-splash, .alert-opening-line { animation-play-state: paused !important; }";
      document.head.append(style);
    });
  });
  await page.goto(runtime.url + "/overlay?preview=sample&theme=polar_night");
  const rows = page.locator(".message");
  await expect(rows).toHaveCount(4);
  const snow = await rows.evaluateAll(elements => elements.map(row => {
    const style = getComputedStyle(row, "::after");
    return [style.animationName, style.animationIterationCount, style.backgroundPositionX, style.animationDuration];
  }));
  for (const effect of snow) expect(effect.slice(0, 2)).toEqual(["polar-snow", "1"]);
  expect(new Set(snow.map(effect => effect.join())).size).toBeGreaterThan(1);

  await page.goto(runtime.url + "/overlay/alert?preview=sample&theme=polar_night");
  const banner = page.locator(".alert-splash--visible");
  await expect(banner).toHaveCSS("animation-name", "alert-banner-open");
  await expect(banner).toHaveCSS("mask-size", "12% 2px");
  await banner.evaluate(el => { el.getAnimations()[0].currentTime = 84; });
  await expect(banner).toHaveCSS("mask-size", /^98% (3px|calc\(0% \+ 3px\))$/);
  await expect(banner.locator(".alert-opening-line")).toHaveCSS("opacity", "1");
  await banner.evaluate(el => el.getAnimations()[0].finish());
  await expect(banner).toHaveCSS("mask-image", "none");
  await expect(banner).toBeVisible();
});

test("Polar Night ice and flakes vary independently and survive reload", async ({ page, runtime }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(runtime.url + "/overlay?preview=sample&theme=polar_night");
  const rows = page.locator(".message");
  const positions = async () => {
    await expect(rows).toHaveCount(4);
    return rows.evaluateAll(elements => elements.map(row =>
      getComputedStyle(row, "::before").backgroundPositionX.split(", ").map(parseFloat)));
  };
  const frost = await positions();
  for (const layer of [0, 1]) {
    expect(new Set(frost.map(offsets => offsets[layer])).size).toBeGreaterThan(1);
  }
  expect(new Set(frost.map(([flakes, ice]) => flakes - ice)).size).toBeGreaterThan(1);
  await page.reload();
  expect(await positions()).toEqual(frost);
});

test("reduced motion keeps seasonal snow and banner static", async ({ page, runtime }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(runtime.url + "/overlay?preview=sample&theme=polar_night&max_messages=2");
  await expect(page.locator(".message")).toHaveCount(2);
  expect(await page.locator(".message").first().evaluate(row =>
    getComputedStyle(row, "::after").animationName)).toBe("none");
  await page.goto(runtime.url + "/overlay/alert?preview=sample&theme=polar_night");
  const banner = page.locator(".alert-splash--visible");
  await expect(banner).toHaveCSS("animation-name", "none");
  await expect(banner).toHaveCSS("opacity", "1");
});
