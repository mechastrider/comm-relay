import { test, expect, selectWorkspaceTab } from "./fixtures";

// Chromium normally hides native scrollbars in headless mode.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

import { silentWave } from "./silent-wave";

test("deleting a character removes its saved command aliases", async ({ page, runtime }) => {
  const configURL = runtime.url + "/api/config";
  const config = await (await page.request.get(configURL)).json();
  const otherBinding = { trigger: "host", character_id: "host", enabled: true };
  const uploaded = await page.request.post(runtime.url + "/api/overlay/assets/upload", { multipart: {
    kind: "alert_image", file: { name: "portrait.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFO0AAAAASUVORK5CYII=", "base64") },
  } });
  expect(uploaded.ok()).toBeTruthy();
  const asset = (await uploaded.json()).filename;
  config.ai_messages.characters = ["pilot", "host"].map((id) => ({
    id, label: id === "pilot" ? "Pilot" : "Host", voice_id: "voice", default_delivery: "neutral",
    images: [{ id: "portrait", asset, description: "Default portrait" }],
  }));
  config.ai_messages.host_id = "host";
  config.ai_messages.commands = [
    { trigger: "pilot", character_id: "pilot", enabled: true },
    { trigger: "old-pilot", character_id: "pilot", enabled: false },
    otherBinding,
  ];
  const saved = await page.request.post(configURL + "/update", { data: config });
  expect(saved.ok(), await saved.text()).toBeTruthy();

  await page.goto(runtime.url + "/#/interactive/characters");
  await page.reload();
  const pilot = page.getByRole("button", { name: /^Pilot/ });
  await expect(pilot).toBeVisible();
  await pilot.click();
  await page.getByRole("button",{name:"Usage",exact:true}).click();
  const remove = page.getByRole("button", { name: "Remove character" });
  const dialog = page.getByRole("dialog", { name: "Remove character" });
  await expect(remove).toBeEnabled();
  await remove.click();
  await expect(dialog.getByText("!pilot, !old-pilot", { exact: false })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();
  expect((await (await page.request.get(configURL)).json()).ai_messages.commands).toHaveLength(3);

  await page.setViewportSize({ width: 390, height: 760 });
  await remove.click();
  await expect(dialog.getByText("!pilot, !old-pilot", { exact: false })).toBeInViewport();
  await dialog.getByRole("button", { name: "Remove character" }).click();
  await expect(pilot).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Host/ })).toBeVisible();
  await expect(page).toHaveURL(/interactive\/characters$/);

  await runtime.restart();
  const persisted = (await (await page.request.get(configURL)).json()).ai_messages;
  expect(persisted.characters.map((character: { id: string }) => character.id)).toEqual(["host"]);
  expect(persisted.commands).toEqual([otherBinding]);
  expect(persisted.host_id).toBe("host");
});


test("character gallery keeps equal insets with visible and hidden scrollbars", async ({ browserName, page, runtime }, info) => {
  const config = await (await page.request.get(runtime.url + "/api/config")).json();
  config.ai_messages.characters = Array.from({ length: 12 }, (_, index) => ({
    id: `test-${index}`, label: `Character ${index + 1}`, voice_id: "", images: [],
  }));
  await page.route("**/api/config", (route) => route.fulfill({ json: config }));
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto(runtime.url + "/?gallery-spacing#/interactive/characters");
  const panel = page.getByRole("tabpanel", { name: "Characters", exact: true });
  const search = panel.getByLabel("Search characters");
  await expect(panel.locator(".character-card")).toHaveCount(12);
  const scrollbar = await page.addStyleTag({ content: `
    #interactive-characters-panel::-webkit-scrollbar { width: 14px; }
    #interactive-characters-panel::-webkit-scrollbar-thumb { background: var(--border-strong); }
  ` });

  const measure = () => search.evaluate((input) => {
    const region = input.closest<HTMLElement>('[role="tabpanel"]')!;
    const viewportLeft = region.getBoundingClientRect().left + region.clientLeft;
    const searchBounds = input.getBoundingClientRect();
    return {
      left: searchBounds.left - viewportLeft,
      right: viewportLeft + region.clientWidth - searchBounds.right,
      gutter: region.offsetWidth - region.clientWidth,
    };
  });
  await expect.poll(measure).toMatchObject({ left: 12, right: 12 });
  if (browserName === "chromium") expect((await measure()).gutter).toBe(14);
  await page.screenshot({ path: info.outputPath("gallery-scrollbar-visible.png") });

  const hidden = await page.addStyleTag({ content: `
    #interactive-characters-panel { scrollbar-width: none; }
    #interactive-characters-panel::-webkit-scrollbar { display: none; }
  ` });
  await expect.poll(measure).toEqual({ left: 12, right: 12, gutter: 0 });
  await page.screenshot({ path: info.outputPath("gallery-scrollbar-hidden.png") });
  await search.hover();
  await page.mouse.wheel(0, 360);
  await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  await hidden.evaluate((node) => { node.parentNode?.removeChild(node); });
  await search.fill("Character 12");
  await expect(panel.locator(".character-card")).toHaveCount(1);
  await expect.poll(measure).toEqual({ left: 12, right: 12, gutter: 0 });
  await scrollbar.evaluate((node) => { node.parentNode?.removeChild(node); });
  await page.setViewportSize({ width: 390, height: 760 });
  await expect(search).toBeInViewport();
  await expect(panel.locator(".character-card")).toBeInViewport();
  expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
});

