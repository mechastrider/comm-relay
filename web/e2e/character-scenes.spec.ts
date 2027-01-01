import type { Locator, Page } from "@playwright/test";
import { test, expect } from "./fixtures";

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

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
  await page.getByRole("tab", { name: "Participants" }).click();
  await expect(pane.getByText("Include silent witnesses")).toBeVisible();
  await page.getByRole("tab", { name: "Script", exact: true }).click();
  await button("+ Streamer line").click();
  await page.getByLabel("Operator prompt").fill("Read the map");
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
  await expect(
    page.locator(".scene-rehearsal").getByText("Read the map", { exact: true }),
  ).toBeVisible();
  expect(
    (await (await page.request.get(runtime.url + "/api/scenes/status")).json())
      .id,
  ).toBe("");
  const previous = button("Previous step");
  const next = button("Next step");
  await expect(previous).toBeDisabled();
  await next.hover();
  await expect(next.getByRole("tooltip")).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath("transport.png") });
  await next.click();
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(previous).toBeDisabled();
  await expect(pane.locator(".scene-rehearsal")).toContainText("Read the map");
  await button("Stop").click();
  await button("Rehearse").click();
  await button("Continue").click();
  const bar = pane.locator(".scene-rehearsal");
  await bar.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(bar).toContainText("Paused");
  await button("Continue").click();
  await expect(pane.getByText("Rehearsal complete")).toBeVisible();
  await expect(button("Rehearse")).toBeEnabled();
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
  await button("Rehearse").click();
  await button("Continue").focus();
  await page.keyboard.press("Tab");
  await expect(next).toBeFocused();
  await expect(next.getByRole("tooltip")).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath("transport-mobile.png") });
  await page.keyboard.press("Enter");
  await expect(next).toBeFocused();
  await expect(next).toBeDisabled();
  await previous.click();
  await button("Stop").hover();
  await expect(button("Stop").getByRole("tooltip")).toBeInViewport({
    ratio: 0.99,
  });
  await button("Stop").click();
  await page.locator("#scenes-live-tab").click();
  await pane.locator(".pult-back").click();
  await pane.getByRole("searchbox").fill("Ord");
  await pane.locator(".scene-child").click();
  await expect(pane.getByRole("list", { name: "Script" }).locator("li")).toHaveCount(2);
  await button("Play").click();
  await expect(pane.locator(".scene-live-current")).toContainText("Read the map");
  await expect(pane.locator('[aria-current="step"]')).toContainText("Read the map");
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(button("Continue")).toBeInViewport();
    await expect(pane.getByRole("separator")).toHaveCount(width === 390 ? 0 : 1);
    const min = width === 390 ? 44 : 38;
    for (const control of [button("Continue"), button("Next step"), button("Close scene")]) {
      await expect(control).toBeInViewport({ratio: 1});
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(min);
    }
    await button("Go to discussion").focus();
    await page.keyboard.press("Tab");
    await expect(button("Close scene")).toBeFocused();
    await expect(button("Close scene").getByRole("tooltip")).toBeInViewport();
    await page.screenshot({ path: info.outputPath("live-" + width + ".png") });
  }
  const remote = await page.context().newPage();
  await remote.goto(runtime.url + "/dock/messages");
  await remote.locator("#open-scenes").click();
  await remote.frameLocator("#scenes-frame").getByRole("button", { name: "Continue", exact: true }).click();
  await expect(pane.getByText("Discussion", { exact: true })).toBeVisible();
  await button("Close scene").click();
  await expect(remote.frameLocator("#scenes-frame").getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await remote.close();
  await page.setViewportSize({ width: 390, height: 800 });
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
  await expect(dock.getByText("Script complete. Keep the scene open")).toBeInViewport();
  await action("Close scene").click();
  await expect(dock.getByText("Scene closed")).toBeVisible();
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
              take_inputs: {character:"pilot",image:"portrait",text:"Check engines",voice_id:"voice",delivery:"neutral"},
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
  await expect(overlay.locator(".alert-ai-question")).toHaveCount(0);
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
  const emotion = page.locator(".scene-emotion");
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

test("listen without locking, switch takes, rehearse and recover from audio errors", async ({
  page,
  runtime,
}, info) => {
  const api = runtime.url + "/api";
  await prepareRecording(page, api);
  const library = await (await page.request.get(api + "/scenes")).json();
  const scene = library.episodes[0].scenes[0];
  const line = scene.cues[0];
  scene.cues.push({ ...line, id: "second" });
  library.ready.second = true;
  await page.route("**/api/scenes", (route) =>
    route.fulfill({ json: library }),
  );
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes("/overlay/assets/")) {
        Object.assign(window, { currentTake: this });
        this.playbackRate = 2;
      }
      return play.call(this);
    };
  });
  await page.goto(runtime.url + "/?listen#/scenes");
  await page.locator(".scene-child").click();
  const editor = page.locator(".scene-cue-editor");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const rows = page.locator(".scene-cues .pult-leaf");
  const listen = button("Прослушать");
  const rehearse = button("Репетиция");
  await listen.click();
  await expect(editor.locator("textarea")).toBeEditable();
  await expect(page.locator(".scene-rehearsal")).toHaveCount(0);
  await expect(button("Остановить · 1")).toBeVisible();
  await expect(listen).toBeVisible();
  await expect(page.getByText("Сцена закрыта")).toHaveCount(0);
  await rows.last().click();
  await button("Прослушать · 1").click();
  await expect(rows.last()).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".scene-fields")).toBeEnabled();
  const player = () =>
    page.evaluateHandle(
      () =>
        (window as unknown as { currentTake: HTMLAudioElement }).currentTake,
    );
  const first = await player();
  await button("Прослушать · 2").click();
  expect(await first.evaluate((el) => el.paused)).toBe(true);
  await page.screenshot({ path: info.outputPath("listening.png") });
  const second = await player();
  await rows.first().click();
  expect(await second.evaluate((el) => el.paused)).toBe(true);
  await expect(listen).toBeEnabled();
  await rehearse.click();
  const bar = page.locator(".scene-rehearsal");
  await bar.getByRole("button", { name: "Пауза" }).click();
  const previous = bar.getByRole("button", { name: "Предыдущий шаг" });
  const next = bar.getByRole("button", { name: "Следующий шаг" });
  const paused = await player();
  expect(await paused.evaluate((el) => el.paused)).toBe(true);
  await next.click();
  await expect(rows.last()).toHaveAttribute("aria-current", "true");
  await expect(bar).toContainText("На паузе");
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(rows.first()).toHaveAttribute("aria-current", "true");
  await expect(bar).toContainText("На паузе");
  await bar.getByRole("button", { name: "Продолжить" }).click();
  const restarted = await player();
  await next.click();
  expect(await restarted.evaluate((el) => el.paused)).toBe(true);
  await previous.click();
  await expect(rows.first()).toHaveAttribute("aria-current", "true");
  await expect(rows.last()).toHaveAttribute("aria-current", "true");
  await expect(page.getByText("Репетиция завершена")).toBeVisible();
  await expect(editor.locator("textarea")).toBeEditable();
  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = () =>
      Promise.reject(new Error("offline"));
  });
  await listen.click();
  await expect(page.getByRole("alert")).toContainText(
    "Не удалось воспроизвести",
  );
  await expect(listen).toBeEnabled();
  await rehearse.click();
  await expect(page.getByRole("alert")).toContainText(
    "Не удалось воспроизвести",
  );
  await expect(bar).toHaveCount(0);
  await expect(listen).toBeEnabled();
  expect(
    (await (await page.request.get(api + "/scenes/status")).json()).id,
  ).toBe("");
});

