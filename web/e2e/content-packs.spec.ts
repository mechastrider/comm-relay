import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "./fixtures";

test("Settings previews and applies Git pack edits", {tag: "@browser"}, async ({ page, runtime }) => {
  const dir = await mkdtemp(join(tmpdir(), "relay-pack-ui-"));
  try {
    await page.goto(runtime.url + "/#/settings/data");
    const panel = page.getByRole("region", { name: "Content packs" });
    const characters = panel.getByRole("checkbox", { name: "Characters", exact: true });
    const commands = panel.getByRole("checkbox", { name: "Chat commands", exact: true });
    await characters.uncheck();
    await panel.getByLabel("Operation").selectOption("export");
    await expect(characters).toBeChecked();
    await commands.uncheck();
    await panel.getByLabel("Absolute pack directory path").fill(dir);
    await page.reload();
    await expect(panel.getByLabel("Operation")).toHaveValue("export");
    await expect(panel.getByLabel("Absolute pack directory path")).toHaveValue(dir);
    await expect(commands).not.toBeChecked();
    await panel.getByRole("button", { name: "Preview" }).click();
    await expect(panel.getByRole("status")).toContainText("Plan");
    await panel.getByRole("button", { name: "Apply plan" }).click();
    await expect(panel.getByRole("status")).toContainText("Finished");

    const file = join(dir, "awards", "clutch.json");
    const award = JSON.parse(await readFile(file, "utf8"));
    await writeFile(file, JSON.stringify({ ...award, name: "Git clutch" }));
    await panel.getByLabel("Operation").selectOption("import");
    await expect(characters).not.toBeChecked();
    await expect(commands).toBeChecked();
    await expect(panel.getByLabel("Absolute pack directory path")).toHaveValue(dir);
    await panel.getByRole("button", { name: "Preview" }).click();
    await expect(panel.getByRole("status")).toContainText("Plan");
    await writeFile(file, JSON.stringify({ ...award, name: "Last Git edit" }));
    await panel.getByRole("button", { name: "Apply plan" }).click();
    await expect(panel.getByRole("alert")).toContainText("preview");
    await page.setViewportSize({ width: 580, height: 720 });
    await panel.getByRole("button", { name: "Preview" }).click();
    await panel.getByRole("button", { name: "Apply plan" }).click();
    await expect(panel.getByRole("status")).toContainText("Finished");
    const catalog = await (await page.request.get(runtime.url + "/api/awards")).json();
    expect(catalog.awards.find((a: {id: string}) => a.id === "clutch").name).toBe("Last Git edit");
  } finally { await rm(dir, { recursive: true, force: true }); }
});
