import { test, expect } from "./fixtures";

test("edit and restore a shared dictionary", async ({ page, runtime }, info) => {
  await page.goto(runtime.url + "/#/interactive/characters");
  await expect(page.getByRole("tab", { name: "Characters" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("tab", { name: "Dictionaries" }).click();
  await page.getByRole("button", { name: "Add dictionary" }).click();
  await page.getByLabel("Dictionary name").fill("Mechs");
  await page.getByRole("button", { name: "Add article" }).click();
  await page.getByLabel("Article title").fill("Marauder");
  await page.getByLabel("Aliases (one per line)").fill("MAD");
  await page.getByLabel("Reference text").fill("Example lore");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /saved/i }),
  ).toBeVisible();
  await page.screenshot({path: info.outputPath("dictionary-desktop.png")});
  await runtime.restart();
  await page.reload();
  await page.setViewportSize({ width: 390, height: 760 });
  await page
    .getByLabel("Select dictionary")
    .selectOption({ label: "Mechs (1) · Enabled" });
  await page.getByLabel("Search titles and aliases").fill("MAD");
  await expect(page.getByText("Marauder", { exact: true })).toBeVisible();
  await page.getByText("Marauder", {exact:true}).click();
  await page.getByLabel("Reference text").scrollIntoViewIfNeeded();
  await expect(page.getByLabel("Reference text")).toBeInViewport();
  await page.screenshot({path: info.outputPath("dictionary-mobile.png")});
  await page.getByLabel("Enabled for all characters").uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect
    .poll(
      async () =>
        (await (await page.request.get(runtime.url + "/api/config")).json())
          .ai_messages.dictionaries[0].enabled,
    )
    .toBe(false);
});
