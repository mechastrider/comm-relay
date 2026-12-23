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
    await panel.getByRole("button", { name: "Back" }).click();
    const replacement = panel.getByRole("checkbox", { name: "Import with replacement" });
    await expect(replacement).not.toBeChecked();
    await replacement.focus();
    await page.keyboard.press("Space");
    await expect(replacement).toBeChecked();
    await panel.getByRole("button", { name: "Preview" }).click();
    const replaced = panel.getByRole("listitem").filter({ hasText: "Award types · clutch" });
    await replaced.getByText("Compare versions").click();
    await expect(replaced.getByRole("cell", { name: "Local edit" })).toBeVisible();
    await expect(replaced.getByRole("cell", { name: "Conflicting Git edit" })).toBeVisible();
    for (const width of [1100, 390]) {
      await page.setViewportSize({ width, height: 760 });
      await expect(panel.getByRole("button", { name: "Import with replacement (1)", exact: true })).toBeInViewport();
    }
    await panel.getByRole("button", { name: "Import with replacement (1)", exact: true }).click();
    await expect(panel.getByRole("status")).toContainText("Finished");
    const replacedCatalog = await (await page.request.get(runtime.url + "/api/awards")).json();
    expect(replacedCatalog.awards.find((a: {id: string}) => a.id === "clutch").name).toBe("Conflicting Git edit");
    await rm(file);
    const locale = await page.request.post(runtime.url + "/api/config/update?partial=1", {
      data: { admin: { time_locale: "ru-RU" } },
    });
    expect(locale.ok()).toBeTruthy();
    await page.reload();
    await page.getByRole("button", { name: "Импорт…" }).click();
    await expect(panel.getByRole("checkbox", { name: "Импорт с заменой" })).not.toBeChecked();
    await panel.getByRole("button", { name: "Предпросмотр" }).click();
    const missingAward = panel.getByRole("listitem").filter({ hasText: "clutch" });
    await expect(missingAward).toContainText("Сохранение текущей версии (запись отсутствует в источнике)");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("Settings explains a rejected keyword group and imports the corrected pack", async ({ page, runtime }) => {
  const dir = await mkdtemp(join(tmpdir(), "relay-pack-keywords-"));
  try {
    const upload = await page.request.post(runtime.url + "/api/overlay/assets/upload", {
      multipart: {
        kind: "alert_image",
        file: {
          name: "portrait.png",
          mimeType: "image/png",
          buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFO0AAAAASUVORK5CYII=", "base64"),
        },
      },
    });
    expect(upload.ok()).toBeTruthy();
    const profile = await (await page.request.get(runtime.url + "/api/config")).json();
    profile.ai_messages.characters = [{
      id: "host", label: "Host", voice_id: "voice", default_delivery: "neutral",
      images: [{ id: "portrait", asset: (await upload.json()).filename }],
    }];
    profile.ai_messages.host_id = "host";
    profile.admin.time_locale = "ru-RU";
    const saved = await page.request.post(runtime.url + "/api/config/update", { data: profile });
    expect(saved.ok(), await saved.text()).toBeTruthy();

    const options = { directory: dir, sections: ["host"] };
    const preview = await page.request.post(runtime.url + "/api/packs/export", {
      data: { ...options, dry_run: true },
    });
    expect(preview.ok()).toBeTruthy();
    const exported = await page.request.post(runtime.url + "/api/packs/export", {
      data: { ...options, expected: (await preview.json()).token },
    });
    expect(exported.ok()).toBeTruthy();
    const file = join(dir, "host", "host.json");
    const host = JSON.parse(await readFile(file, "utf8"));
    const phrases = Array.from({length: 33}, (_, i) => "фраза " + (i + 1));
    host.keyword_rules = [{ id: "test", name: "Проверка", enabled: true, instruction: "Ответь коротко.", groups: [phrases], allow_typo: false }];
    await writeFile(file, JSON.stringify(host));

    await page.goto(runtime.url + "/?import-keywords#/settings/data");
    await page.getByRole("button", { name: "Импорт…" }).click();
    const panel = page.getByRole("dialog");
    for (const section of await panel.getByRole("checkbox").all()) {
      await section.uncheck();
    }
    await panel.getByRole("checkbox", { name: "Ведущий и реакции" }).check();
    await panel.getByLabel("Полный путь к каталогу пака").fill(dir);
    await panel.getByRole("button", { name: "Предпросмотр" }).click();
    const row = panel.getByText("Ведущий и реакции · host", { exact: true }).locator("..");
    await expect(row).toContainText("Ошибка проверки");
    const diagnostic = row.getByText("В одной группе должно быть от 1 до 32 вариантов.", { exact: false });
    await expect(diagnostic).toContainText("На слова в чате › #1 › Слова и фразы › #1");
    await row.getByText("Сравнить версии").click();
    for (const width of [1100, 390]) {
      await page.setViewportSize({ width, height: 760 });
      await expect(diagnostic).toBeInViewport();
      await expect(panel.getByRole("button", { name: "Применить план" })).toBeInViewport();
    }

    phrases.pop();
    await writeFile(file, JSON.stringify(host));
    await panel.getByRole("button", { name: "Назад" }).click();
    await panel.getByRole("button", { name: "Предпросмотр" }).click();
    await expect(row).not.toContainText("Ошибка проверки");
    await panel.getByRole("button", { name: "Применить план" }).click();
    await expect(panel.getByRole("status")).toContainText("Готово");
    const config = await (await page.request.get(runtime.url + "/api/config")).json();
    expect(config.ai_messages.keyword_rules[0]).toMatchObject({ enabled: true, groups: [phrases] });
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("Export with replacement previews profile edits and resets on reopen", {tag: "@browser"}, async ({ page, runtime }, info) => {
  const dir = await mkdtemp(join(tmpdir(), "relay-export-ui-"));
  try {
    await page.goto(runtime.url + "/#/settings/data");
    const open = page.getByRole("button", { name: "Export…", exact: true });
    const panel = page.getByRole("dialog");
    const mode = panel.getByRole("checkbox", { name: "Export with replacement" });
    const button = (name: string) => panel.getByRole("button", { name, exact: true });
    await open.click();
    await expect(mode).not.toBeChecked();
    await panel.getByLabel("Absolute pack directory path").fill(dir);
    await button("Preview").click();
    await panel.getByRole("button", { name: "Apply plan" }).click();
    await expect(panel.getByRole("status")).toContainText("Finished");
    await button("Close").click();

    const path = join(dir, "awards", "clutch.json");
    const original = JSON.parse(await readFile(path, "utf8"));
    const edit = (name: string) => writeFile(path, JSON.stringify({ ...original, name }));
    await edit("Changed in Git");
    await open.click();
    await mode.focus();
    await page.keyboard.press("Space");
    await expect(mode).toBeChecked();
    await page.screenshot({ path: info.outputPath("export.png") });
    await button("Preview").click();
    const row = panel.getByRole("listitem").filter({ hasText: "Award types · clutch" });
    await row.getByText("Compare versions").click();
    await expect(row.getByRole("cell", { name: "Changed in Git" })).toBeVisible();
    await expect(row.getByRole("cell", { name: original.name, exact: true })).toBeVisible();
    await expect(row.getByRole("button")).toHaveCount(0);
    expect(JSON.parse(await readFile(path, "utf8")).name).toBe("Changed in Git");
    const apply = button("Export with replacement (1)");
    await edit("New Git edit");
    await apply.click();
    await expect(panel.getByRole("alert")).toContainText("preview");
    expect(JSON.parse(await readFile(path, "utf8")).name).toBe("New Git edit");
    await page.setViewportSize({ width: 420, height: 640 });
    await expect(mode).toBeChecked();
    await mode.focus();
    await page.screenshot({ path: info.outputPath("export-narrow.png") });
    await button("Preview").click();
    await expect(apply).toBeInViewport();
    await apply.click();
    await expect(panel.getByRole("status")).toContainText("Finished");
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(original);
    await button("Close").click();
    await open.click();
    await expect(mode).not.toBeChecked();
  } finally { await rm(dir, { recursive: true, force: true }); }
});
