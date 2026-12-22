import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

test("prepare a scene and conduct it in the narrow messages dock", async ({
  page,
  runtime,
}, info) => {
  await page.locator('[data-workspace-nav="scenes"]:visible').click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Add episode").click();
  const pane = page.locator("#workspace-scenes");
  await page.getByLabel("Title", { exact: true }).fill("");
  await button("Save changes").click();
  await expect(pane.getByRole("alert")).toBeInViewport();
  await page.getByLabel("Title", { exact: true }).fill("Arrival");
  await button("Save changes").click();
  await button("Add scene").click();
  await page.getByLabel("Title", { exact: true }).fill("Orders");
  await page.getByRole("tab", { name: "Script", exact: true }).click();
  await button("+ Streamer line").click();
  await page.getByLabel("Dock prompt").fill("Read the map");
  await page.getByLabel("Content for discussion").fill("I checked the map");
  await button("+ Pause").click();
  await expect(pane.locator(".scene-cues .pult-leaf")).toHaveCount(2);
  await expect(pane.locator(".scene-cue-editor")).toHaveCount(1);
  await pane.locator(".scene-branch .pult-leaf").click();
  await page.locator("#discard-changes-cancel").click();
  await expect(page.getByLabel("Duration in ms")).toHaveValue("1500");
  const divider = pane.getByRole("separator");
  await divider.press("ArrowRight");
  await expect(divider).toBeFocused();
  await divider.press("Enter");
  await button("Save changes").click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("editor.png") });
  await button("Rehearse").click();
  await expect(page.getByText("Read the map", { exact: true })).toBeVisible();
  expect(
    (await (await page.request.get(runtime.url + "/api/scenes/status")).json())
      .id,
  ).toBe("");
  await button("Stop").click();
  await page.setViewportSize({ width: 390, height: 760 });
  await pane.locator(".pult-back").click();
  await pane.locator(".scene-child").click();
  await expect(pane.locator(".scene-cue-editor")).toBeVisible();
  expect(
    await pane
      .locator(".pult-detail > .console-tabs")
      .evaluate((el) => el.clientHeight),
  ).toBeLessThan(60);
  expect(
    await pane.locator(".scene-fields").evaluate((el) => el.clientHeight),
  ).toBeGreaterThan(140);
  await button("Rehearse").scrollIntoViewIfNeeded();
  await expect(button("Rehearse")).toBeInViewport();
  await page.screenshot({ path: info.outputPath("narrow.png") });
  await page.goto(runtime.url + "/dock/messages");
  await page.locator("#open-scenes").click();
  const dock = page.frameLocator("#scenes-frame");
  const action = (name: string) =>
    dock.getByRole("button", { name, exact: true });
  await action("Play").click();
  await expect(dock.getByText(/Read the map/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("dock.png") });
  await action("Continue").click();
  await expect(dock.getByText("Discussion", { exact: true })).toBeVisible();
  await action("Close scene").click();
  await expect(action("Play")).toBeVisible();
});

import { createHash } from "node:crypto";
import { silentWave } from "./silent-wave";