test("autoplay is opt-in and only follows a single generation command", async ({
  page,
  runtime,
}) => {
  const api = runtime.url + "/api";
  await prepareRecording(page, api);
  const library = await (await page.request.get(api + "/scenes")).json();
  const missing = structuredClone(library);
  delete missing.episodes[0].scenes[0].cues[0].audio;
  missing.ready = {};
  let completed = 0;
  let ready = false;
  await page.route("**/api/scenes", (route) =>
    route.fulfill({ json: ready ? library : missing }),
  );
  await page.route("**/api/scenes/recordings", (route) => {
    if (route.request().method() === "POST") {
      completed++;
      ready = true;
    }
    return route.fulfill({
      json: {
        version: String(completed),
        paused: false,
        items: completed
          ? [{ id: String(completed), cue: "line", state: "done" }]
          : [],
      },
    });
  });
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes("/overlay/assets/"))
        document.body.dataset.autoplay = "yes";
      return play.call(this);
    };
  });
  await page.goto(runtime.url + "/?auto#/scenes");
  await page.locator(".scene-child").click();
  const auto = page.getByRole("checkbox", { name: /Прослушивать после/ });
  const generate = page.getByRole("button", { name: "Озвучить", exact: true });
  await expect(auto).not.toBeChecked();
  await generate.click();
  await expect(
    page.getByRole("button", { name: "Перезаписать" }),
  ).toBeEnabled();
  await expect(page.locator("body")).not.toHaveAttribute(
    "data-autoplay",
    "yes",
  );
  await auto.check();
  ready = false;
  completed = 0;
  await page.reload();
  await page.locator(".scene-child").click();
  await expect(auto).toBeChecked();
  await page.getByRole("button", { name: /Озвучить недостающие · 1/ }).click();
  const replace = page.getByRole("button", { name: "Перезаписать" });
  await expect(replace).toBeEnabled();
  await expect(page.locator("body")).not.toHaveAttribute(
    "data-autoplay",
    "yes",
  );
  await replace.click();
  await expect(page.locator("body")).toHaveAttribute("data-autoplay", "yes");
  await expect(page.locator(".scene-cue-editor textarea")).toBeEditable();
});

