import { silentWave } from "./silent-wave";
import type { WebSocketRoute } from "@playwright/test";
import { test, expect } from "./fixtures";

// Exercise the real scrollbar gutter in headless Chromium.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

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
 for (const [width,height] of [[1100,360],[390,600],[600,600],[1000,200]]) {
  await page.setViewportSize({width,height});
  socket!.send(JSON.stringify({type:"alert",source:"ai_message",points:0,kind:"character_reply",job_id:`${width}-${height}`,name:"Alice",character_name:"Jake Mason",viewer_text:"Report the situation! ".repeat(12),response_text:"Holding the channel open. ".repeat(20),text:"Fallback",layout:"banner",duration_ms:30000,expires_at:new Date(Date.now()+60000).toISOString()}));
  const banner=page.locator(".alert-splash--dialogue");
  await expect(banner).toBeVisible();
  await expect(banner.locator(".alert-ai-question")).toContainText("Alice → Jake Mason");
  await expect(banner.locator(".alert-content .alert-ai-label")).toHaveText("Jake Mason");
  await expect.poll(async()=>banner.evaluate(el=>{
   const bounds=el.getBoundingClientRect();
   return [...el.querySelectorAll(".alert-ai-question,.alert-content")].every(node=>node.getBoundingClientRect().bottom<=bounds.bottom+1 && node.scrollHeight<=node.clientHeight+1);
  })).toBe(true);
  await page.screenshot({path:info.outputPath(`dialogue-${width}-${height}.png`)});
  socket!.send(JSON.stringify({type:"ai_message_cancel",all:true}));
  await expect(banner).toHaveCount(0);
 }
});

test("command panes use the full workspace width", async ({ page, runtime }) => {
  await page.setViewportSize({ width: 1100, height: 620 });
  await page.goto(runtime.url + "/#/interactive/commands");
  const outer = page.locator("#interactive-commands-panel");
  const catalog = outer.locator(".audience-catalog-layout");
  await expect(catalog.getByRole("option", { name: /^!say / })).toBeVisible();
  await expect.poll(() => catalog.evaluate((element) => {
    const wrapper = element.closest("#interactive-commands-panel")!;
    return Math.abs(wrapper.getBoundingClientRect().right - element.getBoundingClientRect().right);
  })).toBeLessThanOrEqual(1);
  await page.getByRole("tab", { name: "Character reply", exact: true }).click();
  const direct = page.getByRole("tabpanel", { name: "Character reply", exact: true });
  await expect(direct).toBeVisible();
  await expect.poll(() => direct.evaluate((element) => {
    const wrapper = element.closest("#interactive-commands-panel")!;
    return Math.abs(wrapper.getBoundingClientRect().right - element.getBoundingClientRect().right);
  })).toBeLessThanOrEqual(1);
});

test("built-in speech follows catalog styling on desktop and narrow screens @visual",async({page,runtime},info)=>{
 for(const width of [1100,390]) {
  await page.setViewportSize({width,height:760});
  await page.goto(runtime.url+"/#/interactive/commands");
  await expect(page.getByRole("option",{name:/^!say /})).toBeVisible();
  await expect.poll(()=>page.locator("#workspace-interactive").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath(`commands-${width}.png`)});
  await page.goto(runtime.url+"/#/settings/providers");
  await page.screenshot({path:info.outputPath(`reference-providers-${width}.png`)});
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
  await page.getByLabel("Alert scenario").selectOption("reply");
  const banner = page.frameLocator("#overlay-preview-frame").locator(".alert-splash--dialogue");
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
