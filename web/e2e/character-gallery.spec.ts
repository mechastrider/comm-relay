import { test, expect } from "./fixtures";

function silentWave() {
  const bytes = Buffer.alloc(16044);
  bytes.write("RIFF"); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24); bytes.writeUInt32LE(16000, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36); bytes.writeUInt32LE(16000, 40);
  return bytes.toString("base64");
}

test("character gallery separates inspection, dirty editing and confirmed local preview", async ({ page, runtime }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const config = await (await page.request.get(runtime.url + "/api/config")).json();
  const uploaded = await page.request.post(runtime.url + "/api/overlay/assets/upload", { multipart: {
    kind: "alert_image", file: { name: "portrait.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFO0AAAAASUVORK5CYII=", "base64") },
  } });
  expect(uploaded.ok()).toBeTruthy();
  const asset = (await uploaded.json()).filename;
  config.ai_messages.characters = [{ id: "jake", label: "Jake", description: "A veteran pilot with a dry sense of humor", voice_id: "voice_jake", default_delivery: "dry", images: [{ id: "portrait", asset, description: "Default portrait" }] }];
  const saved = await page.request.post(runtime.url + "/api/config/update?ai_section=characters", { data: config });
  expect(saved.ok()).toBeTruthy();
  expect((await saved.json()).ai_messages.characters).toHaveLength(1);
  let requests = 0;
  await page.route("**/api/ai-messages/preview", async route => {
    requests++;
    expect(route.request().postDataJSON()).toEqual({ character_id: "jake", text: "How is the repair?" });
    await route.fulfill({ json: { prepared: { input_decision: requests === 1 ? "review" : "allow", display_text: "Almost ready, commander.", reason: requests === 1 ? "Check context" : "" }, presentation: {}, ...(requests > 1 ? { audio: silentWave(), audio_mime: "audio/wav" } : {}) } });
  });
  await page.goto(runtime.url + "/#/interactive/characters");
  await page.reload();
  await page.getByLabel("Search characters").fill("missing");
  await expect(page.getByText("No characters match your search.")).toBeVisible();
  await page.getByLabel("Search characters").fill("Jake");
  const card = page.getByRole("button", { name: /Jake.*veteran/ });
  await card.focus();
  await card.press("Enter");
  await expect(page.getByRole("heading", { name: "Jake", exact: true })).toBeFocused();
  await expect(page.getByLabel("Name", { exact: true })).toHaveCount(0);
  await page.getByLabel("Address to character").fill("How is the repair?");
  await page.getByRole("button", { name: "Test reply", exact: true }).click();
  expect(requests).toBe(0);
  await page.locator("#character-paid-preview").getByRole("button", { name: /Run|Confirm|test/i }).click();
  await expect(page.getByText("Almost ready, commander.")).toBeVisible();
  expect(requests).toBe(1);
  await expect(page.locator("audio")).toHaveCount(0);
  await page.getByRole("button", { name: "Test reply", exact: true }).click();
  await page.locator("#character-paid-preview").getByRole("button", { name: "Run paid test" }).click();
  const audio = page.locator("audio");
  await expect(audio).toBeVisible();
  expect(await audio.evaluate(el => (el as HTMLAudioElement).paused)).toBe(true);
  await audio.evaluate(el => (el as HTMLAudioElement).play());
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Configure", exact: true }).click();
  await expect(audio).toHaveCount(0);
  await page.getByLabel("Name", { exact: true }).fill("Jake edited");
  await page.getByRole("button", { name: "All characters", exact: true }).click();
  await expect(page.locator("#character-discard")).toBeVisible();
  await page.locator("#character-discard").getByRole("button", { name: "Keep editing" }).click();
  let saves = 0;
  await page.route("**/api/config/update?ai_section=characters", async route => {
    if (++saves === 1) await route.fulfill({ status: 400, json: { error: "Check the highlighted fields.", fields: { "ai_messages.characters": "Choose a supported default delivery." } } });
    else await route.fallback();
  });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert").first()).toBeFocused();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Jake edited");
  await expect(page.locator("details").filter({ has: page.getByLabel("Default delivery") }).first()).toHaveAttribute("open", "");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Jake edited", exact: true })).toBeVisible();
  await expect(page.getByText("Settings saved", { exact: true }).first()).toBeVisible();
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(page.getByRole("button", { name: "Configure", exact: true })).toBeInViewport();
    expect(await page.locator("#workspace-interactive").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(`detail-${width}.png`) });
    await page.getByLabel("Address to character").scrollIntoViewIfNeeded();
    await expect(page.getByRole("button", { name: "Test reply", exact: true })).toBeInViewport();
    await page.screenshot({ path: info.outputPath(`detail-body-${width}.png`) });
  }
  await page.getByRole("button", { name: "All characters", exact: true }).click();
  await expect(page.getByRole("button", { name: /Jake edited.*veteran/ })).toBeFocused();
  await page.screenshot({ path: info.outputPath("gallery.png") });
  await page.getByRole("button", { name: /Jake edited.*veteran/ }).click();
  await page.getByRole("button", { name: "Configure", exact: true }).click();
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await page.getByLabel("Name", { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`editor-${width}.png`) });
  }
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.locator("#interactive-commands-tab").click();
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await page.screenshot({ path: info.outputPath(`reference-catalog-${width}.png`) });
  }
  expect(errors).toEqual([]);
});