test("hover and keyboard focus leave the scrollbar clear of actions @browser", async ({
  page,
  runtime,
}, info) => {
  const api = runtime.url + "/api";
  await prepareRecording(page, api);
  const library = await (await page.request.get(api + "/scenes")).json();
  const episode = library.episodes[0];
  const scene = episode.scenes[0];
  const line = scene.cues[0];
  scene.cues = Array.from({ length: 24 }, (_, i) => ({
    ...line,
    id: "cue" + i,
    text: "Командиры, у нас входящее сообщение по закрытому каналу. " + i,
  }));
  library.ready = Object.fromEntries(
    scene.cues.map((cue: { id: string }) => [cue.id, true]),
  );
  for (let i = 1; i < 20; i++)
    episode.scenes.push({
      ...scene,
      id: "scene" + i,
      title: "Checklist " + i,
      cues: [],
    });
  await page.route("**/api/scenes", (r) => r.fulfill({ json: library }));
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto(runtime.url + "/?scroll#/scenes");
  const tree = page.locator("#workspace-scenes .pult-list");
  const list = page.locator(".scene-cues");
  const buttons = list.locator(".icon-btn");
  const check = async (container: Locator, button: Locator) => {
    await expect
      .poll(() => container.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(0);
    await button.scrollIntoViewIfNeeded();
    const before = await button.boundingBox();
    await button.hover();
    const edge = await container.evaluate((el) => ({
      right: el.getBoundingClientRect().left + el.clientLeft + el.clientWidth,
      gutter:
        Math.round(el.getBoundingClientRect().width) -
        el.clientLeft * 2 -
        el.clientWidth,
    }));
    const box = await button.boundingBox();
    expect(box!.x).toBeCloseTo(before!.x, 0);
    const gap = edge.right - box!.x - box!.width;
    expect(gap).toBeGreaterThanOrEqual(edge.gutter ? 4 : 20);
    if (container === list && edge.gutter) expect(gap).toBeLessThanOrEqual(6);
    expect(
      await container.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
  };
  await check(tree, tree.locator(".audience-catalog-list__header button"));
  await tree.locator(".scene-child").first().click();
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 760 });
    await check(list, buttons.first());
    const box = await buttons.first().boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(width === 390 ? 44 : 38);
    await page.screenshot({
      path: info.outputPath("scroll-" + width + ".png"),
    });
    await buttons.last().focus();
    await expect(buttons.last()).toBeFocused();
    await check(list, buttons.last());
    expect((await buttons.last().boundingBox())!.x).toBeCloseTo(box!.x, 0);
    await buttons.last().press("Enter");
    await expect(buttons.last()).toHaveAccessibleName(/Остановить/);
    await buttons.last().press("Enter");
  }

  // Emulate an overlay host in CI by removing layout-consuming tracks before boot.
  await page.route("**/*.css", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body:
        (await response.text()) + "\n* { scrollbar-width: none !important; }",
    });
  });
  await page.goto(runtime.url + "/?overlay-scroll#/scenes");
  await check(tree, tree.locator(".audience-catalog-list__header button"));
  await tree.locator(".scene-child").first().click();
  await check(list, buttons.first());
  await expect(page.locator("html")).toHaveAttribute(
    "data-overlay-scrollbars",
    "",
  );
  await page.screenshot({ path: info.outputPath("scroll-overlay.png") });
});