async function prepareRecording(page: Page, api: string) {
  async function upload(
    kind: string,
    name: string,
    mimeType: string,
    buffer: Buffer,
  ) {
    const result = await page.request.post(api + "/overlay/assets/upload", {
      multipart: { kind, file: { name, mimeType, buffer } },
    });
    expect(result.ok(), await result.text()).toBeTruthy();
    return (await result.json()).filename;
  }
  const asset = await upload(
    "alert_image",
    "portrait.png",
    "image/png",
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFO0AAAAASUVORK5CYII=",
      "base64",
    ),
  );
  const wave = Buffer.concat([
    Buffer.from(silentWave(), "base64"),
    Buffer.alloc(64000),
  ]);
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.writeUInt32LE(wave.length - 44, 40);
  const audio = await upload("alert_sound", "take.wav", "audio/wav", wave);
  const config = await (await page.request.get(api + "/config")).json();
  config.ai_messages.characters = [
    {
      id: "pilot",
      label: "Pilot",
      voice_id: "voice",
      default_delivery: "neutral",
      images: [
        {
          id: "portrait",
          asset,
          description:
            "Проверяют связь, просят совета или зовут на помощь. Пилот отвечает командиру, сохраняя спокойствие. "
              .repeat(2)
              .trim(),
        },
      ],
    },
  ];
  config.ai_messages.paused = false;
  config.admin.time_locale = "ru-RU";
  config.admin.command_sound_enabled = true;
  const saved = await page.request.post(api + "/config/update", {
    data: config,
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();
  const take = createHash("sha256")
    .update(
      JSON.stringify([
        "pilot",
        "portrait",
        "Check engines",
        "voice",
        "neutral",
      ]),
    )
    .digest("hex");
  const lib = await (await page.request.get(api + "/scenes")).json();
  lib.episodes = [
    {
      id: "episode",
      title: "Flight",
      scenes: [
        {
          id: "flight",
          title: "Checklist",
          cast: { pilot: "secret" },
          cues: [
            {
              id: "line",
              kind: "line",
              character: "pilot",
              image: "portrait",
              text: "Check engines",
              audio,
              take,
            },
          ],
        },
      ],
    },
  ];
  const stored = await page.request.post(api + "/scenes/save", { data: lib });
  expect(stored.ok(), await stored.text()).toBeTruthy();
}

test("offline recording reaches the alert source and app monitor once", async ({
  page,
  runtime,
}, info) => {
  const api = runtime.url + "/api";
  await prepareRecording(page, api);
  await runtime.restart();
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.evaluate(() =>
    localStorage.setItem("commRelay.uiLocale", "ru-RU"),
  );
  const overlay = await page.context().newPage();
  for (const surface of [page, overlay]) {
    await surface.addInitScript(() => {
      const original = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        this.addEventListener(
          "playing",
          () =>
            (document.body.dataset.played = String(
              Number(document.body.dataset.played ?? 0) + 1,
            )),
          { once: true },
        );
        Object.assign(window, { scenePlayer: this });
        return original.call(this);
      };
    });
    const connected = surface.waitForEvent("websocket");
    await surface.goto(
      runtime.url + (surface === page ? "/?monitor#/scenes" : "/overlay/alert"),
    );
    await connected;
    await surface.mouse.click(5, 5);
  }
  await expect(
    page.getByText("Flight", { exact: true }).first(),
  ).toBeAttached();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await page.locator(".scene-child").click();
  await expect(page.getByLabel("Персонаж", { exact: true })).toHaveValue(
    "pilot",
  );
  await expect(page.locator(".scene-cue-editor textarea")).toHaveValue(
    "Check engines",
  );
  await page.screenshot({ path: info.outputPath("recording.png") });
  const control = async (action: string) => {
    const { revision } = await (
      await page.request.get(api + "/scenes/status")
    ).json();
    const result = await page.request.post(api + "/scenes/control", {
      data: { id: "flight", action, revision },
    });
    expect(result.ok(), await result.text()).toBeTruthy();
  };
  await control("play");
  await expect(overlay.locator("body")).toContainText("Check engines");
  for (const surface of [page, overlay])
    await expect(surface.locator("body")).toHaveAttribute("data-played", "1");
  await control("pause");
  for (const surface of [page, overlay])
    await expect
      .poll(
        () =>
          surface.evaluate(
            () =>
              (window as unknown as { scenePlayer: HTMLMediaElement })
                .scenePlayer.paused,
          ),
        { timeout: 2000 },
      )
      .toBe(true);
  await control("close");
  await overlay.close();
});

test("long emotion descriptions stay inside the scene editor @browser", async ({
  page,
  runtime,
}) => {
  await prepareRecording(page, runtime.url + "/api");
  await page.goto(runtime.url + "/?layout#/scenes");
  await page.locator(".scene-child").click();
  const editor = page.locator(".scene-fields");
  const emotion = page.locator(".scene-cue-editor select").last();
  for (const [width, height] of [
    [1800, 1100],
    [1100, 760],
    [800, 600],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await emotion.focus();
    await expect(emotion).toBeFocused();
    await expect
      .poll(() => editor.evaluate((el) => el.scrollWidth - el.clientWidth), {
        message: "No horizontal scrolling at " + width,
      })
      .toBeLessThanOrEqual(0);
    await emotion.scrollIntoViewIfNeeded();
    await expect(emotion).toBeInViewport({ ratio: 0.99 });
  }
});
