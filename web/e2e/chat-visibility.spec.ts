import { test, expect } from "./fixtures";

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