test("script-only participants and explicit next scene in a short dock", async ({
  page,
  runtime,
}, info) => {
  const api = runtime.url + "/api";
  await prepareRecording(page, api);
  await page.evaluate(() =>
    localStorage.setItem("commRelay.uiLocale", "ru-RU"),
  );
  await page.goto(runtime.url + "/?cast#/scenes");
  await page.locator(".scene-child").click();
  await page.getByRole("tab", { name: "Участники" }).click();
  await page.getByLabel(/Только сценарные реплики/).check();
  await page.screenshot({ path: info.outputPath("participant.png") });
  await page.getByRole("button", { name: "Сохранить изменения" }).click();
  const read = async () => (await page.request.get(api + "/scenes")).json();
  await expect
    .poll(async () => (await read()).episodes[0].scenes[0].script_only)
    .toEqual(["pilot"]);
  const lib = await read();
  lib.episodes[0].scenes.push({
    id: "after",
    title: "Departure",
    description: "Await orders",
    cast: { pilot: "" },
    cues: [{ id: "prompt", kind: "wait", hint: "Go" }],
  });
  expect(
    (await page.request.post(api + "/scenes/save", { data: lib })).ok(),
  ).toBeTruthy();
  await page.setViewportSize({ width: 340, height: 345 });
  await page.goto(runtime.url + "/dock/messages");
  await page.locator("#open-scenes").click();
  const dock = page.frameLocator("#scenes-frame");
  const button = (name: string) =>
    dock.getByRole("button", { name, exact: true });
  await button("Запустить").click();
  await button("Пауза").click();
  await button("Продолжить с начала шага").focus();
  await expect(
    button("Продолжить с начала шага").getByRole("tooltip"),
  ).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath("paused.png") });
  await button("Перейти к обсуждению").click();
  await expect(dock.getByText("Pilot")).toHaveCount(0);
  await expect(dock.getByText("Await orders")).toBeVisible();
  await page.screenshot({ path: info.outputPath("discussion.png") });
  await dock
    .getByRole("button", { name: /Следующая сцена.*Departure/ })
    .click();
  await expect(dock.locator(".scene-current")).toContainText("Go");
  await button("Продолжить").click();
  await expect(dock.getByText("Конец эпизода")).toBeVisible();
  await expect(dock.getByText("Pilot")).toBeVisible();
  await button("Сбросить историю эпизода").click();
  await dock
    .locator(".scene-row")
    .getByRole("button", { name: "Сбросить историю эпизода" })
    .click();
  await expect(dock.getByText("История эпизода очищена")).toBeVisible();
});

test("rehearsal follows row selection and yields to editing and navigation", async ({
  page,
  runtime,
}, info) => {
  const api = runtime.url + "/api";
  await prepareRecording(page, api);
  const library = await (await page.request.get(api + "/scenes")).json();
  const episode = library.episodes[0];
  const scene = episode.scenes[0];
  scene.cues.push(
    { id: "delay", kind: "pause", millis: 60000 },
    { id: "manual", kind: "streamer", hint: "Your turn" },
  );
  episode.scenes.push({
    id: "next",
    title: "After",
    cast: {},
    cues: [{ id: "stop", kind: "wait", hint: "Landing" }],
  });
  await page.route("**/api/scenes", (route) =>
    route.fulfill({ json: library }),
  );
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes("/overlay/assets/")) {
        Object.assign(window, { lastTake: this });
        this.playbackRate = 0.25;
      }
      return play.call(this);
    };
  });
  await page.goto(runtime.url + "/?selection#/scenes");
  const children = page.locator(".scene-child");
  await children.first().click();
  const start = page.getByRole("button", { name: "Репетиция", exact: true });
  const bar = page.locator(".scene-rehearsal");
  const rows = page.locator(".scene-cues .pult-leaf");
  const takePaused = () =>
    page.evaluate(
      () =>
        (window as unknown as { lastTake: HTMLAudioElement }).lastTake?.paused,
    );
  await start.click();
  await expect.poll(takePaused).toBe(false);
  await rows.nth(1).click();
  await expect.poll(takePaused).toBe(true);
  await expect(bar).toContainText("Репетиция · 2/3");
  await bar.getByRole("button", { name: "Пауза" }).click();
  await rows.first().click();
  await expect(bar).toContainText("На паузе · 1/3");
  expect(await takePaused()).toBe(true);
  await rows.last().click();
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(rows.last()).toHaveAttribute("aria-current", "true");
  await start.click();
  await rows.last().click();
  await expect(bar).toContainText("Ожидание вашей реплики");
  await page.screenshot({ path: info.outputPath("waiting.png") });
  await bar.getByRole("button", { name: "Остановить" }).click();
  await expect(rows.last()).toHaveAttribute("aria-current", "true");
  await start.click();
  await rows.nth(1).click();
  const field = page.locator(".scene-cue-editor input[type=number]");
  await field.click();
  await expect(bar).toHaveCount(0);
  await expect(field).toBeFocused();
  await field.fill("2500");
  await expect(field).toHaveValue("2500");
  await page.getByRole("button", { name: "Отменить правки" }).click();
  await page.locator("#discard-changes-confirm").click();
  await start.click();
  await expect.poll(takePaused).toBe(false);
  await children.last().click();
  await expect(bar).toHaveCount(0);
  await expect.poll(takePaused).toBe(true);
  await expect(rows.first()).toContainText("Landing");
  await start.click();
  await page.getByRole("tab", { name: "Контекст" }).click();
  await expect(bar).toHaveCount(0);
  await page.getByRole("tab", { name: "Сценарий" }).click();
  await start.click();
  await page.locator(".scene-branch .pult-leaf").click();
  await expect(bar).toHaveCount(0);
  await children.first().click();
  await start.click();
  await expect.poll(takePaused).toBe(false);
  await page.locator('[data-workspace-nav="interactive"]:visible').click();
  await expect.poll(takePaused).toBe(true);
});

