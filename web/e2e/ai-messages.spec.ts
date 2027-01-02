import type { WebSocketRoute } from "@playwright/test";
import { test, expect } from "./fixtures";

for (const surface of ["/", "/dock/messages"]) {
test("local admission refusals appear below the message on " + surface, async ({ page, runtime }, info) => {
  const message = {
    platform: "twitch", id: "declined", username: "Viewer", display_name: "Viewer",
    timestamp: new Date().toISOString(), message: "!say Hello", is_ai_message: true, ai_state: "queue_full",
  };
  await page.route("**/api/messages/recent?*", route => route.fulfill({ json: { messages: [message] } }));
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket("**/ws", route => { socket = route; });
  await page.goto(runtime.url + surface);
  const row = page.getByRole("listitem").filter({ hasText: "!say Hello" });
  await expect(row).toContainText("Speech queue is full");
  await expect.poll(() => !!socket).toBeTruthy();
  socket!.send(JSON.stringify({ type: "ai_message_status", message_platform: "twitch", message_id: "declined", state: "global_interval", kind:"speech", cooldown_until_ms:Date.now()+60000 }));
  await expect(row).toContainText("Skipped · global interval");
  await expect(row.getByRole("button",{name:"Speak now"})).toBeVisible();
  await expect(row).toContainText(/\d+s left/);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const fitsBelow = await row.evaluate(el => {
      const text = el.querySelector(".message-list__text")!.getBoundingClientRect();
      const status = el.querySelector(".message-list__ai-status")!;
      const bounds = status.getBoundingClientRect();
      return bounds.top >= text.bottom && bounds.left >= text.left - 1
        && bounds.right <= el.getBoundingClientRect().right && status.scrollWidth <= status.clientWidth + 1;
    });
    expect(fitsBelow).toBe(true);
    await row.screenshot({ path: info.outputPath("ai-status-" + width + ".png") });
  }
  await page.route("**/api/ai-messages/force", async route=>{
    expect(route.request().postDataJSON()).toEqual({platform:"twitch",id:"declined"});
    await route.fulfill({json:{state:"queued"}});
  });
  await row.getByRole("button",{name:"Speak now"}).click();
  await expect(row).toContainText("Queued");

});
}

test("global AI speed and secondary review persist and reset independently", async ({ page, runtime }, info) => {
  const save = async () => {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Settings saved", { exact: true }).first()).toBeVisible();
  };
  const tier = page.getByLabel("Processing tier", { exact: true });
  const effort = page.getByLabel("Reasoning effort", { exact: true });
  const check = page.getByRole("checkbox", { name: "Check responses again before speech" });
  for (const enabled of [true, false]) {
    await page.goto(runtime.url + "/#/settings/providers");
    await expect(tier).toHaveValue(enabled ? "" : "fast");
    await expect(effort).toHaveValue(enabled ? "" : "low");
    await tier.selectOption(enabled ? "fast" : "");
    await effort.selectOption(enabled ? "low" : "");
    await save();
    await page.goto(runtime.url + "/#/interactive/speech");
    await expect(check).toBeChecked({ checked: !enabled });
    await check.setChecked(enabled);
    await save();
    await page.reload();
    await expect(check).toBeChecked({ checked: enabled });
    await check.scrollIntoViewIfNeeded();
    if (enabled) {
      await page.screenshot({path: info.outputPath("review.png")});
      await page.setViewportSize({width: 860, height: 650});
    }
  }
  await page.goto(runtime.url + "/#/settings/providers");
  await expect(tier).toHaveValue("");
  await expect(effort).toHaveValue("");
  await effort.scrollIntoViewIfNeeded();
  await page.screenshot({path: info.outputPath("speed.png")});
});

test("banner hold can be disabled and survives reload", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/interactive/speech");
  const delay = page.getByLabel("Keep banner after speech, seconds");
  await expect(delay).toHaveValue("4");
  await delay.fill("0");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#settings-speech-panel").getByText("Settings saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(delay).toHaveValue("0");
});

test("character context controls save independently and fit Speech settings", async ({ page, runtime }, info) => {
  await page.goto(runtime.url + "/#/interactive/speech");
  const fieldset = page.getByRole("region", { name: "Context for character replies" });
  const saved = page.locator("#settings-speech-panel").getByText("Settings saved", { exact: true });
  const pairs = fieldset.getByLabel("Maximum previous exchanges", { exact: true });
  const budget = fieldset.getByLabel("Dialogue history budget, UTF-8 bytes", { exact: true });
  const recent = fieldset.getByLabel("Maximum recent chat messages", { exact: true });
  const lookback = fieldset.getByLabel("Recent chat window, seconds", { exact: true });
  const quote = fieldset.getByRole("checkbox");
  await expect(pairs).toHaveValue("3");
  await expect(budget).toHaveValue("3000");
  await expect(recent).toHaveValue("0");
  await expect(lookback).toHaveValue("60");
  await expect(quote).not.toBeChecked();
  await pairs.fill("0");
  await budget.fill("9000");
  await recent.fill("5");
  await lookback.fill("180");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(pairs).toHaveValue("0");
  await expect(budget).toHaveValue("9000");
  await expect(recent).toHaveValue("5");
  await expect(lookback).toHaveValue("180");
  await expect(quote).not.toBeChecked();
  await quote.check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(quote).toBeChecked();
  await expect(recent).toHaveValue("5");
  const sibling = page.getByLabel("Keep banner after speech, seconds");
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await lookback.focus();
    await expect(lookback).toBeFocused();
    const style = (el: HTMLElement) => {
      const { backgroundColor, borderRadius, borderWidth, height } = getComputedStyle(el);
      return { backgroundColor, borderRadius, borderWidth, height };
    };
    expect(await lookback.evaluate(style)).toEqual(await sibling.evaluate(style));
    const bounds = await fieldset.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await fieldset.screenshot({ path: info.outputPath("character-context-" + width + ".png") });
  }
});

