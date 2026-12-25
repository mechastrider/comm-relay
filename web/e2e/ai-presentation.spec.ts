import { silentWave } from "./silent-wave";
import type { WebSocketRoute } from "@playwright/test";
import { test, expect, selectWorkspaceTab } from "./fixtures";

// Exercise the real scrollbar gutter in headless Chromium.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

test("host voice arriving after MVP plays with the level in the app and overlay", async ({ page, runtime }) => {
  const overlay = await page.context().newPage();
  const sockets: WebSocketRoute[] = [];
  for (const target of [page, overlay]) {
    await target.routeWebSocket("**/ws", socket => { sockets.push(socket); });
    await target.route("**/overlay/assets/host.wav*", route => route.fulfill({
      contentType: "audio/wav", body: Buffer.from(silentWave(), "base64"),
    }));
    await target.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = async function () {
        await play.call(this);
        if (this.src.includes("host.wav")) performance.mark("host-played");
      };
    });
  }
  await page.reload();
  await page.locator("#live-contracts-tab").click();
  await overlay.goto(runtime.url + "/overlay/alert");
  await expect.poll(() => sockets.length).toBe(2);
  const send = (frame: object) => sockets.forEach(socket => socket.send(JSON.stringify(frame)));
  send({ type: "alert", source: "award", award_id: "mvp", award_name: "MVP",
    name: "Alice", text: "MVP", points: 100, duration_ms: 1000 });
  send({ type: "viewer_progression", event_id: "promotion", viewer_id: "alice",
    display_name: "Alice", level: { title: "Regular" }, sound_volume: 70, duration_ms: 4000 });
  await expect(overlay.locator(".alert-splash--award")).toBeVisible();
  await expect(overlay.locator(".alert-progression-level")).toHaveText("Regular");
  send({ type: "level_voice", event_id: "promotion", job_id: "host", sound_file: "host.wav",
    duration_ms: 1000, expires_at: new Date(Date.now() + 3500).toISOString() });
  for (const target of [page, overlay]) {
    await expect.poll(() => target.evaluate(() => performance.getEntriesByName("host-played").length)).toBe(1);
  }
});

test("public AI rows bypass command hiding and preserve safe source on reload", async ({page,runtime})=>{
 const cfg=await (await page.request.get(runtime.url+"/api/config")).json();
 cfg.hide_command_messages=true;
 await page.request.post(runtime.url+"/api/config/update",{data:cfg});
 let socket:WebSocketRoute|undefined;
 await page.routeWebSocket("**/ws",route=>{socket=route;});
 await page.goto(runtime.url+"/overlay");
 await expect.poll(()=>!!socket).toBeTruthy();
 const source={type:"message",platform:"twitch",id:"ai-one",user:"Alice",display_name:"Alice",message:"!jake unsafe text",is_ai_message:true,is_command:true};
 socket!.send(JSON.stringify(source));
 const row=page.locator(".message").filter({hasText:"Alice"});
 await expect(row).toContainText("Preparing reply");
 await expect(row).not.toContainText("unsafe text");
 const status={type:"ai_message_status",message_platform:"twitch",message_id:"ai-one",name:"Alice",kind:"character_reply",state:"failed",revision:5,display_text:"Approved question",character_name:"Jake"};
 socket!.send(JSON.stringify(status));
 await expect(row).toContainText("Approved question");
 await expect(row).toContainText("Could not voice message");
 await expect(row).toHaveAttribute("data-ai-severity","error");
 socket!.send(JSON.stringify(status));
 await expect(row).toHaveCount(1);
 await page.route("**/api/messages/recent?*",route=>route.fulfill({json:{messages:[{...source,username:"Alice",display_name:"Alice",ai_status:status,ai_state:"failed"}]}}));
 await page.reload();
 await expect(row).toContainText("Approved question");
 await expect(row).not.toContainText("unsafe text");
});