test("background recording keeps drafts editable and follows navigation", async ({
  page,
  runtime,
}, info) => {
  const api = runtime.url + "/api";
  await prepareRecording(page, api);
  const lib = await (await page.request.get(api + "/scenes")).json();
  const scene = lib.episodes[0].scenes[0];
  scene.cues.push(
    {
      id: "next",
      kind: "line",
      text: "Next",
      image: "portrait",
      character: "pilot",
    },
    {
      id: "last",
      kind: "line",
      text: "Last",
      image: "portrait",
      character: "pilot",
    },
  );
  lib.episodes[0].scenes.push({
    id: "after",
    title: "After",
    cast: {},
    cues: [{ id: "wait", kind: "wait" }],
  });
  const saved = await page.request.post(api + "/scenes/save", { data: lib });
  expect(saved.ok()).toBeTruthy();
  const queue = {
    version: "0",
    paused: false,
    items: [] as { id: string; cue: string; state: string }[],
  };
  await page.route("**/api/scenes/recordings", (route) => {
    if (route.request().method() === "POST") {
      const cmd = route.request().postDataJSON();
      if (cmd.action === "missing") {
        expect(cmd.id).toBe("flight");
        queue.items = [
          { id: "one", cue: "next", state: "running" },
          { id: "two", cue: "last", state: "queued" },
        ];
      } else if (cmd.action === "cancel") {
        queue.items[1].state = "canceled";
      } else queue.paused = cmd.action === "pause";
      queue.version = String(Number(queue.version) + 1);
    }
    return route.fulfill({ json: queue });
  });
  await page.goto(runtime.url + "/?queue#/scenes");
  const tree = page.locator(".scene-child");
  await tree.first().click();
  await page.getByRole("button", { name: /Озвучить недостающие · 2/ }).click();
  const panel = page.locator(".scene-recordings");
  await expect(panel).toContainText("Checklist");
  await expect(page.locator(".scene-fields")).toBeEnabled();
  await page.getByRole("button", { name: "Прослушать · 1" }).click();
  await panel.getByRole("button", { name: "Показать очередь" }).click();
  await expect(panel.locator("li")).toHaveCount(2);
  await page.screenshot({ path: info.outputPath("queue.png") });
  await panel.getByRole("button", { name: /Приостановить после/ }).click();
  await expect(panel).toContainText("Озвучка на паузе");
  await tree.last().click();
  await expect(panel).toBeVisible();
  await page.locator('[data-workspace-nav="interactive"]:visible').click();
  await page.locator(".recording-shortcut").click();
  await panel.getByRole("button", { name: "Продолжить очередь" }).click();
  await tree.first().click();
  await page.locator(".scene-cue-editor textarea").fill("Updated");
  await page.setViewportSize({ width: 390, height: 720 });
  await expect(panel).toBeInViewport();
  await page.screenshot({ path: info.outputPath("queue-mobile.png") });
  await panel.getByRole("button", { name: /Отменить оставшиеся/ }).click();
  await expect(page.locator(".scene-cue-editor textarea")).toHaveValue(
    "Updated",
  );
  await page.getByRole("button", { name: "Сохранить изменения" }).click();
  await expect(
    page.getByText("Сохранено", { exact: true }).first(),
  ).toBeVisible();
});

