import { test, expect } from "./fixtures";

for (const locale of ["ru-RU", "en-GB"]) {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1100, height: 700 }, { width: 390, height: 844 }]) {
    test(`shared action geometry and form sections ${locale} ${viewport.width}`, { tag: locale === "ru-RU" && viewport.width !== 1100 ? ["@browser"] : [] }, async ({ page, runtime }) => {
      await page.setViewportSize(viewport);
      await page.route("**/api/config", async route => {
        const response = await route.fetch();
        const config = await response.json();
        config.admin.time_locale = locale;
        await route.fulfill({ response, json: config });
      });
      await page.reload();
      const minimum = viewport.width <= 620 ? 44 : 38;
      for (const route of ["interactive/reactions", "awards", "interactive/commands", "audience/progression", "audience", "settings/application", "settings/diagnostics", "studio", "live", "about"]) {
        await page.goto(runtime.url + "/#/" + route);
        await expect(page.locator("#workspace-" + route.split("/")[0])).toBeVisible();
        if (route === "studio") {
          const close = page.locator('[data-studio-add-to-obs-action="done"]');
          if (await close.isVisible()) await close.click();
          await expect(page.locator("#overlay-preset-add")).toBeVisible();
        }
        const controls = page.locator(".btn-physical, .icon-btn");
        await expect.poll(async () => controls.count()).toBeGreaterThan(1);
        const failures = await controls.evaluateAll((elements, minimum) => elements.filter((el) => el.checkVisibility()).flatMap((el) => {
          const box = el.getBoundingClientRect();
          const css = getComputedStyle(el);
          return box.height < minimum - 0.5 || css.fontSize !== "12px" || (el.classList.contains("icon-btn") && Math.abs(box.width - box.height) > 0.5)
            ? [{ id: el.id, height: box.height, width: box.width, font: css.fontSize }] : [];
        }), minimum);
        expect(failures, route).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), route).toBeLessThanOrEqual(1);
        if (route === "awards") {
          if(viewport.width===390) await page.locator("#awards-list [role=option]").first().click();
          const sections = page.locator(".form-section");
          await expect(sections).toHaveCount(4);
          for (const section of await sections.all()) {
            await expect(section).toHaveCSS("border-top-width", "1px");
            await expect(section).toHaveCSS("border-top-style", "solid");
            await expect(section.locator(":scope > legend")).toHaveCSS("font-size", "13px");
          }
          const save = page.locator("#awards-save-button");
          await expect(save).toHaveCSS("color", "rgb(212, 160, 23)");
          const last = page.locator("#award-duration-input");
          await last.scrollIntoViewIfNeeded();
          await expect(last).toBeInViewport();
        }
      }
    });
  }
}

test("command sections follow the selected action and retain field state", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/audience/commands");
  await page.locator("#commands-create-button").click();
  const action = page.locator("#command-action-input");
  await action.selectOption("buff");
  await page.locator("#command-points-input").fill("42");
  await action.selectOption("show_leaderboard");
  await expect(page.locator("#command-points-input")).toBeHidden();
  await action.selectOption("buff");
  await expect(page.locator("#command-points-input")).toHaveValue("42");
  await page.locator('[data-workspace-nav="audience"]:visible').click();
  await expect(page.locator("#discard-changes-dialog")).toBeVisible();
  await page.locator("#discard-changes-confirm").click();
  await page.locator("[data-workspace-nav=awards]:visible").click();
  const chip = page.locator(".catalog-template-chip").first();
  await chip.hover();
  await expect(chip).toHaveCSS("border-top-color", "rgb(212, 160, 23)");
  await chip.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(chip).toHaveCSS("outline-style", "solid");
});