test("AI settings save incomplete setup and protect unsaved changes", async ({
  page,
  runtime,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(runtime.url + "/#/settings/experimental");
  await expect(
    page.getByRole("checkbox", { name: "Enable experimental !say command" }),
  ).toHaveCount(0);
  await page
    .getByLabel("Stream context", { exact: true })
    .fill("A fictional game stream.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page
      .locator("#settings-speech-panel")
      .getByText("Settings saved", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Stream context", { exact: true })).toHaveValue(
    "A fictional game stream.",
  );
  await page
    .getByLabel("Stream context", { exact: true })
    .fill("Unsaved context");
  await page.locator('[data-workspace-nav=live]:visible').click();
  await expect(page.locator("#discard-changes-dialog")).toBeVisible();
  await page.locator("#discard-changes-cancel").click();
  await expect(page.getByLabel("Stream context", { exact: true })).toHaveValue(
    "Unsaved context",
  );
  await page.locator('[data-workspace-nav=live]:visible').click();
  await page.locator("#discard-changes-confirm").click();
  await expect(page.locator("#workspace-live")).toBeVisible();
  await page.goto(runtime.url + "/#/interactive/queue");
  await expect(
    page.getByText("No messages awaiting approval."),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("AI review keeps exact content visible after stale approval and allows retry", async ({
  page,
  runtime,
}) => {
  const job = {
    id: "review-job",
    revision: 4,
    state: "review_pending",
    created_at: new Date().toISOString(),
    name: "Viewer",
    original_text: "Саша, опять руку оторвало?",
    prepared: {
      display_text: "Саша, опять руку оторвало?",
      segments: [{ text: "Саша, опять руку оторвало?", delivery: "dry" }],
      character_id: "mason",
      image_id: "repair",
    },
    presentation: { image_asset: "" },
    reason: "The target might be a real person. ".repeat(40),
    review_expires_at: new Date(Date.now() + 300000).toISOString(),
    usage: [],
  };
  await page.route("**/api/ai-messages?*", (route) =>
    route.fulfill({
      json: {
        items: [job],
        service_state: "ready",
        credentials: { llm: true, tts: true },
      },
    }),
  );
  await page.route("**/api/ai-messages/detail?*", route => route.fulfill({ json: {
    dialogue: { history: [{question:"Which gate?",answer:"North gate."}], role:"Scout", stream:"Campaign", omitted:0,
      chat: { recent: [{ author: "Another viewer", text: "I'm at the gate." }] } }
  } }));
  let attempts = 0;
  await page.route("**/api/ai-messages/approve", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      job_id: "review-job",
      expected_revision: 4,
    });
    attempts++;
    if (attempts === 1)
      await route.fulfill({
        status: 409,
        json: { error: "AI message changed, expired, or queue is full" },
      });
    else {
      job.state = "synthesizing";
      await route.fulfill({ json: job });
    }
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(runtime.url + "/#/interactive/queue");
  await page.getByRole("button", { name: "Viewer · Needs review" }).click();
  const dialog = page.locator("#ai-review");
  await expect(dialog).toContainText("Саша, опять руку оторвало?");
  await expect(dialog).toContainText("North gate.");
  await expect(dialog).toContainText("Another viewer · I'm at the gate.");
  await expect(dialog).toContainText("The target might be a real person.");
  await expect(dialog.getByRole("button", { name: "Approve speech" })).toBeInViewport();
  await dialog.getByRole("button", { name: "Approve speech" }).click();
  await expect(dialog.getByRole("alert")).toContainText("queue is full");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Approve speech" }).click();
  await expect(dialog).not.toBeVisible();
  expect(attempts).toBe(2);
});

test("AI built-in speech is visible without setup and stop persists", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/interactive/settings");
  await expect(page.getByText(/Text provider not configured/)).toBeVisible();
  await page.goto(runtime.url + "/#/interactive/queue");
  await page.getByRole("button",{name:"Stop speech",exact:true}).click();
  await expect(page.getByText("Speech stopped. Queued requests canceled.",{exact:true})).toBeVisible();
  const config = await (await page.request.get(runtime.url+"/api/config")).json();
  expect(config.ai_messages.paused).toBe(true);
  expect(config.features.experimental_ai_messages).toBeUndefined();
  await page.reload();
  await expect(page.getByRole("button",{name:"Stop speech",exact:true})).toBeDisabled();
  await page.getByRole("button",{name:"Resume admission",exact:true}).click();
  await expect(page.getByRole("alert")).toBeVisible();
});

test("AI settings use shared panels and keyboard tabs at desktop and narrow widths", async ({ page, runtime }, info) => {
  await page.goto(runtime.url + "/#/settings/experimental");
  await page.locator("[data-workspace-nav=interactive]:visible").click();
  await page.locator("#interactive-commands-tab").press("ArrowRight");
  await page.locator("#interactive-reactions-tab").press("ArrowRight");
  await expect(page.locator("#interactive-characters-panel")).toBeVisible();
  await page.getByRole("button", { name: "Add character", exact: true }).click();
  await page.getByRole("button",{name:"Images",exact:true}).click();
  await page.getByRole("button", { name: "Add image", exact: true }).click();
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(page.getByRole("group", { name: "Images", exact: true })).toBeVisible();
    const overflow = await page.locator("#workspace-interactive").evaluate(el => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.getByRole("button", {name:"Save", exact:true}).scrollIntoViewIfNeeded();
    await expect(page.getByRole("button", {name:"Save", exact:true})).toBeInViewport();
    await page.screenshot({ path: info.outputPath(`interactive-characters-${width}.png`) });
  }
});

for (const [path, action, keyword] of [["/", "approve", false], ["/dock/messages", "reject", false], ["/dock/messages", "approve", true]] as const) {
  test("operator can " + action + (keyword ? " a keyword reaction inline on " : " the displayed speech inline on ") + path, async ({ page, runtime }) => {
    const message = {
      platform: "twitch", id: "source", user_id: "viewer", username: "Viewer", display_name: "Viewer",
      timestamp: new Date().toISOString(), message: keyword ? "Джейк, сколько тебе лет?" : "!say 24", is_ai_message: true, ai_state: "review_pending",
    };
    let socket: WebSocketRoute | undefined;
    const live = path === "/";
    await page.routeWebSocket("**/ws", route => { socket = route; });
    const job = {
      ...(keyword ? {keyword:{name:"Возраст Джейка"}, kind:"keyword_reaction", character_name:"Джейк"} : {}),
      reason_code: !live && !keyword ? "verification_unavailable" : "",
      platform: message.platform, message_id: message.id, id: "review-id", revision: 7,
      prepared: { display_text: "24", character_id: "mason", image_id: "repair", segments: [{ text: "Двадцать четыре.", delivery: "warm" }] }, reason: "Check context",
    };
    await page.route("**/api/messages/recent?*", route => route.fulfill({ json: { messages: [{ ...message, ai_state: live ? "queued" : "review_pending" }] } }));
    await page.route("**/api/ai-messages?*", route => route.fulfill({ json: { items: [job] } }));
    let attempts = 0;
    await page.route("**/api/ai-messages/" + action, async route => {
      expect(route.request().postDataJSON()).toEqual({ job_id: job.id, expected_revision: job.revision });
      if (++attempts === 1 && live) {
        await route.fulfill({ status: 409, json: {} });
        return;
      }
      await route.fulfill({ json: { state: action === "approve" ? "queued" : "rejected" } });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(runtime.url + path);
    const row = page.getByRole("listitem").filter({ hasText: message.message });
    if (live) {
      await expect(row).toContainText("Queued");
      await expect.poll(() => !!socket).toBeTruthy();
      socket!.send(JSON.stringify({ type: "ai_message_status", message_platform: message.platform, message_id: message.id, state: "review_pending" }));
    }
    await expect(row).toContainText("Двадцать четыре.");
    await expect(row).toContainText(job.reason_code ? "Verification unavailable" : job.reason);
    if (keyword) {
      await row.locator("summary").filter({hasText:"Banner text"}).click();
      await expect(row.getByText(/Возраст Джейка/)).toBeVisible();
    }
    const approve = row.getByRole("button", { name: "Approve speech" });
    const reject = row.getByRole("button", { name: "Reject", exact: true });
    await expect(approve).toBeInViewport();
    await expect(reject).toBeInViewport();
    await (action === "approve" ? approve : reject).click();
    if (live) {
      await expect(row).toContainText("queue is full");
      await approve.click();
    }
    await expect(approve).toHaveCount(0);
    await expect(row).toContainText(action === "approve" ? "Queued" : "Rejected");
  });
}

for (const width of [390, 1280]) {
  test(`AI history explains a failed verification and retries it once at ${width}px`, async ({ page, runtime }) => {
    await page.setViewportSize({ width, height: 800 });
    const job = {
      id: "failed-job", revision: 7, state: "failed", retryable: true,
      error_code: "output_truncated", name: "Viewer", original_text: "Hello",
      failure: { stage: "verifying", queue: "running" }, presentation: {},
      created_at: new Date().toISOString(), usage: []
    };
    await page.route("**/api/ai-messages?*", route => route.fulfill({ json: {
      items: route.request().url().includes("review_pending") ? [] : [job],
      credentials: {}, service_state: "ready"
    } }));
    let attempts = 0;
    await page.route("**/api/ai-messages/retry", route => {
      expect(route.request().postDataJSON()).toEqual({ job_id: job.id, expected_revision: 7 });
      attempts++;
      Object.assign(job, { state: "queued", retryable: false, error_code: "", revision: 8 });
      return route.fulfill({ json: job });
    });
    await page.goto(runtime.url + "/#/interactive/history");
    await expect(page.getByText(/Verifying.*output token limit.*queue continued/)).toBeVisible();
    const retry = page.getByRole("button", { name: /retry processing/i });
    await retry.focus();
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await page.locator("#ai-paid-retry").getByRole("button", {name:/retry processing/i}).click();
    await expect(retry).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Viewer.*Queued/i })).toBeVisible();
    expect(attempts).toBe(1);
  });
}

test("OBS queue can approve an offscreen character request and return to chat", async ({page,runtime}) => {
  const job = {
    id:"char-1",revision:2,kind:"character_reply",target_id:"jake",state:"review_pending",
    name:"Viewer",original_text:"Contact left!",created_at:new Date().toISOString(),
    prepared:{display_text:"Thanks!",segments:[{text:"Thanks!",delivery:"warm"}],character_id:"jake",image_id:"ready"},
    presentation:{image_asset:""},usage:[],reason:"Check target"
  };
  await page.route("**/api/ai-messages?*",route => route.fulfill({json:{
    items:job.state === "review_pending" ? [job] : [], service_state:"ready", credentials:{}
  }}));
  await page.route("**/api/ai-messages/approve",route => {
    expect(route.request().postDataJSON()).toEqual({job_id:"char-1",expected_revision:2});
    job.state="synthesizing";
    return route.fulfill({json:job});
  });
  await page.route("**/api/ai-messages/detail?*", route => {
    expect(new URL(route.request().url()).searchParams.has("traces")).toBe(false);
    return route.fulfill({json:{dialogue:{history:[{question:"Heading?",answer:"North gate."}], omitted:0,role:"Scout",stream:"Campaign",
      references:[{id:"mad",title:"Marauder",dictionary:"Mechs",match:"MAD",text:"Field reference"}],
      chat:{quote:{author:"Other viewer",text:"Contact on the left."}}}}});
  });
  await page.setViewportSize({width:340,height:440});
  await page.goto(runtime.url+"/dock/messages");
  await expect(page.locator("#queue-count")).toHaveText("1");
  await page.locator("#open-queue").click();
  await expect(page.locator("#open-queue")).not.toHaveClass(/queue-arrival/);
  const frame=page.frameLocator("#queue-frame");
  await frame.getByRole("button",{name:/Viewer/}).click();
  const detail=frame.locator("#ai-review");
  await expect(detail).toContainText("North gate.");
  await expect(detail).toContainText("Field reference");
  await expect(detail).toContainText("MAD");
  await expect(detail).toContainText("Other viewer · Contact on the left.");
  await expect(detail).toContainText("Contact left!");
  await expect(detail).toContainText("Thanks!");
  await detail.getByRole("button",{name:"Approve speech"}).press("Enter");
  await expect(detail).not.toBeVisible();
  await expect(page.locator("#open-chat")).toBeFocused();
  await expect(page.locator("#message-panel")).toBeVisible();
  await expect(page.locator("#queue-count")).toHaveText("0");
});

test("character artwork and natural addresses persist independently of provider settings", async ({page,runtime}, info) => {
  const stale = await (await page.request.get(runtime.url+"/api/config")).json();
  await page.goto(runtime.url + "/#/interactive/characters");
  await page.getByRole("button",{name:"Add character",exact:true}).click();
  await page.getByLabel("Name",{exact:true}).fill("Jake");
 await page.getByRole("button",{name:"Voice",exact:true}).click();
 await page.getByLabel("ElevenLabs voice ID").fill("voice_jake");
  await page.getByRole("button",{name:"Images",exact:true}).click();
  await page.getByRole("button",{name:"Add image",exact:true}).click();
  await page.getByLabel("Default image").setInputFiles({
    name:"portrait.png",mimeType:"image/png",
    buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFO0AAAAASUVORK5CYII=","base64")
  });
  await expect(page.locator(".ai-image-binding img")).toBeVisible();
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText("Settings saved",{exact:true}).first()).toBeVisible();
  await page.getByRole("button",{name:"Basics",exact:true}).click();
  await page.getByLabel("Chat name",{exact:true}).fill("Джейк");
  await page.getByLabel("Additional names, separated by commas").fill("Jake, Призрак");
  await page.getByLabel("Reply when addressed by name").check();
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText("Settings saved",{exact:true}).first()).toBeVisible();
  await page.reload();
  await page.getByRole("button",{name:/Jake.*Призрак/}).click();

  await expect(page.getByLabel("Chat name",{exact:true})).toHaveValue("Джейк");
  await expect(page.getByLabel("Reply when addressed by name")).toBeChecked();
  const name = page.getByLabel("Name", {exact:true});
  const address = page.getByLabel("Chat name", {exact:true});
  for (const width of [1280, 390]) {
    await page.setViewportSize({width, height:800});
    await address.focus();
    await expect(address).toBeFocused();
    const style = (el: Element) => {
      const css = getComputedStyle(el);
      return [css.fontSize, css.height, css.borderRadius, css.backgroundColor];
    };
    await expect(address).toBeInViewport();
    expect(await address.evaluate(style)).toEqual(await name.evaluate(style));
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Additional names, separated by commas")).toBeFocused();
    await page.screenshot({path: info.outputPath("address-" + width + ".png")});
  }
  await page.setViewportSize({width:1280,height:800});
  stale.ai_messages.llm.model = "secondary-client-model";
  const saved = await page.request.post(runtime.url+"/api/config/update?ai_section=providers",{data:stale});
  expect(saved.ok()).toBeTruthy();
  const cfg=await (await page.request.get(runtime.url+"/api/config")).json();
  expect(cfg.ai_messages.llm.model).toBe("secondary-client-model");
  expect(cfg.ai_messages.commands ?? []).toHaveLength(0);
  expect(cfg.ai_messages.characters[0].chat_address).toEqual({enabled:true,names:["Джейк","Jake","Призрак"]});
  expect(cfg.ai_messages.characters[0].images[0].asset).toBeTruthy();

  // Simulate an existing profile and verify the deprecated switch is independent.
  cfg.ai_messages.commands = [{trigger:"jake",character_id:cfg.ai_messages.characters[0].id,enabled:true}];
  const legacy = await page.request.post(runtime.url+"/api/config/update?ai_section=cast",{data:cfg});
  expect(legacy.ok()).toBeTruthy();
  await page.reload();
  const old = page.getByLabel("!jake · Deprecated command");
  await expect(old).toBeChecked();
  await old.uncheck();
  const other = page.getByLabel("Additional names, separated by commas");
  await other.fill("джейк");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByRole("alert").filter({hasText:/Duplicate name or another character/})).toBeVisible();
  await other.fill("Jake, Призрак");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText("Settings saved",{exact:true}).first()).toBeVisible();
  await page.reload();
  await expect(old).not.toBeChecked();
  await expect(page.getByLabel("Reply when addressed by name")).toBeChecked();
});