test("server restores queued scene recordings paused without spending", async ({
  page,
  runtime,
}) => {
  const api = runtime.url + "/api/scenes";
  await prepareRecording(page, runtime.url + "/api");
  const lib = await (await page.request.get(api)).json();
  const scene = lib.episodes[0].scenes[0];
  scene.cues.push({
    id: "next",
    kind: "line",
    text: "Next",
    image: "portrait",
    character: "pilot",
  });
  lib.episodes[0].scenes.push({
    id: "hold",
    title: "Waiting",
    cast: {},
    cues: [{ id: "wait", kind: "wait" }],
  });
  const saved = await page.request.post(api + "/save", { data: lib });
  expect(saved.ok()).toBeTruthy();
  const play = await page.request.post(api + "/control", {
    data: { action: "play", id: "hold", revision: 0 },
  });
  expect(play.ok()).toBeTruthy();
  await page.goto(runtime.url + "/?persist#/scenes");
  await page.locator(".scene-child").first().click();
  await page.getByRole("button", { name: /Озвучить недостающие · 1/ }).click();
  await expect(page.locator(".scene-recordings")).toContainText("В очереди");
  await page.goto("about:blank");
  await runtime.restart();
  const queue = async () =>
    (await page.request.get(api + "/recordings")).json();
  expect(await queue()).toMatchObject({
    paused: true,
    reason: "restart",
    items: [{ cue: "next", state: "queued" }],
  });
  await page.goto(runtime.url + "/?restored#/scenes");
  await expect(page.locator(".scene-recordings")).toContainText(
    "После перезапуска",
  );
  await page.getByRole("button", { name: /Отменить оставшиеся/ }).click();
  await expect(page.locator(".scene-recordings")).toContainText("Отменено");
  expect((await queue()).items[0].state).toBe("canceled");
});

test("scene occupancy and refusal are visible without leaving dock chat", async ({ page, runtime }) => {
  let phase = "waiting";
  let rejections = 1;
  await page.route("**/api/ai-messages/external-control", route => route.fulfill({
    json: { enabled: true, scene_rejections: rejections,
      scene: phase ? { phase, title: "Arrival", step: 2, count: 4 } : null },
  }));
  await page.goto(runtime.url + "/dock/messages");
  const scenes = page.locator("#open-scenes");
  const hint = page.locator("#scene-hint");
  await expect(scenes).toHaveAttribute("title", /Arrival.*2\/4/);
  await expect(hint).toBeHidden();
  rejections++;
  await expect(hint).toBeVisible();
  await expect(scenes).toHaveClass(/scene-rejected/);
  await expect(page.locator("#open-chat")).toHaveAttribute("aria-selected", "true");
  phase = "discussion";
  await expect(scenes).toHaveAttribute("data-phase", phase);
  await expect(hint).toBeHidden();
  phase = "";
  await expect(scenes).toHaveAttribute("title", "Scenes");
});

test("scene dock drains reviews, backs out, refreshes conflicts and reports transition failure", async ({
  page,
  runtime,
}) => {
  let live = {
    id: "scene",
    title: "Briefing",
    phase: "discussion",
    revision: 5,
    cast: [],
    outstanding: 2,
    reviews: 1,
    playback: 1,
    transition: "",
    transition_failed: false,
  };
  const modes: string[] = [];
  await page.route("**/api/scenes/status", (route) => route.fulfill({ json: live }));
  await page.route("**/api/scenes/control", (route) => {
    const { action, mode, revision } = route.request().postDataJSON();
    expect(action).toBe("close");
    expect(revision).toBe(live.revision);
    modes.push(mode);
    live = { ...live, revision: revision + 1 };
    if (modes.length === 3) return route.fulfill({ status: 409, json: { error: "conflict" } });
    live = {
      ...live,
      transition: mode === "wait" ? "close" : "",
      phase: mode === "wait" ? "draining" : "discussion",
      transition_failed: mode === "cancel",
    };
    return route.fulfill({ json: live });
  });
  await page.goto(runtime.url + "/#/dock-scenes");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Close scene").click();
  await expect(page.getByRole("status")).toContainText("In review 1");
  await button("Wait for replies").click();
  await expect(page.getByText(/Waiting for replies/)).toBeVisible();
  await button("Back").click();
  await button("Close scene").click();
  await button("Cancel replies and proceed").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await button("Close scene").click();
  await button("Cancel replies and proceed").click();
  await expect(page.getByRole("alert")).toContainText("Transition failed");
  expect(modes).toEqual(["wait", "back", "cancel", "cancel"]);
});

