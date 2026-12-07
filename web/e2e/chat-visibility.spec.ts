import { test, expect } from "./fixtures";

test("operator can search, hide, restart and restore a platform account", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/settings/application");
  const panel = page
    .locator("section.panel")
    .filter({
      has: page.getByRole("heading", { name: "Hidden chat accounts" }),
    });
  await panel.getByRole("searchbox").fill("Night");
  await panel.getByRole("button", { name: "Night Owl" }).click();
  await panel.getByRole("button", { name: "Hide from chat" }).click();
  await expect(
    panel.getByRole("button", { name: "Restore to chat" }),
  ).toBeVisible();
  await runtime.restart();
  await page.reload();
  await panel.getByRole("button", { name: "Restore to chat" }).click();
  await expect(
    panel.getByRole("button", { name: "Restore to chat" }),
  ).toHaveCount(0);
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