test("long interactive forms scroll with the wheel in the desktop shell", async ({page,runtime}) => {
  await page.setViewportSize({width:1100,height:600});
  for (const section of ["settings", "characters"]) {
    await page.goto(runtime.url + "/#/interactive/" + section);
    if (section === "characters") {
      await page.getByRole("button",{name:"Add character",exact:true}).click();
      await page.getByRole("button",{name:"Images",exact:true}).click();
      await page.getByRole("button",{name:"Add image",exact:true}).click();
    }
    const panel = page.locator(section === "settings" ? "#settings-speech-panel .ai-fields" : ".profile-layout .pult-scroll");
    // Wait for the pane to finish layout and receive pointer events.
    await expect.poll(() => panel.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
    await panel.hover({ position: { x: 20, y: 40 } });
    await page.mouse.wheel(0,8000);
    await expect.poll(() => panel.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await expect(page.getByRole("button",{name:"Save",exact:true})).toBeInViewport();
    await expect(page.locator(section === "settings" ? "#settings-speech-tab" : "#interactive-characters-tab")).toBeInViewport();
  }
});

test("paid LLM test shows progress and results in the dialog", async ({ page, runtime }, info) => {
  const saved = await page.request.post(runtime.url + "/api/config/update?partial=1", {
    data: { admin: { time_locale: "ru-RU" } },
  });
  expect(saved.ok()).toBeTruthy();
  let attempts = 0;
  let finishSecondResponse!: () => void;
  const secondResponse = new Promise<void>((resolve) => {
    finishSecondResponse = resolve;
  });
  await page.route("**/api/ai-messages/test", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ profile: "llm" });
    attempts++;
    if (attempts === 1) {
      await route.fulfill({
        status: 502,
        json: { error: "AI provider: schema_mismatch", fields: { status: "missing_field" } },
      });
      return;
    }
    await secondResponse;
    await route.fulfill({ json: { profile: "llm", elapsed_ms: 20, resume_required: true } });
  });
  await page.goto(runtime.url + "/?provider-test#/settings/providers");
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  const opener = page.getByRole("button", { name: "Проверить подключение LLM", exact: true });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Проверить подключение", exact: true });
  const confirm = dialog.getByRole("button", { name: "Выполнить платный тест" });
  expect(attempts).toBe(0);
  await confirm.click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("Поле «status» в тестовом ответе. Отсутствует обязательное поле.");
  for (const [width, height] of [[1100, 760], [390, 330]]) {
    await page.setViewportSize({ width, height });
    const bounds = await dialog.boundingBox();
    const action = await confirm.boundingBox();
    const body = await dialog.locator(".dialog-body").boundingBox();
    const error = await alert.boundingBox();
    expect(bounds).not.toBeNull();
    expect(action).not.toBeNull();
    expect(error!.y + error!.height).toBeLessThanOrEqual(body!.y + body!.height);
    expect(action!.x).toBeGreaterThan(bounds!.x + 8);
    expect(action!.x + action!.width).toBeLessThan(bounds!.x + bounds!.width - 8);
    expect(action!.y + action!.height).toBeLessThan(bounds!.y + bounds!.height - 6);
    await expect(dialog.locator(".dialog-body")).toHaveCSS("padding-inline-start", "12px");
    await expect(confirm).toBeInViewport();
    await dialog.screenshot({ path: info.outputPath(`provider-test-${width}.png`) });
  }
  const close = dialog.getByRole("button", { name: "Закрыть" });
  const status = dialog.getByRole("status");
  try {
    await confirm.click();
    await expect(status).toHaveText("Проверяем подключение…");
    await expect(confirm).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
  } finally {
    finishSecondResponse();
  }
  await expect(status).toHaveText("Подключение работает. Время ответа — 20 мс.");
  await expect(dialog.getByText(/приём запросов пока приостановлен/i)).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Подтверждения" })).toHaveAttribute("href", /interactive\/queue$/);
  await expect(confirm).toHaveCount(0);
  await expect(close).toBeFocused();
  await dialog.screenshot({ path: info.outputPath("provider-test-success.png") });
  await close.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  expect(attempts).toBe(2);
});

