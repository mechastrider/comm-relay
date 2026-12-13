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
    page.locator(".pult-actions .pult-success").filter({ hasText: /saved/i }),
  ).toBeVisible();
  await page.screenshot({path: info.outputPath("dictionary-desktop.png")});
  await runtime.restart();
  await page.reload();
  await page.setViewportSize({ width: 390, height: 760 });
  await page
    .getByRole("button",{name:"Mechs (1) Enabled"}).click();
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
 const remove=page.getByRole("button",{name:"Remove dictionary and its articles"});
 await remove.click();
 await page.locator("#dictionary-remove").getByRole("button",{name:"Delete",exact:true}).click();
 await expect(page.getByRole("button",{name:"Save changes"})).toBeInViewport();
 await page.locator(".pult-actions button").first().click();
 await page.locator("#discard-changes-confirm").click();
 await expect(page.getByLabel("Dictionary name")).toHaveValue("Mechs");
 await remove.click();
 await page.locator("#dictionary-remove").getByRole("button",{name:"Delete",exact:true}).click();
 await page.getByRole("button",{name:"Save changes"}).click();
 await expect.poll(async()=> (await (await page.request.get(runtime.url+"/api/config")).json()).ai_messages.dictionaries??[]).toEqual([]);
});