test("portrait gallery keeps compatible recordings and confirms stale audio after listening", async ({
  page,
  runtime,
}, info) => {
  const api = runtime.url + "/api";
  await prepareRecording(page, api);
  const config = await (await page.request.get(api + "/config")).json();
  const images = config.ai_messages.characters[0].images;
  images.push(
    { ...images[0], id: "calm", description: "Спокойное лицо" },
    { ...images[0], id: "urgent", delivery: "urgent", description: "Тревога" },
    {
      ...images[0],
      id: "radio",
      voice_id: "radio",
      delivery: "dry",
      description: "Связь по рации",
    },
  );
  const updated = await page.request.post(api + "/config/update", {
    data: config,
  });
  expect(updated.ok(), await updated.text()).toBe(true);
  const library = async () => (await page.request.get(api + "/scenes")).json();
  const original = (await library()).episodes[0].scenes[0].cues[0];
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      this.playbackRate = 4;
      return play.call(this);
    };
  });
  await page.goto(runtime.url + "/?gallery#/scenes");
  await page.locator(".scene-child").click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const gallery = page.locator("#scene-portraits");
  const picker = page.locator(".scene-emotion");
  const save = button("Сохранить изменения");
  const status = page.locator(".scene-take-status");
  await expect(page.locator(".scene-cue img")).toHaveCount(1);
  await button("Увеличить портрет").click();
  await expect(gallery.locator(".scene-zoom img")).toBeVisible();
  await page.keyboard.press("Escape");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await picker.click();
    await expect(gallery.locator("[aria-pressed=true]")).toHaveCount(1);
    await expect(gallery.getByText("Другая подача")).toBeVisible();
    await expect(gallery.getByText("Другой голос")).toBeVisible();
    await expect(
      gallery.getByRole("button", { name: "Закрыть" }),
    ).toBeInViewport();
    expect(
      await gallery
        .locator(".dialog-body")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: info.outputPath("gallery-" + width + ".png"),
    });
    await page.keyboard.press("Escape");
    await expect(picker).toBeFocused();
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await picker.click();
  await gallery.getByRole("searchbox").fill("спокойное лицо");
  await expect(gallery.locator(".pult-leaf")).toHaveCount(1);
  await gallery.getByRole("searchbox").press("Tab");
  await page.keyboard.press("Enter");
  await expect(status).toContainText("Запись подходит");
  await save.click();
  await expect(save).toBeDisabled();
  expect((await library()).ready.line).toBe(true);
  await page.screenshot({ path: info.outputPath("cue.png") });
  await picker.click();
  await gallery.getByText("Связь по рации").click();
  await page.locator(".scene-cue-editor textarea").fill("Check engines!");
  await save.click();
  await expect(status).toContainText("Другой голос");
  await expect(status).toContainText("Другая подача");
  await expect(status).toContainText("Изменён текст");
  const accept = page
    .locator(".scene-cue-editor")
    .getByRole("button", {
      name: "Использовать существующий дубль",
      exact: true,
    });
  await expect(accept).toBeDisabled();
  await button("Прослушать").click();
  await expect(accept).toBeEnabled();
  await accept.click();
  await page.keyboard.press("Escape");
  expect((await library()).ready.line).toBe(false);
  await accept.click();
  await page
    .locator("#accept-take")
    .getByRole("button", { name: "Использовать существующий дубль" })
    .click();
  await expect(status).toHaveText("Озвучено");
  const after = await library();
  expect(after.ready.line).toBe(true);
  expect(after.episodes[0].scenes[0].cues[0]).toMatchObject({
    audio: original.audio,
    image: "radio",
    take_inputs: { voice_id: "radio", delivery: "dry", text: "Check engines!" },
  });
});

