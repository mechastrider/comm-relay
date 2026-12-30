import { createServer, type ServerResponse } from "node:http";
import type { WebSocketRoute } from "@playwright/test";
import { test, expect } from "./fixtures";

function silentMP3(frames: number) {
  // MPEG-1 Layer III silent frames, 128 kbps at 44.1 kHz.
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  return Buffer.concat(Array(frames).fill(frame));
}

for (const width of [1240, 390]) {
  test("Speech settings at " + width, async ({ page, runtime }, info) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto(runtime.url + "/#/settings/providers");
    await expect(page.locator("#ai-settings-panel")).toBeVisible();
    await page.screenshot({path: info.outputPath("provider.png")});
    await page.goto(runtime.url + "/#/settings/providers/tts");
    const mode = page.locator("select").filter({has: page.locator('option[value="turbo"]')});
    await expect(mode).toHaveValue("");
    await mode.selectOption("turbo");
    await expect(page.locator('input[readonly]').first()).toHaveValue("eleven_v4_turbo");
    const advanced = page.locator("#ai-settings-panel details").filter({has: page.locator('option[value="250"]')});
    await advanced.locator("summary").click();
    const buffer = advanced.locator("select");
    await expect(buffer).toHaveValue("250");
    await buffer.selectOption("500");
    const early = page.locator("#ai-settings-panel .checkbox input").first();
    await early.uncheck();
    await expect(buffer).toBeDisabled();
    await early.check();
    await mode.focus();
    await page.screenshot({path: info.outputPath("turbo.png")});
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await mode.selectOption("flash");
    await expect(page.locator('input[readonly]').first()).toHaveValue("eleven_flash_v2_5");
    await mode.selectOption("stream");
    await expect(page.locator('input[readonly]').first()).toHaveValue("eleven_v4");
    await mode.selectOption("");
    await expect(page.locator('input[role="combobox"]')).toHaveValue("eleven_v4");
  });
}

test("Speech settings persist and test replay spends only one request", async ({page, runtime}) => {
  let calls = 0;
  await page.route("**/api/ai-messages/test", route => {
    calls++;
    expect(route.request().headers().accept).toBe("application/x-ndjson");
    const audio = silentMP3(40).toString("base64");
    const rows = [{chunk: audio}, {
      audio, elapsed_ms: 740, model: "eleven_v4_turbo", socket_closed: true,
      duration_seconds: 1, metrics: {connect: 140, first_audio: 320, characters: 15},
    }];
    return route.fulfill({contentType: "application/x-ndjson", body: rows.map(row => JSON.stringify(row) + "\n").join("")});
  });
  await page.goto(runtime.url + "/#/settings/providers/tts");
  const mode = page.getByLabel("Speech mode", {exact: true});
  await mode.selectOption("turbo");
  await page.locator("#ai-settings-panel button[type=submit]").click();
  await expect(page.getByRole("button", {name: "Test connection TTS"})).toBeEnabled();
  await page.reload();
  await expect(mode).toHaveValue("turbo");
  await page.getByRole("button", {name: "Test connection TTS"}).click();
  expect(calls).toBe(0);
  await page.getByRole("button", {name: "Run paid test"}).click();
  const dialog = page.locator("#ai-paid-test");
  await expect(dialog).toContainText("320 ms");
  await expect(dialog).toContainText("Playback started");
  await expect(dialog).toContainText("connection closed");
  const audio = dialog.locator("audio");
  await expect(audio).toHaveAttribute("src", /^data:audio/);
  await audio.evaluate(async (element: HTMLAudioElement) => {
    await element.play();
    element.pause();
    element.currentTime = 0;
    await element.play();
  });
  expect(calls).toBe(1);
});

test("Both players start MP3 playback before the HTTP response finishes", async ({ page, runtime }) => {
  const frame = silentMP3(1);
  const initial = silentMP3(10);
  const pending: ServerResponse[] = [];
  const server = createServer((_, response) => {
    response.writeHead(200, {"Content-Type": "audio/mpeg", "Cache-Control": "no-store"});
    response.write(initial);
    pending.push(response);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No local port");
    const players = [await page.context().newPage(), await page.context().newPage()];
    const sockets: WebSocketRoute[] = [];
    const reports = [new Set<string>(), new Set<string>()];
    for (const [index, player] of players.entries()) {
      await player.routeWebSocket("**/ws", socket => {
        sockets[index] = socket;
        socket.onMessage(data => {
          const message = JSON.parse(String(data));
          if (message.type === "ai_player") reports[index].add(message.event);
        });
      });
      await player.route("**/overlay/assets/*.mp3*", route =>
        route.continue({url: "http://127.0.0.1:" + address.port + "/sample.mp3"}));
      await player.goto(runtime.url + (index ? "/overlay/alert" : "/#/live"));
      if (!index) await player.locator("#live-contracts-tab").click();
      await expect.poll(() => reports[index].has("register")).toBe(true);
    }
    const send = (payload: object) => sockets.forEach(socket => socket.send(JSON.stringify(payload)));
    const alert = {
      type: "alert", source: "ai_message", kind: "character_reply", name: "Speaker",
      text: "Sample", points: 0, job_id: "stream", priority: 3, sound_file: "ai_sample.mp3",
      sound_volume: 40, duration_ms: 30000, hold_ms: 100, streaming: true,
      expires_at: new Date(Date.now() + 30000).toISOString(),
    };
    send(alert);
    await expect.poll(() => pending.length).toBeGreaterThanOrEqual(2);
    await expect.poll(() => reports.map(events => [...events])).toEqual([["register","started"],["register","started"]]);
    for (const response of pending) response.end(frame);
    await expect.poll(() => reports.every(events => events.has("ended"))).toBe(true);
    // Both queues must advance at actual EOF, long before the advertised safety cap.
    reports.forEach(events => events.clear());
    send({...alert, job_id: "next", sound_file: "ai_next.mp3"});
    await expect.poll(() => reports.every(events => events.has("started"))).toBe(true);
    send({type: "ai_message_cancel", job_ids: ["next"]});
    await expect.poll(() => pending.every(response => response.destroyed)).toBe(true);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