test("attributed AI banner fits long dialogue across OBS rectangles @visual",async({page,runtime},info)=>{
 let socket:WebSocketRoute|undefined;
 await page.routeWebSocket("**/ws",route=>{socket=route;});
 const cfg=await(await page.request.get(runtime.url+"/api/config")).json();
 cfg.overlay.presets[0].theme="cockpit_panel";
 await page.request.post(runtime.url+"/api/config/update",{data:cfg});
 await page.goto(runtime.url+"/overlay/alert");
 await expect.poll(()=>!!socket).toBeTruthy();
 await page.route("**/portrait.png", route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="45" fill="cyan"/></svg>' }));
 for (const [width,height] of [[1100,360],[390,600],[600,600],[1000,200]]) {
  await page.setViewportSize({width,height});
  socket!.send(JSON.stringify({type:"alert",source:"ai_message",points:0,kind:"character_reply",job_id:`${width}-${height}`,name:"Alice",character_name:"Jake Mason",image_asset:"portrait.png",viewer_text:"Report the situation! ".repeat(12),response_text:"Holding the channel open. ".repeat(20),text:"Fallback",layout:"banner",duration_ms:30000,expires_at:new Date(Date.now()+60000).toISOString()}));
  const banner=page.locator(".alert-splash--dialogue");
  await expect(banner).toBeVisible();
  await expect(banner.locator(".alert-ai-question")).toContainText("↳ Alice");
  await expect(banner.locator(".alert-content > .alert-ai-label")).toHaveText("Jake Mason");
  await expect(banner.locator(".alert-ai-quote")).toHaveCSS("-webkit-line-clamp", "2");
  await expect.poll(async()=>banner.evaluate(el=>{
   const bounds=el.getBoundingClientRect();
   return [...el.querySelectorAll(".alert-ai-question,.alert-content")].every(node=>node.getBoundingClientRect().bottom<=bounds.bottom+1 && node.scrollHeight<=node.clientHeight+1);
  })).toBe(true);
  await page.screenshot({path:info.outputPath(`dialogue-${width}-${height}.png`)});
  socket!.send(JSON.stringify({type:"ai_message_cancel",all:true}));
  await expect(banner).toHaveCount(0);
 }
});

test("viewer actions and host reactions fit desktop and narrow screens @visual",async({page,runtime},info)=>{
 for(const width of [1100,390]) {
  await page.setViewportSize({width,height:760});
  await page.goto(runtime.url+"/#/interactive/commands");
  await expect(page.getByRole("option",{name:/^!like /})).toBeVisible();
  await expect.poll(()=>page.locator("#workspace-interactive").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath(`viewer-actions-${width}.png`)});
  await selectWorkspaceTab(page, "interactive", "reactions");
  await expect(page.getByRole("button",{name:"GG reaction",exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath(`host-reactions-${width}.png`)});
 }
});

test("Studio rehearses a sample and replays a saved reply without another paid request", async ({ page, runtime }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = async function () {
      await play.call(this);
      if (this.src.startsWith("data:audio/wav;")) document.body.dataset.rehearsalAudioPlayed = "true";
    };
  });
  let requests = 0;
  await page.route("**/api/ai-messages/preview", async route => {
    requests++;
    expect(route.request().postDataJSON()).toEqual({character_id: "scout", text: "Report!"});
    await route.fulfill({json: {
      prepared: {input_decision: "allow", display_text: "All clear."},
      presentation: {layout: "banner"}, duration_seconds: 1, audio: silentWave(), audio_mime: "audio/wav",
    }});
  });
  await page.goto(runtime.url + "/#/studio");
  await page.locator('[data-studio-add-to-obs-action="done"]').click();
  await page.locator("#studio-surface-alerts").click();
  const preview = page.frameLocator("#overlay-preview-frame");
  await expect(preview.locator(".alert-splash--progression.alert-splash--layout-card")).toBeVisible();
  await page.getByLabel("Alert scenario").selectOption("reply");
  const banner = preview.locator(".alert-splash--dialogue");
  await expect(banner).toHaveClass(/alert-splash--layout-banner/);
  await expect(banner).toContainText("Watching the left flank.");
  expect(requests).toBe(0);
  await page.route("**/api/config", async route => {
    const response = await route.fetch();
    const config = await response.json();
    config.ai_messages.characters = [{id: "scout", label: "Scout", images: []}];
    await route.fulfill({response, json: config});
  });
  await page.reload();
  await page.getByRole("button", {name: "Try your character"}).click();
  await page.getByLabel("Address to character").fill("Report!");
  await page.getByRole("button", {name: "Test reply"}).click();
  expect(requests).toBe(0);
  await page.getByRole("button", {name: "Run paid test"}).click();
  await expect(banner).toContainText("All clear.");
  await expect(banner).toContainText("Report!");
  await page.locator("#overlay-preview-replay").click();
  await expect(banner).toContainText("All clear.");
  await expect(page.frameLocator("#overlay-preview-frame").locator("body")).toHaveAttribute("data-rehearsal-audio-played", "true");
  expect(requests).toBe(1);
});