test("saved desktop API key stays visible until an explicit replacement", async ({ page, runtime }, info) => {
  let state = "ready";
  const mutations: string[] = [];
  await page.route("**/api/credentials/provider", async (route) => {
    const body = route.request().postDataJSON();
    if (body.slot !== "llm-api-key") {
      await route.fulfill({ json: { source: "desktop", state: "missing" } });
      return;
    }
    if (body.action !== "status") mutations.push(body.action);
    if (body.action === "replace" && body.value === "rejected-value") {
      await route.fulfill({ status: 413, json: { error: "credential too large" } });
      return;
    }
    if (body.action === "replace") {
      expect(body.value).toBe("new-test-value");
      state = "ready";
    }
    if (body.action === "delete") state = "missing";
    await route.fulfill({ json: { source: "desktop", state } });
  });
  await page.goto(runtime.url + "/#/settings/providers");
  const llm = page.getByRole("region", { name: "Text processing (LLM)", exact: true });
  const saved = llm.getByRole("group", { name: "API key", exact: true })
    .filter({ has: page.getByRole("button", { name: "Replace", exact: true }) });
  const replace = saved.getByRole("button", { name: "Replace", exact: true });
  const remove = saved.getByRole("button", { name: "Delete", exact: true });
  const keyHelp = saved.getByRole("button", { name: "How to configure a key", exact: true });
  await expect(saved.getByRole("status")).toContainText("Saved");
  await expect(saved.locator('input[type="password"]')).toHaveCount(0);
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await saved.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await saved.screenshot({ path: info.outputPath(`saved-key-${width}.png`) });
    await replace.hover();
    await expect(replace.locator(".ui-tooltip")).toBeVisible();
    await replace.focus();
    await page.keyboard.press("Tab");
    await expect(remove).toBeFocused();
    await expect(remove.locator(".ui-tooltip")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(keyHelp).toBeFocused();
    const helpTooltip = keyHelp.getByRole("tooltip");
    await expect(helpTooltip).toContainText("Save the endpoint before binding a key.");
    await expect(helpTooltip).toBeInViewport({ ratio: 1 });
    // Move the heading against each edge while the tooltip has keyboard focus.
    for (const edge of ["start", "end"] as const) {
      await keyHelp.evaluate((button, block) => {
        button.closest(".credential-heading")!.scrollIntoView({ block });
      }, edge);
      await expect.poll(() => helpTooltip.evaluate((tip) => {
        const heading = tip.closest(".credential-heading")!.getBoundingClientRect();
        return tip.getBoundingClientRect().top >= heading.bottom;
      })).toBe(edge === "start");
      await expect(helpTooltip).toBeInViewport({ ratio: 1 });
    }
    await keyHelp.press("Enter");
    await expect(keyHelp).toHaveAttribute("aria-expanded", "true");
    await expect(saved.locator(".credential-help-text")).toBeVisible();
    await keyHelp.click();
    await expect(saved.locator(".credential-help-text")).toBeHidden();
    await replace.click();
    const editor = llm.getByRole("group", { name: "New API key", exact: true });
    const draft = editor.getByLabel("New API key", { exact: true });
    await expect(draft).toBeFocused();
    await expect(draft).toHaveValue("");
    await expect(draft).toHaveAttribute("autocomplete", "off");
    await editor.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await editor.screenshot({ path: info.outputPath(`replace-key-${width}.png`) });
    await draft.fill("discarded-draft");
    await editor.getByRole("button", { name: "Cancel" }).click();
    await expect(replace).toBeFocused();
  }
  expect(mutations).toEqual([]);
  await replace.click();
  const editor = llm.getByRole("group", { name: "New API key", exact: true });
  const draft = editor.getByLabel("New API key", { exact: true });
  const save = editor.getByRole("button", { name: "Save", exact: true });
  await draft.fill("rejected-value");
  await save.click();
  await expect(editor.getByRole("alert")).toContainText("The previous key was kept");
  await expect(draft).toHaveValue("rejected-value");
  await draft.fill("new-test-value");
  await save.click();
  await expect(replace).toBeFocused();
  await expect(saved.getByRole("status")).toContainText("Saved");
  await remove.click();
  const empty = llm.getByRole("group", { name: "API key", exact: true });
  const input = empty.getByLabel("API key", { exact: true });
  await expect(input).toBeFocused();
  await input.fill("new-test-value");
  await empty.getByRole("button", { name: "Save key", exact: true }).click();
  await expect(saved.getByRole("status")).toContainText("Saved");
  await llm.getByLabel("API base URL", { exact: true }).fill("https://example.com/v1");
  await expect(llm.getByText("Save the endpoint before updating the key.", { exact: true })).toBeVisible();
  await expect(replace).toHaveCount(0);
  await expect(page.locator('input[type="password"]')).toHaveCount(0); // TTS has a separate settings page.
  state = "missing";
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(llm.getByText("Save the endpoint before updating the key.", { exact: true })).toHaveCount(0);
  await input.fill("new-test-value");
  await empty.getByRole("button", { name: "Save key", exact: true }).click();
  await expect(saved.getByRole("status")).toContainText("Saved");
  expect(mutations).toEqual(["replace", "replace", "delete", "replace", "replace"]);
});

