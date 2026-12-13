import { test, expect } from "./fixtures";
import { routeDesktopShell } from "./desktop-shell";

test("Windows caption controls stay outside the embedded admin", async ({ page, runtime, browserName }) => {
  test.skip(browserName !== "chromium", "Windows uses WebView2");
  await page.context().grantPermissions(["local-network-access"], { origin: "http://wails.localhost" });
  await routeDesktopShell(page);
  await page.goto("http://wails.localhost/");
  await expect(page.locator("#titlebar")).toBeHidden();

  const actions: string[] = [];
  await page.exposeFunction("recordAction", (action: string) => actions.push(action));
  await page.evaluate((url) => {
    const shell = window as unknown as {
      recordAction(action: string): void;
      showTitlebar(title: string): void;
      openAdmin(url: string): void;
    };
    let zoomed = false;
    Object.assign(window, { runtime: {
      WindowIsMaximised: async () => zoomed,
      WindowMinimise: () => shell.recordAction("minimize"),
      WindowToggleMaximise: () => {
        zoomed = !zoomed;
        window.dispatchEvent(new Event("resize"));
      },
      Quit: () => shell.recordAction("quit"),
    } });
    shell.showTitlebar("CommRelay · Simulator");
    shell.openAdmin(url);
  }, runtime.url);

  await expect(page.frameLocator("#admin").locator("#recent-messages")).toBeAttached();
  const caption = page.locator("#caption");
  await expect(caption).toHaveText("CommRelay · Simulator");
  await expect(caption).toHaveCSS("--wails-draggable", "drag");
  for (const [width, height] of [[1100, 760], [800, 600]]) {
    await page.setViewportSize({ width, height });
    const bar = await page.locator("#titlebar").boundingBox();
    expect(await page.locator("#admin").boundingBox()).toEqual({
      x: 0, y: bar!.height, width, height: height - bar!.height,
    });
    expect(await page.evaluate(() => document.elementFromPoint(2, 200)?.tagName)).toBe("BODY");
    expect(await page.evaluate(() => document.elementFromPoint(20, 200)?.tagName)).toBe("IFRAME");
  }
  await caption.dblclick();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("button", { name: "Maximize" })).toBeVisible();
  await page.getByRole("button", { name: "Minimize" }).press("Enter");
  await page.getByRole("button", { name: "Close" }).click();
  await expect.poll(() => actions).toEqual(["minimize", "quit"]);
});