test("players reconnect during speech and release deferred sounds after timeout or estimated completion", async ({
  page,
  runtime,
}) => {
  for (const path of ["/#/live", "/overlay/alert"]) {
    const player = await page.context().newPage();
    const sockets: WebSocketRoute[] = [];
    const reports: string[] = [];
    await player.routeWebSocket("**/ws", (socket) => {
      sockets.push(socket);
      socket.onMessage((data) => {
        const frame = JSON.parse(String(data));
        if (frame.type === "ai_player") reports.push(frame.event + ":" + (frame.job_id || ""));
      });
    });
    await player.route("**/overlay/assets/*.wav*", (route) =>
      route.fulfill({
        contentType: "audio/wav",
        body: Buffer.from(silentWave(), "base64"),
      }),
    );
    await player.goto(runtime.url + path);
    if (path === "/#/live") await player.locator("#live-contracts-tab").click();
    await expect.poll(() => reports).toContain("register:");
    const send = (frame: object) => sockets.at(-1)!.send(JSON.stringify(frame));
    const speech = (id: string, priority: number) => ({
      type: "alert",
      source: "ai_message",
      kind: "character_reply",
      name: "Jake",
      text: id,
      points: 0,
      job_id: id,
      priority,
      sound_file: id + ".wav",
      sound_volume: 70,
      duration_ms: 1500,
      expires_at: new Date(Date.now() + 30000).toISOString(),
    });
    send({ type: "ai_dialogue", active: true });
    send(speech("host", 2));
    await expect.poll(() => reports).toContain("started:host");
    await sockets[0].close();
    await expect.poll(() => reports.filter((r) => r === "register:").length).toBe(2);
    send({ type: "ai_dialogue", active: true });
    send(speech("viewer", 3));
    send(speech("host", 2));
    // Both server-side fallback paths release the same hold on the wire.
    send({ type: "ai_dialogue", active: false });
    await expect.poll(() => reports).toContain("ended:viewer");
    expect(reports.filter((r) => r === "started:host")).toHaveLength(1);
    await player.close();
  }
});

test("dock clears a previous voice notice and wait warning on the next poll", async ({ page, runtime }) => {
  // Deliver the notice before the configured locale, as on a slow cold start.
  let releaseSettings!: () => void;
  const settingsReady = new Promise<void>((resolve) => { releaseSettings = resolve; });
  await page.route("**/api/config", async (route) => {
    await settingsReady;
    await route.continue();
  });
  let pending = true;
  await page.route("**/api/ai-messages/external-control", (route) =>
    route.fulfill({
      json: {
        enabled: true,
        operator: pending
          ? {
              active: true,
              waiting: 1,
              warning: true,
              notice: { id: "old", revision: 2, state: "rejected", stage: "denylist", character: "Jake" },
            }
          : { active: false, waiting: 0 },
      },
    }),
  );
  const notice = page.locator("#voice-feedback");
  try {
    await page.goto(runtime.url + "/dock/messages");
    await expect(notice.locator("summary")).toContainText("Jake");
    await notice.locator("summary").click();
    await expect(notice).toHaveJSProperty("open", false);
  } finally {
    releaseSettings();
  }
  await expect(notice).toContainText("Denylist");
  await expect(notice).toHaveJSProperty("open", false);
  await expect(page.locator("#dialogue-wait")).toContainText("⚠ Voice dialogue");
  pending = false;
  await expect(page.locator("#voice-feedback")).toBeHidden();
  await expect(page.locator("#dialogue-wait")).toBeHidden();
});
