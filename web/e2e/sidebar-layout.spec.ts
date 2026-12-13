import { test, expect } from "./fixtures";

// Match desktop WebView2, where scrollbars occupy space in the list.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

for (const width of [1100, 800]) {
  test(`icon navigation keeps tooltips outside the scrollable list at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 800 ? 600 : 760 });
    const nav = page.locator("#side-primary-navigation");
    const list = nav.locator("ul");
    if (width === 1100) await page.locator("#sidebar-toggle").click();
    await expect(nav).toHaveCSS("width", "64px");
    const about = nav.locator('[data-workspace-nav="about"]');
    await about.hover();
    const tip = about.getByRole("tooltip");
    await expect(tip).toBeVisible();
    await expect(tip).toBeInViewport({ ratio: 1 });
    expect(await list.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
      0,
    );
    expect(await list.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(
      0,
    );
    const right = await nav.evaluate((el) => el.getBoundingClientRect().right);
    expect(
      await tip.evaluate((el) => el.getBoundingClientRect().left),
    ).toBeGreaterThan(right);
    await page.mouse.move(width - 10, 10);
    await about.focus();
    await page.keyboard.press("Shift+Tab");
    const focused = nav.locator("a:focus [role=tooltip]");
    await expect(focused).toBeVisible();
    await expect(focused).toBeInViewport({ ratio: 1 });
    expect(await list.evaluate((el) => el.scrollLeft)).toBe(0);
  });
}

for (const width of [1100, 861, 860, 800, 390]) {
  test(`workspace headings and tabs keep their origin at ${width}`, async ({
    page,
    runtime,
  }) => {
    await page.setViewportSize({ width, height: width === 800 ? 600 : 760 });
    const routes = {
      interactive: ["reactions", "characters", "dictionaries", "history", "commands"],
      awards: ["history", "awards"],
    };
    for (const [workspace, tabs] of Object.entries(routes)) {
      const prefix = workspace === "awards" ? "audience" : workspace;
      await page.goto(runtime.url + "/#/" + workspace);
      const header = page.locator(
        "#workspace-" + workspace + " .audience-toolbar--primary",
      );
      const origin = () =>
        header.evaluate((el) => {
          const heading = el.querySelector("h1")!.getBoundingClientRect();
          const tabs = el
            .querySelector('[role="tablist"]')!
            .getBoundingClientRect();
          return [heading.x, heading.y, tabs.x, tabs.y];
        });
      await expect(page.locator(".pult-split")).toBeVisible();
      const initial = await origin();
      for (const tab of tabs) {
        const button = header.locator("#" + prefix + "-" + tab + "-tab");
        if (await button.isVisible()) await button.click();
        else await header.locator(".pult-more").selectOption(tab);
        await expect(button).toHaveAttribute("aria-selected", "true");
        await expect(page.locator("#" + prefix + "-" + tab + "-panel")).toBeVisible();
        expect(await origin(), tab).toEqual(initial);
      }
    }
  });
}
