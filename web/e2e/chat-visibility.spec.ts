import { test, expect, selectWorkspaceTab } from "./fixtures";

test("viewer details can hide and restore one linked account across restart", async ({
  page,
  runtime,
}, info) => {
  const merge = await page.request.post(runtime.url + "/api/viewers/merge", {
    data: { from_id: "e2e-viewer-1", into_id: "e2e-viewer-0" },
  });
  expect(merge.ok()).toBe(true);
  const openViewer = async () => {
    await page.goto(runtime.url + "/#/audience");
    await page.getByRole("button", { name: "Night Owl", exact: true }).click();
  };
  await openViewer();
  const account = page.locator(".audience-detail__account").filter({ hasText: "Night Owl" });
  await account.getByRole("button", { name: "Hide from chat" }).click();
  await expect(account.getByRole("status")).toHaveText("Hidden from chat");
  await expect(page.getByText("Hidden from chat", {exact:true})).toHaveCount(1);
  await expect(account.getByRole("button", { name: "Restore to chat" })).toBeVisible();
  await expect(page.locator(".audience-detail__account").filter({hasText: "PixelFox"}).getByRole("button", { name: "Hide from chat" })).toBeVisible();
  const accounts = account.locator("..");
  await accounts.scrollIntoViewIfNeeded();
  await accounts.screenshot({path:info.outputPath("linked-accounts-desktop.png")});
  await page.setViewportSize({width:390,height:844});
  await page.goto("about:blank");
  await runtime.restart();
  await page.reload();
  await openViewer();
  await expect(account.getByRole("status")).toHaveText("Hidden from chat");
  await accounts.scrollIntoViewIfNeeded();
  await accounts.screenshot({path:info.outputPath("linked-accounts-narrow.png")});
  await page.route("**/api/chat-visibility/update", route => route.fulfill({status:503,json:{error:"Temporarily unavailable"}}), {times:1});
  await account.getByRole("button", { name: "Restore to chat" }).click();
  await expect(account.getByRole("alert")).toHaveText("Temporarily unavailable");
  await expect(account.getByRole("status")).toHaveText("Hidden from chat");
  await account.getByRole("button", { name: "Restore to chat" }).click();
  await expect(account.getByRole("status")).toHaveText("Visible in chat");
  await expect(account.getByRole("button", { name: "Hide from chat" })).toBeVisible();
});

test("speech limit help opens from the keyboard and dismisses on Escape", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/interactive/settings");
  const field = page
    .locator(".form__field")
    .filter({
      has: page.getByRole("spinbutton", { name: "Global interval seconds" }),
    });
  const help = field.getByRole("button", { name: "Explain this setting" });
  await help.focus();
  await expect(field.getByRole("tooltip")).toContainText(
    "Both timers run concurrently",
  );
  await page.keyboard.press("Escape");
  await expect(field.getByRole("tooltip")).toHaveCount(0);
  await help.click();
  await expect(field.getByRole("tooltip")).toBeVisible();
  await field.getByRole("spinbutton").click();
  await expect(field.getByRole("tooltip")).toHaveCount(0);
});

for (const path of ["/", "/dock/messages"]) {
  test("message visibility filter keeps the toolbar stable on " + path, async ({page,runtime}, info) => {
    const message = {platform:"vk", username:"Viewer", timestamp:new Date().toISOString()};
    await page.route("**/api/messages/recent?*", route => {
      const messages = [{...message, id:"ordinary", message:"Ordinary line", hidden:false}];
      if (new URL(route.request().url()).searchParams.get("include_hidden") === "1") {
        messages.push({...message, id:"hidden", message:"Service account line", hidden:true});
      }
      return route.fulfill({json:{messages}});
    });
    await page.goto(runtime.url + path);
    const filter = page.getByRole("combobox",{name:"Message visibility"});
    const toolbar = page.locator(path === "/" ? ".live-work-area .console-header" : ".leaderboard-toolbar");
    for (const width of [1280,390]) {
      await page.setViewportSize({width,height:800});
      await expect(filter).toHaveValue("ordinary");
      await expect(page.getByText("Ordinary line",{exact:true})).toBeVisible();
      await expect(page.getByText("Service account line",{exact:true})).toHaveCount(0);
      const height = await toolbar.evaluate(node => node.getBoundingClientRect().height);
      if (path === "/") {
        if (width === 390) await expect(page.locator("#workspace-live .pult-more")).toBeVisible();
        await selectWorkspaceTab(page, "live", "events");
        await expect(filter).toHaveCount(0);
        expect(await toolbar.evaluate(node => node.getBoundingClientRect().height)).toBe(height);
        await selectWorkspaceTab(page, "live", "messages");
      }
      await filter.focus();
      if (width === 390) {
        // Use the native control before the keyboard cycle, without a
        // synthetic selectOption reset that bypasses WebKit's key state.
        await filter.click();
        await page.keyboard.press("Escape");
      }
      const loaded = page.waitForRequest(request =>
        request.url().includes("/api/messages/recent?") &&
        new URL(request.url()).searchParams.get("include_hidden") === "1"
      );
      await filter.press("ArrowDown");
      await loaded;
      await expect(filter).toHaveValue("all");
      await expect(page.getByText("Service account line",{exact:true})).toBeVisible();
      await expect(filter.locator("..")).toHaveAttribute("data-active","true");
      expect(await toolbar.evaluate(node => node.getBoundingClientRect().height)).toBe(height);
      await toolbar.screenshot({path:info.outputPath("message-filter-"+width+".png")});
      await filter.press("ArrowUp");
      await expect(filter).toHaveValue("ordinary");
      await expect(filter.locator("..")).toHaveAttribute("data-active","false");
      await expect(page.getByText("Service account line",{exact:true})).toHaveCount(0);
    }
  });
}