test("service key is explicitly bound to the saved endpoint", { tag: "@provider-key" }, async ({ page, runtime }) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(runtime.url + "/#/settings/providers");
    const source = page.getByText("Key supplied by the process environment.", { exact: false });
    await expect(source).toBeVisible();
    const control = source.locator("..");
    await control.getByRole("button", { name: "Bind key to this endpoint" }).click();
    await expect(control.getByRole("status")).toHaveText("Key available");
    await page.reload();
    await expect(control.getByRole("status")).toHaveText("Key available");
  }
  const profile = await (await page.request.get(runtime.url + "/api/config")).json();
  expect(JSON.stringify(profile)).not.toContain("fictional-e2e-key");
  profile.ai_messages.llm.base_url = "https://example.com/v1";
  expect((await page.request.post(runtime.url + "/api/config/update?ai_section=providers", { data: profile })).ok()).toBeTruthy();
  await runtime.restart();
  await page.reload();
  await expect(page.getByText("Endpoint binding required", { exact: true })).toBeVisible();
});

test("detailed capture toggles in admin history without a provider connection", async ({page, runtime}) => {
  await page.goto(runtime.url + "/#/interactive/history");
  const toggle = page.getByRole("checkbox", { name: /record detailed requests/i });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect.poll(async () => (await (await page.request.get(runtime.url + "/api/ai-messages")).json()).capture).toBe(true);
  await toggle.uncheck();
  await expect.poll(async () => (await (await page.request.get(runtime.url + "/api/ai-messages")).json()).capture).toBe(false);
});

