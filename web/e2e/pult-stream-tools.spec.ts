import { test, expect, selectWorkspaceTab } from "./fixtures";

test("recap carries achievement art from the live session to OBS and history", async ({ page, runtime }) => {
  const upload = await page.request.post(runtime.url + "/api/overlay/assets/upload", {
    multipart: {
      kind: "achievement_icon",
      file: {
        name: "badge.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="13" fill="gold"/></svg>'),
      },
    },
  });
  expect(upload.ok(), await upload.text()).toBe(true);
  const icon = (await upload.json()).filename;
  const create = await page.request.post(runtime.url + "/api/progression/achievements/create", {
    data: { name: "Test pilot", enabled: true, announce: true, metric: "award_count", subject_id: "like", target: 1, icon_asset: icon },
  });
  expect(create.ok(), await create.text()).toBe(true);
  const grant = await page.request.post(runtime.url + "/api/awards/grant", {
    data: { platform: "twitch", user_id: "e2e-viewer-0", award_id: "like" },
  });
  expect(grant.ok(), await grant.text()).toBe(true);

  await selectWorkspaceTab(page, "live", "recap");
  const art = page.locator(".live-recap-achievement-name img");
  await expect(art).toHaveAttribute("src", "/overlay/assets/" + icon);
  await expect.poll(() => art.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.locator("#live-recap-show").click();
  await page.locator("#live-recap-confirm").click();
  await expect(page.locator("#live-recap-download")).toBeEnabled();
  const overlay = await page.context().newPage();
  await overlay.goto(runtime.url + "/overlay/recap");
  const badge = overlay.locator(".recap-achievement__icon");
  await expect(badge).toHaveAttribute("src", "/overlay/assets/" + icon);
  await expect.poll(() => badge.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(overlay.locator(".recap-achievement").filter({has: badge})).toContainText("Night Owl");
  await overlay.close();
  await page.locator("#live-recap-history-tab").click();
  await page.locator(".live-recap-history-row").first().click();
  await expect(art).toBeVisible();
});

test("empty review queue gives a single neutral hint at desktop and mobile widths", async ({ page }) => {
  await selectWorkspaceTab(page, "live", "review");
  const panel = page.locator("#ai-review-panel");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const empty = panel.locator(".empty-state");
    await expect(empty).toHaveCount(1);
    await expect(empty).toHaveText("No messages awaiting approval.");
    await expect(empty).toBeVisible();
    await expect(empty).toHaveCSS("box-shadow", "none");
    await expect(panel.locator("select").first()).toBeEnabled();
  }
});

test("Studio source rail transitions unless motion is reduced", { tag: "@browser" }, async ({page, runtime}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto(runtime.url + "/#/studio");
  await page.locator('[data-studio-add-to-obs-action="done"]').click();
  const toggle = page.locator("#studio-surface-collapse");
  const firstTrack = () => page.locator(".studio-layout").evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ")[0]);
  await page.locator(".studio-layout").evaluate(el => {
    el.addEventListener("transitionrun", event => {
      if (event.target === el && (event as TransitionEvent).propertyName === "grid-template-columns")
        el.setAttribute("data-transition", "started");
    });
  });
  await toggle.click();
  await expect(page.locator(".studio-layout")).toHaveAttribute("data-transition", "started");
  await expect.poll(firstTrack).toBe("76px");
  await page.emulateMedia({reducedMotion:"reduce"});
  await toggle.click();
  await expect(page.locator(".studio-layout")).toHaveCSS("transition-property", "none");
  await expect.poll(firstTrack).toBe("240px");
});

test("essential Studio copies the actual source URL and reveals it when blocked", { tag: "@browser" }, async ({page, runtime}) => {
  await page.goto(runtime.url + "/#/studio");
  await page.locator('[data-studio-add-to-obs-action="done"]').click();
  await page.locator("#studio-mode-essentials").click();
  const copy = page.locator("#preview-action-1");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {value: {writeText: async (url: string) => {
      document.body.dataset.copied = url;
    }}, configurable: true});
  });
  await copy.click();
  await expect(page.locator("body")).toHaveAttribute("data-copied", runtime.url + "/overlay");
  await page.locator("#studio-surface-recap").click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {value: undefined});
    document.execCommand = () => {
      const data = new DataTransfer();
      const event = new Event("copy", {cancelable:true});
      Object.defineProperty(event, "clipboardData", {value: data});
      document.dispatchEvent(event);
      document.body.dataset.copied = data.getData("text/plain");
      return event.defaultPrevented;
    };
  });
  await copy.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-copied", runtime.url + "/overlay/recap");
  await page.evaluate(() => {document.execCommand = () => true;});
  await copy.click();
  const manual = page.locator("#studio-follow-url-compact");
  await expect(manual).toBeInViewport();
  await expect(manual).toHaveValue(runtime.url + "/overlay/recap");
  await expect(manual).toBeFocused();
  await expect(page.locator("#studio-copy-status")).toContainText("manually");
});