test("character gallery supports immediate editing and confirmed local preview", async ({ page, runtime }, info) => {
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
    if (requests === 1) {
      await route.fulfill({ status: 503, json: { error: "Provider failure paused admission", code: "provider_paused" } });
      return;
    }
    expect(route.request().postDataJSON()).toEqual({ character_id: "jake", text: "How is the repair?" });
    await route.fulfill({ json: { prepared: { input_decision: requests === 2 ? "review" : "allow", display_text: "Almost ready, commander.", reason: requests === 2 ? "Check context" : "" }, presentation: {}, ...(requests > 2 ? { audio: silentWave(), audio_mime: "audio/wav" } : {}) } });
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
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await page.getByRole("button",{name:"Testing",exact:true}).click();
  await page.getByLabel("Address to character").fill("How is the repair?");
  await page.getByRole("button", { name: "Test reply", exact: true }).click();
  expect(requests).toBe(0);
  await page.locator("#character-paid-preview").getByRole("button", { name: /Run|Confirm|test/i }).click();
  const recovery = page.getByRole("alert").filter({ hasText: "Admission paused after a provider error" });
  await expect(recovery.getByRole("link", { name: "Approvals" })).toHaveAttribute("href", /interactive\/queue$/);
  await page.getByRole("button", { name: "Test reply", exact: true }).click();
  await page.locator("#character-paid-preview").getByRole("button", { name: "Run paid test" }).click();
  await expect(page.getByText("Almost ready, commander.")).toBeVisible();
  expect(requests).toBe(2);
  await expect(page.locator("audio")).toHaveCount(0);
  await page.getByRole("button", { name: "Test reply", exact: true }).click();
  await page.locator("#character-paid-preview").getByRole("button", { name: "Run paid test" }).click();
  const audio = page.locator("audio");
  await expect(audio).toBeVisible();
  expect(await audio.evaluate(el => (el as HTMLAudioElement).paused)).toBe(true);
  await audio.evaluate(el => (el as HTMLAudioElement).play());
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Basics", exact: true }).click();
  await expect(audio).toHaveCount(0);
  await page.getByLabel("Name", { exact: true }).fill("Jake edited");
  await page.getByRole("button", { name: "All characters", exact: true }).click();
  await expect(page.locator("#discard-changes-dialog")).toBeVisible();
  await page.locator("#discard-changes-dialog").getByRole("button", { name: "Stay" }).click();
  let saves = 0;
  await page.route("**/api/config/update?ai_section=cast", async route => {
    if (++saves === 1) await route.fulfill({ status: 400, json: { error: "Check the highlighted fields.", fields: { "ai_messages.characters": "Choose a supported default delivery." } } });
    else await route.fallback();
  });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert").first()).toBeFocused();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Jake edited");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Jake edited", exact: true })).toBeVisible();
  await expect(page.getByText("Settings saved", { exact: true }).first()).toBeVisible();
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    if(width===1100)await page.getByRole("button",{name:"Testing",exact:true}).click();
    else await expect(page.locator(".profile-nav select")).toHaveValue("testing");
    expect(await page.locator("#workspace-interactive").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(`detail-${width}.png`) });
    await page.getByRole("button",{name:"Test reply",exact:true}).scrollIntoViewIfNeeded();
    await expect(page.getByRole("button", { name: "Test reply", exact: true })).toBeInViewport();
    await page.screenshot({ path: info.outputPath(`detail-body-${width}.png`) });
  }
  await page.getByRole("button", { name: "All characters", exact: true }).click();
  await expect(page.getByRole("button", { name: /Jake edited.*veteran/ })).toBeFocused();
  await page.screenshot({ path: info.outputPath("gallery.png") });
  await page.getByRole("button", { name: /Jake edited.*veteran/ }).click();

  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await page.getByLabel("Name", { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`editor-${width}.png`) });
  }
  await expect(page.locator(".profile-layout .pult-actions")).toBeInViewport();
  await selectWorkspaceTab(page, "interactive", "reactions");
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await page.screenshot({ path: info.outputPath(`reference-catalog-${width}.png`) });
  }
  expect(errors).toEqual([]);
});