test("provider setup opens application Settings and Back restores Interactive", async ({ page, runtime }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto(runtime.url + "/#/interactive/settings");
  const link = page.getByRole("link", { name: "Configure providers" });
  await expect(link).toBeInViewport();
  await link.click();
  await expect(page).toHaveURL(/#\/settings\/providers$/);
  await expect(page.locator("#settings-providers-panel")).toBeVisible();
  await expect(page.locator('[data-workspace-nav="settings"]').first()).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(link).toBeVisible();
  await page.goto(runtime.url + "/#/interactive/settings/providers");
  await expect(page).toHaveURL(/#\/settings\/providers$/);
  await page.goBack();
  await expect(link).toBeVisible();
});

test("OBS queue signals new streamer reviews without interrupting scenes", async ({page, runtime}, info) => {
  await page.setViewportSize({width:340,height:345});
  await page.emulateMedia({reducedMotion:"no-preference"});
  let items: {id:string,streamer:boolean}[] = [];
  let offline = false;
  await page.route("**/api/ai-messages?state=review_pending&limit=100", route =>
    offline ? route.fulfill({status:503}) : route.fulfill({json:{items}}));
  await page.goto(runtime.url + "/dock/messages");
  const count = page.locator("#queue-count");
  const queue = page.locator("#open-queue");
  const hint = page.locator("#queue-hint");
  await expect(count).toHaveText("0");
  const scenes = page.locator("#open-scenes");
  await scenes.click();
  await queue.evaluate(el => el.addEventListener("animationstart", () => {
    el.dataset.starts = String(Number(el.dataset.starts || 0) + 1);
  }));
  items = [{id:"voice",streamer:true}];
  await expect(count).toHaveText("1");
  await expect(hint).toBeVisible();
  await expect(queue).toHaveAttribute("data-starts","1");
  await expect(scenes).toBeFocused();
  await expect(queue).toBeInViewport({ratio:0.99});
  await page.screenshot({path:info.outputPath("voice-review.png")});
  await expect(hint).toBeHidden();
  await expect(queue).toHaveClass(/queue-pending/);
  await expect(queue).toHaveAttribute("data-starts","1");
  offline = true;
  await expect(count).toHaveText("—");
  offline = false;
  await expect(count).toHaveText("1");
  await expect(hint).toBeHidden();
  items = [{id:"viewer",streamer:false}];
  await expect(queue).toHaveAttribute("data-starts","2");
  await expect(hint).toBeHidden();
  await page.emulateMedia({reducedMotion:"reduce"});
  items = [{id:"another",streamer:true}];
  await expect(hint).toBeVisible();
  await expect(queue).toHaveCSS("animation-name","none");
  await expect(scenes).toHaveAttribute("aria-selected","true");
  items = [];
  await expect(count).toHaveText("0");
  await expect(queue).not.toHaveClass(/queue-pending/);
  await expect(hint).toBeHidden();
});

test("Decisions settings and isolated paid test use the saved OpenAI profile", async ({ page, runtime }, info) => {
  let calls = 0;
  await page.route("**/api/ai-messages/test", async route => {
    expect(route.request().postDataJSON()).toEqual({ profile: "decisions" });
    calls++;
    if (calls === 1) {
      await route.fulfill({ status: 502, json: { error: "AI provider: decisions_forbidden" } });
    } else {
      await route.fulfill({ json: { profile: "decisions", elapsed_ms: 72 } });
    }
  });
  await page.goto(runtime.url + "/#/settings/providers");
  const section = page.getByRole("region", { name: "OpenAI Decisions" });
  const model = section.getByLabel("Decisions model", { exact: true });
  const fallback = section.getByRole("checkbox", { name: "Fall back to the main model" });
  const testButton = section.getByRole("button", { name: "Test Decisions" });
  const save = async () => {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(testButton).toBeEnabled();
    await page.reload();
  };
  await expect(model).toHaveValue("gpt-6-luna");
  await expect(fallback).toBeChecked();
  await expect(section).toContainText("Secondary review is off");
  await model.fill("sample-decisions");
  await fallback.uncheck();
  await expect(testButton).toBeDisabled();
  await save();
  await expect(model).toHaveValue("sample-decisions");
  await expect(fallback).not.toBeChecked();
  for (const width of [1200, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await section.evaluate(el => el.scrollIntoView({ block: "center" }));
    await expect(testButton).toBeInViewport();
    expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({path: info.outputPath("decisions-" + width + ".png")});
    const help = section.getByRole("button", { name: "Explain this setting" }).first();
    await testButton.focus();
    await help.focus();
    await expect(help).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(help).toHaveAttribute("aria-expanded", "false");
  }
  await testButton.click();
  const dialog = page.getByRole("dialog", { name: "Test Decisions" });
  await expect(dialog).toContainText("sample-decisions");
  expect(calls).toBe(0);
  const confirm = dialog.getByRole("button", { name: "Run paid test" });
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("Decisions access denied");
  await confirm.click();
  await expect(dialog).toContainText("72 ms");
  expect(calls).toBe(2);
  await dialog.getByRole("button", { name: "Close", exact: true }).last().click();
  await model.fill("");
  await model.press("ArrowDown");
  await model.press("Enter");
  await fallback.check();
  await save();
  await expect(model).toHaveValue("gpt-6-luna");
  await expect(fallback).toBeChecked();
  await page.getByLabel("Provider", { exact: true }).selectOption("custom");
  await expect(section).toHaveCount(0);
});

test("moderation and dialogue controls survive a speech settings save", async ({page,runtime},info)=>{
  await page.goto(runtime.url + "/#/interactive/speech");
  const section=page.getByRole("region",{name:"Moderation and tone"});
  const profile=section.getByRole("combobox",{name:"Profile",exact:true});
  await expect(profile).toHaveValue("standard");
  await profile.selectOption("adult_no_obscenity");
  const delay=page.getByLabel("Follow-up window, seconds");
  await expect(delay).toHaveValue("3");
  await delay.fill("5");
  await page.locator("#settings-speech-panel").getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText("Settings saved",{exact:true}).first()).toBeVisible();
  await page.reload();
  await expect(profile).toHaveValue("adult_no_obscenity");
  await expect(delay).toHaveValue("5");
  for(const width of [1280,390]){
    await page.setViewportSize({width,height:800});
    await profile.focus();
    await expect(profile).toBeInViewport();
    await page.screenshot({path:info.outputPath("moderation-"+width+".png")});
  }
});
