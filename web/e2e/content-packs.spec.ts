import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "./fixtures";

test("Settings previews and applies Git pack edits", {tag: "@browser"}, async ({ page, runtime }) => {
  const dir = await mkdtemp(join(tmpdir(), "relay-pack-ui-"));
  try {
    await page.goto(runtime.url + "/#/settings/data");
    const settings = page.getByRole("region", { name: "Content packs" });
    const openImport = settings.getByRole("button", { name: "Import…" });
    const openExport = settings.getByRole("button", { name: "Export…" });
    const panel = page.getByRole("dialog");
    await openImport.click();
    const characters = panel.getByRole("checkbox", { name: "Characters", exact: true });
    const commands = panel.getByRole("checkbox", { name: "Chat commands", exact: true });
    await characters.uncheck();
    await page.keyboard.press("Escape");
    await openExport.click();
    await expect(characters).toBeChecked();
    await commands.uncheck();
    await panel.getByLabel("Absolute pack directory path").fill(dir);
    await page.reload();
    await expect(panel).toBeHidden();
    await expect(settings).toContainText(dir);
    await openExport.click();
    await expect(panel.getByLabel("Absolute pack directory path")).toHaveValue(dir);
    await expect(commands).not.toBeChecked();
    await panel.getByRole("button", { name: "Preview" }).click();
    await expect(panel.getByRole("status")).toContainText("Plan");
    await panel.getByRole("button", { name: "Apply plan" }).click();
    await expect(panel.getByRole("status")).toContainText("Finished");

    const file = join(dir, "awards", "clutch.json");
    const award = JSON.parse(await readFile(file, "utf8"));
    await writeFile(file, JSON.stringify({ ...award, name: "Git clutch" }));
    await panel.getByRole("button", { name: "Close" }).click();
    await openImport.click();
    await expect(characters).not.toBeChecked();
    await expect(commands).toBeChecked();
    await expect(panel.getByLabel("Absolute pack directory path")).toHaveValue(dir);
    await panel.getByRole("button", { name: "Preview" }).click();
    await expect(panel.getByRole("status")).toContainText("Plan");
    await expect(panel.locator("details").filter({ has: page.locator("summary", { hasText: "Unchanged" }) })).not.toHaveAttribute("open", "");
    await panel.getByRole("button", { name: "Back" }).click();
    await expect(panel.getByLabel("Absolute pack directory path")).toHaveValue(dir);
    await panel.getByRole("button", { name: "Preview" }).click();
    await expect(panel.getByRole("button", { name: "Apply plan" })).toBeEnabled();
    await writeFile(file, JSON.stringify({ ...award, name: "Last Git edit" }));
    await panel.getByRole("button", { name: "Apply plan" }).click();
    await expect(panel.getByRole("alert")).toContainText("preview");
    await page.setViewportSize({ width: 580, height: 720 });
    await panel.getByRole("button", { name: "Preview" }).click();
    await panel.getByRole("button", { name: "Apply plan" }).click();
    await expect(panel.getByRole("status")).toContainText("Finished");
    await expect(panel.getByRole("button", { name: "Close" })).toBeInViewport();
    const catalog = await (await page.request.get(runtime.url + "/api/awards")).json();
    expect(catalog.awards.find((a: {id: string}) => a.id === "clutch").name).toBe("Last Git edit");
    await writeFile(file, JSON.stringify({ ...award, name: "Conflicting Git edit" }));
    const savedAward = catalog.awards.find((a: {id: string}) => a.id === "clutch");
    const updated = await page.request.post(runtime.url + "/api/awards/update", {
      data: { ...savedAward, name: "Local edit" },
    });
    expect(updated.ok()).toBeTruthy();
    await panel.getByRole("button", { name: "Close" }).click();
    await openImport.click();
    await panel.getByRole("button", { name: "Preview" }).click();
    const conflict = panel.getByRole("listitem").filter({ has: page.getByRole("group", { name: "Decision for clutch" }) });
    await conflict.getByText("Compare versions").click();
    await expect(conflict.getByRole("rowheader")).toHaveText("Name");
    await expect(conflict.getByRole("cell", { name: "Local edit" })).toBeVisible();
    for (const width of [1280, 480]) {
      await page.setViewportSize({ width, height: 720 });
      await expect(conflict.getByRole("cell", { name: "Conflicting Git edit" })).toBeInViewport();
      await expect(panel.getByRole("button", { name: "Apply plan" })).toBeInViewport();
    }
    await conflict.getByRole("radio", { name: "Take pack version" }).focus();
    await page.keyboard.press("Space");
    await expect(conflict.getByRole("radio", { name: "Take pack version" })).toBeChecked();
    await expect(panel.getByRole("status")).toContainText("From pack: 1");
    await conflict.getByRole("radio", { name: "Keep profile version" }).check();
    await expect(panel.getByRole("status")).toContainText("Keep profile: 1");
    await panel.getByRole("button", { name: "Apply plan" }).click();
    await expect(panel.getByRole("status")).toContainText("Finished");
    await panel.getByRole("button", { name: "Close" }).click();
    await openImport.click();
    await panel.getByRole("button", { name: "Preview" }).click();
    await expect(panel.getByRole("status")).toContainText("Plan");
    const unchanged = panel.locator("details").filter({ has: page.locator("summary", { hasText: "Unchanged" }) });
    await unchanged.locator("summary").click();
    await expect(unchanged.getByRole("listitem").filter({ hasText: "Award types · clutch" })).toContainText("Unchanged");
    await expect(panel.getByRole("group", { name: "Decision for clutch" })).toHaveCount(0);
    await rm(file);
    const locale = await page.request.post(runtime.url + "/api/config/update?partial=1", {
      data: { admin: { time_locale: "ru-RU" } },
    });
    expect(locale.ok()).toBeTruthy();
    await page.reload();
    await page.getByRole("button", { name: "Импорт…" }).click();
    await panel.getByRole("button", { name: "Предпросмотр" }).click();
    const missingAward = panel.getByRole("listitem").filter({ hasText: "clutch" });
    await expect(missingAward).toContainText("Сохранение текущей версии (запись отсутствует в источнике)");
  } finally { await rm(dir, { recursive: true, force: true }); }
});