test("greeting field errors retain their border and focus after grouping", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/audience/greetings");
  const row=page.getByRole("button",{name:"First-time viewer",exact:true});
  await row.click();
  const first=page.getByRole("region",{name:"First-time viewer"});
  const instruction=first.getByLabel("Host instruction");
  await page.route("**/api/config/update?ai_section=reaction-new_viewer", route=>route.fulfill({status:422,json:{error:"Invalid instruction"}}));
  await instruction.fill("Test greeting.");
  await first.getByRole("button",{name:"Save"}).click();
  await expect(instruction).toHaveAttribute("aria-invalid","true");
  await expect(instruction).toBeFocused();
  await expect(instruction).toHaveValue("Test greeting.");
});

for (const locale of ["ru-RU", "en-GB"]) {
  for (const width of [1440, 1100, 390]) {
    test(`action tooltips keep whole words ${locale} at ${width}px`, { tag: locale === "ru-RU" && width !== 1100 ? ["@browser"] : [] }, async ({ page, runtime }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.route("**/api/config", async route => {
        const response = await route.fetch();
        const config = await response.json();
        config.admin.time_locale = locale;
        await route.fulfill({ response, json: config });
      });
      await page.reload();
      for (const id of ["new-stream-button", "audience-new-stream-button"]) {
        if (id.startsWith("audience-")) await page.goto(runtime.url + "/#/audience");
        await expect(page.locator("html")).toHaveAttribute("lang", locale === "ru-RU" ? "ru" : "en");
        const button = page.locator("#" + id);
        await button.hover();
        const tooltip = button.getByRole("tooltip");
        await expect(tooltip).toBeVisible();
        const measurement = await tooltip.evaluate(el => {
          const box = el.getBoundingClientRect();
          const node = el.firstChild!;
          const splitWords = [...(node.textContent || "").matchAll(/[\p{L}\p{N}]+/gu)].filter(match => {
            const range = document.createRange();
            range.setStart(node, match.index!);
            range.setEnd(node, match.index! + match[0].length);
            return range.getClientRects().length > 1;
          }).map(match => match[0]);
          return { width: box.width, left: box.left, right: box.right, splitWords };
        });
        expect(measurement.splitWords, id).toEqual([]);
        expect(measurement.width).toBeGreaterThan(150);
        expect(measurement.left).toBeGreaterThanOrEqual(0);
        expect(measurement.right).toBeLessThanOrEqual(width);
        await page.mouse.move(0, 0);
        await button.focus();
        await page.keyboard.press("Tab");
        await page.keyboard.press("Shift+Tab");
        await expect(tooltip).toBeVisible();
      }
    });
  }
}

for (const width of [390, 1100]) {
  test(`host reaction fields align with the panel heading at ${width}px`, async ({ page, runtime }) => {
    await page.setViewportSize({ width, height: 760 });
    await page.goto(runtime.url + "/#/interactive/reactions");
    const catalog = page.getByRole("region", { name: "Built-in reactions" });
    for (const name of ["Greeting", "Farewell", "GG reaction", "First-time viewer", "Returning viewer"]) {
      await catalog.getByRole("button", { name, exact: true }).click();
      const editor = page.getByRole("region", { name, exact: true });
      const heading = (await editor.getByRole("heading", { name, exact: true }).boundingBox())!;
      const field = (await editor.getByRole("textbox", { name: "Host instruction" }).boundingBox())!;
      const body = await editor.locator(".pult-scroll").evaluate(el => ({
        x: el.getBoundingClientRect().left,
        width: el.clientWidth, // Exclude the reserved scrollbar gutter.
        overlay: document.documentElement.hasAttribute("data-overlay-scrollbars"),
      }));
      const inset = heading.x - body.x;
      expect(inset).toBeGreaterThan(0);
      expect(field.x).toBeCloseTo(heading.x, 0);
      // Overlay hosts reserve 16px plus 4px clearance even with a stable gutter.
      const endInset = body.overlay ? Math.max(inset, 20) : inset;
      expect(body.x + body.width - field.x - field.width).toBeCloseTo(endInset, 0);
      await editor.getByRole("button", { name: "Cancel", exact: true }).click();
    }
  });
}