test("missing artwork leaves local audition available and missing audio disables reuse", async ({
  page,
  runtime,
}) => {
  const api = runtime.url + "/api";
  await prepareRecording(page, api);
  const library = await (await page.request.get(api + "/scenes")).json();
  library.ready.line = false;
  library.sounds.line.portrait = false;
  await page.route("**/api/scenes", (route) =>
    route.fulfill({ json: library }),
  );
  const config = await (await page.request.get(api + "/config")).json();
  const image = config.ai_messages.characters[0].images[0];
  await page.route("**/overlay/assets/" + image.asset + "*", (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.goto(runtime.url + "/?unavailable#/scenes");
  await page.locator(".scene-child").click();
  const status = page.locator(".scene-take-status");
  await expect(status).toContainText("Портрет недоступен");
  await expect(page.locator(".scene-portrait-picker [role=img]")).toBeVisible();
  const listen = page.getByRole("button", { name: "Прослушать", exact: true });
  await expect(listen).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Репетиция", exact: true }),
  ).toBeDisabled();
  await listen.click();
  await expect(
    page.getByRole("button", { name: "Остановить · 1" }),
  ).toBeVisible();
  library.sounds.line.available = false;
  library.sounds.line.compatible = false;
  await page.reload();
  await page.locator(".scene-child").click();
  await expect(status).toContainText("Аудиофайл недоступен");
  await expect(listen).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Использовать существующий дубль" }),
  ).toHaveCount(0);
});

test("live script follows a long Russian scene while transport stays reachable", async ({
  page, runtime,
}, info) => {
  const config = await (await page.request.get(runtime.url + "/api/config")).json();
  config.admin.time_locale = "ru-RU";
  expect((await page.request.post(runtime.url + "/api/config/update", { data: config })).ok()).toBe(true);
  const api = runtime.url + "/api/scenes";
  const library = await (await page.request.get(api)).json();
  library.episodes = [{
    id: "arrival", title: "Прибытие", scenes: [{
      id: "contact", title: "Первый контакт", cast: {},
      description: "Уточнить у капитана цель миссии.",
      cues: Array.from({ length: 24 }, (_, i) => ({
        id: "step" + i, kind: "streamer", hint: "Вопрос капитану №" + (i + 1),
      })),
    }],
  }];
  const saved = await page.request.post(api + "/save", { data: library });
  expect(saved.ok(), await saved.text()).toBeTruthy();
  await page.evaluate(() => localStorage.setItem("commRelay.uiLocale", "ru-RU"));
  await page.goto(runtime.url + "/?live-script#/scenes");
  await page.locator("#scenes-live-tab").click();
  await expect(page.getByText("Уточнить у капитана цель миссии.")).toBeVisible();
  await page.getByRole("button", { name: "Запустить", exact: true }).click();
  const current = page.locator(".scene-live-current");
  const advance = page.getByRole("button", { name: "Продолжить", exact: true });
  for (let step = 1; step <= 12; step++) {
    await expect(current).toContainText("Вопрос капитану №" + step);
    await advance.click();
  }
  await expect(current).toContainText("Вопрос капитану №13");
  const script = page.locator(".scene-live-script ol");
  await expect(script.locator('[aria-current="step"]')).toBeInViewport();
  expect(await script.evaluate(list => list.scrollTop)).toBeGreaterThan(0);
  await page.screenshot({path: info.outputPath("script-ru.png")});
  await page.setViewportSize({ width: 390, height: 760 });
  await page.locator("#workspace-scenes .pult-back").click();
  await page.locator(".scene-return").click();
  await expect(advance).toBeInViewport({ratio: 1});
  await expect(current).toContainText("Вопрос капитану №13");
  await expect(script.locator('[aria-current="step"]')).toBeInViewport();
  await page.screenshot({path: info.outputPath("script-ru-narrow.png")});
  await page.getByRole("button", { name: "Закрыть сцену" }).click();
  await expect(page.getByText("Сцена закрыта")).toBeVisible();
});

test("Scenes guides the first setup and keeps an empty search recoverable", async ({ page }) => {
  await page.locator('[data-workspace-nav="scenes"]:visible').click();
  const pane = page.locator("#workspace-scenes");
  const search = pane.getByRole("searchbox");
  await expect(pane.getByText("No episodes yet.")).toBeVisible();
  await expect(search).toHaveCount(0);
  await page.locator("#scenes-episodes-tab").press("ArrowRight");
  await expect(pane.getByText(/On the Episodes tab, select Add episode/)).toBeVisible();
  await page.locator("#scenes-live-tab").press("ArrowLeft");
  await pane.getByRole("button", { name: "Add episode" }).click();
  await pane.getByRole("button", { name: "Save changes" }).click();
  await expect(pane.getByText("Saved", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#scenes-live-tab").click();
  await expect(pane.getByText(/open an existing episode and select Add scene/)).toBeInViewport();
  await pane.locator(".pult-back").click();
  await search.fill("missing");
  await expect(pane.locator(".scene-branch")).toHaveCount(0);
  await search.fill("");
  await expect(pane.locator(".scene-branch")).toBeInViewport();
});
