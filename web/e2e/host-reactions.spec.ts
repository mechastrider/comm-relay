import { test, expect } from "./fixtures";

test("assign a host and persist only the selected GG reaction", async ({
  page,
  runtime,
}) => {
  const config = await (
    await page.request.get(runtime.url + "/api/config")
  ).json();
  config.ai_messages.characters = ["Jake", "Riana"].map((label) => ({
    id: label.toLowerCase(),
    label,
    description: "Pilot",
    voice_id: "voice",
    default_delivery: "neutral",
    images: [
      {
        id: "portrait",
        asset: "asset_test.png",
        description: "Default portrait",
      },
    ],
  }));
  expect(
    (
      await page.request.post(
        runtime.url + "/api/config/update?ai_section=characters",
        { data: config },
      )
    ).ok(),
  ).toBe(true);
  await page.goto(runtime.url + "/?host-test#/interactive/characters");
  await page.getByRole("button", { name: /Jake.*Pilot/ }).click();
  await page.getByRole("button",{name:"Usage",exact:true}).click();
  await page.getByRole("button", { name: "Assign as host" }).click();
  await expect(
    page.getByRole("button", { name: "Host", exact: true }),
  ).toBeDisabled();
  await page.getByRole("tab", { name: "Host reactions" }).click();
  const ggRow = page.getByRole("button", { name: "GG reaction", exact:true });
  await ggRow.click();
  const gg = page.getByRole("region", { name: "GG reaction" });
  await gg.getByRole("checkbox").check();
  await gg.getByLabel("Host instruction").fill("Celebrate the match.");
  await gg.getByRole("button", { name: "Save" }).click();
  await expect(ggRow).toBeFocused();
  await page.goto(runtime.url + "/#/audience/greetings");
  await expect(page).toHaveURL(/interactive\/reactions/);
  await ggRow.click();
  await expect(gg.getByRole("checkbox")).toBeChecked();
  await gg.getByRole("button",{name:"Cancel"}).click();
  const greetingRow=page.getByRole("button",{name:"Greeting",exact:true});
  await greetingRow.click();
  await expect(
    page
      .getByRole("region", { name: "Greeting", exact: true })
      .getByRole("checkbox", {name:"Enabled",exact:true}),
  ).not.toBeChecked();
  const greeting = page.getByRole("region", {name:"Greeting",exact:true});
  await greeting.getByLabel("Use viewer history").check();
  await greeting.getByLabel("Host instruction").fill("Welcome the pilot.");
  await greeting.getByRole("button",{name:"Save",exact:true}).click();
  await expect(greetingRow).toBeFocused();
  await greetingRow.click();
  await greeting.getByText("Preview greeting",{exact:true}).click();
  let requests = 0;
  await page.route("**/api/ai-messages/preview", async route => {
    requests++;
    expect(route.request().postDataJSON()).toEqual({greeting:{sample:"return",instruction:"Welcome the pilot.",use_history:true}});
    await route.fulfill({json:{prepared:{input_decision:"allow",display_text:"Good to see you again!"},presentation:{}}});
  });
  await greeting.getByRole("combobox",{name:"Encounter scenario"}).selectOption("return");
  await greeting.getByRole("button",{name:"Test reply",exact:true}).click();
  expect(requests).toBe(0);
  await page.getByRole("button",{name:"Run paid test"}).click();
  await expect(greeting.getByText("Good to see you again!")).toBeVisible();
  await greeting.getByRole("button",{name:"Cancel",exact:true}).click();
  await page.getByRole("tab", { name: "Characters" }).click();
  await page.getByRole("button", { name: /Riana.*Pilot/ }).click();
  await page.getByRole("button",{name:"Usage",exact:true}).click();
  await page.getByRole("button", { name: "Assign as host" }).click();
  await expect(
    page.getByRole("button", { name: "Host", exact: true }),
  ).toBeDisabled();
  await page.goto("about:blank");
  await runtime.restart();
  await page.goto(runtime.url + "/#/interactive/reactions");
  await ggRow.click();
  await expect(gg).toContainText("Riana");
  await expect(gg.getByLabel("Host instruction")).toHaveValue(
    "Celebrate the match.",
  );
  await page.setViewportSize({ width: 390, height: 700 });
  await gg.getByLabel("Host instruction").focus();
  await expect(gg.getByLabel("Host instruction")).toBeInViewport();
});

test("keyword draft matches Cyrillic typos and survives restart", async ({page,runtime})=>{
  await page.goto(runtime.url + "/#/interactive/reactions");
  const section=page.getByRole("region",{name:"Chat keywords",exact:true});
  await section.getByRole("button",{name:"Add rule"}).click();
  const editor=page.locator("#reaction-editor");
  await editor.getByLabel("Rule name").fill("Age");
  await editor.getByLabel("Words and phrases",{exact:true}).fill("джейк\nвозраст|сколько лет");
  await editor.getByLabel("When and how to respond").fill("Only answer a question about your age.");
  await editor.getByLabel("Allow one typo",{exact:false}).check();
  await editor.getByRole("button",{name:"Save",exact:true}).click();
  await expect(section.getByRole("status")).toContainText("Settings saved");
  await expect(section.getByRole("button",{name:"Age",exact:true})).toBeFocused();
  await runtime.restart();
  await page.reload();
  await section.getByRole("button",{name:"Age",exact:true}).click();
  await editor.getByText("Test rule",{exact:true}).click();
  await expect(editor.getByLabel("Rule name")).toHaveValue("Age");
  const disclosure = editor.locator("details").filter({ has: page.getByText("Test rule", { exact: true }) });
  const sampleField = editor.getByLabel("Sample chat message", { exact: true });
  for (const width of [1100, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await expect(page.locator(".pult-split")).toHaveAttribute("data-pane",width === 390 ? "detail" : "both");
    // Read both rectangles in the same layout pass after the viewport change.
    const inset = await disclosure.locator("summary").evaluate(el => parseFloat(getComputedStyle(el).paddingInlineStart));
    await expect.poll(() => sampleField.evaluate(el => {
      const field = el.getBoundingClientRect();
      const panel = el.closest("details")!.getBoundingClientRect();
      return Math.min(field.left - panel.left, panel.right - field.right);
    })).toBeGreaterThanOrEqual(inset);
  }
  await editor.getByLabel("Sample chat message",{exact:true}).fill("Сколько лет, Джйек?");
  await editor.getByRole("button",{name:"Check match"}).click();
  await expect(editor.getByRole("status")).toContainText("Джйек");
  await editor.getByLabel("Sample chat message",{exact:true}).fill("Привет, Джейк!");
  await editor.getByRole("button",{name:"Check match"}).click();
  await expect(editor.getByRole("status")).toContainText("No matching rules");
});

test("shared keyword limits persist in Interactive Settings", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/interactive/settings");
  const interval = page.getByLabel("Pause after keyword reaction, seconds", { exact: true });
  const hourly = page.getByLabel("Keyword AI requests per hour", { exact: true });
  await expect(interval).toHaveValue("30");
  await expect(hourly).toHaveValue("20");
  await interval.fill("0");
  await hourly.fill("3");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const settings = page.locator("#settings-speech-panel");
  await expect(settings.getByText("Settings saved", { exact: true })).toBeVisible();
  await runtime.restart();
  await page.reload();
  await expect(interval).toHaveValue("0");
  await expect(hourly).toHaveValue("3");
});

test("populated keyword editor fits narrow screens and keeps row edits independent", async ({page,runtime},info)=>{
  const config=await (await page.request.get(runtime.url+"/api/config")).json();
  const images=Array.from({length:6},(_,i)=>({id:"emotion_"+i,asset:"asset_test.png",description:"Ирония по поводу промаха и неспешная попытка объяснить происходящее "+i}));
  config.ai_messages.characters=[{id:"jake",label:"Джейк",voice_id:"voice",default_delivery:"neutral",images}];
  config.ai_messages.host_id="jake";
  config.ai_messages.keyword_rules=["Промах","Возраст"].map((name,i)=>({name,id:"rule_"+i,character_id:"jake",instruction:"Keep it short.",groups:[["джейк"],["возраст","сколько лет"]],allow_typo:true,enabled:i===0}));
  expect((await page.request.post(runtime.url+"/api/config/update",{data:config})).ok()).toBe(true);
  await page.setViewportSize({width:390,height:700});
  await page.goto(runtime.url+"/#/interactive/reactions");
  await page.reload();
  const section=page.getByRole("region",{name:"Chat keywords"});
  await section.getByRole("button",{name:"Move up · Возраст"}).click();
  await expect(section.getByRole("listitem").first()).toContainText("Возраст");
  const row=section.getByRole("button",{name:"Промах",exact:true});
  // Click empty space on the move controls' line, outside the label button.
  const order = row.locator("..").locator(".reaction-order");
  await order.scrollIntoViewIfNeeded();
  const bounds = (await order.boundingBox())!;
  await page.mouse.click(bounds.x + bounds.width - 15, bounds.y + bounds.height / 2);
  const modal=page.getByRole("region",{name:"Промах",exact:true});
  const emotions=modal.locator("summary").filter({hasText:"Allowed emotions"});
  await expect(emotions).toContainText("All");
  await emotions.click();
  const group=modal.getByRole("group",{name:/Allowed emotions/});
  for(const scheme of ["light","dark"] as const){
    await page.emulateMedia({colorScheme:scheme});
    await group.scrollIntoViewIfNeeded();
    await expect(group).toHaveCSS("border-top-style","solid");
    await expect(group).toHaveCSS("border-top-width","1px");
    await expect(group).toHaveCSS("border-top-color",await modal.evaluate(el=>getComputedStyle(el).borderTopColor));
    expect(await modal.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({path:info.outputPath("keyword-editor-"+scheme+".png")});
  }
  await group.getByRole("checkbox").last().check();
  await expect(emotions).toContainText("1 of 6");
  await expect(modal.getByRole("button",{name:"Save",exact:true})).toBeInViewport();
  await modal.getByRole("button",{name:"Save",exact:true}).click();
  await expect(row).toBeFocused();
  await row.click();
  await modal.getByText("Allowed emotions · 1 of 6 selected").click();
  await expect(group.getByRole("checkbox").last()).toBeChecked();
  await modal.getByLabel("Rule name").fill("Unsaved");
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"Stay",exact:true}).click();
  await expect(modal.getByLabel("Rule name")).toHaveValue("Unsaved");
  await modal.getByRole("button",{name:"Cancel",exact:true}).click();
  await page.locator("#discard-changes-confirm").click();
  await row.click();
  await modal.getByRole("button",{name:"Remove rule"}).click();
  await page.getByRole("dialog",{name:"Remove rule"}).getByRole("button",{name:"Delete",exact:true}).click();
  await expect(row).toHaveCount(0);
  await expect(section.getByRole("button",{name:"Возраст",exact:true})).toBeVisible();
});

test("keyword rehearsal shows overlapping candidates and the model's choice", async ({ page, runtime }) => {
  const config = await (await page.request.get(runtime.url + "/api/config")).json();
  config.ai_messages.characters = ["Jake", "Fahad"].map(name => ({
    id: name.toLowerCase(), label: name, voice_id: "voice", default_delivery: "neutral",
    images: [{ id: "portrait", asset: "asset_test.png", description: "Portrait" }],
  }));
  config.ai_messages.keyword_rules = [
    { id: "jake", name: "Pilot", character_id: "jake", groups: [["джейк"]], allow_typo: true },
    { id: "arm", name: "Repair", character_id: "fahad", groups: [["руку оторвало"]] },
  ].map(rule => ({ ...rule, enabled: true, instruction: "Only respond if relevant." }));
  expect((await page.request.post(runtime.url + "/api/config/update", { data: config })).ok()).toBe(true);
  await page.goto(runtime.url + "/#/interactive/reactions");
  await page.reload();
  await page.getByRole("button", { name: "Pilot", exact: true }).click();
  const editor = page.getByRole("region", { name: "Pilot" });
  await editor.getByText("Test rule", { exact: true }).click();
  await editor.getByLabel("Sample chat message", { exact: true }).fill("Джйек, тебе руку оторвало!");
  await editor.getByRole("button", { name: "Check match" }).click();
  const matches = editor.getByRole("status");
  await expect(matches.getByRole("listitem")).toHaveText([/Pilot.*Jake.*Джйек.*Typo/, /Repair.*Fahad.*руку оторвало.*Exact/]);
  await page.route("**/api/ai-messages/preview", route => {
    expect(route.request().postDataJSON().rules.map((r: { id: string }) => r.id)).toEqual(["jake", "arm"]);
    return route.fulfill({ json: { prepared: { rule_id: "arm", input_decision: "allow", display_text: "Пилот цел?" }, presentation: {} } });
  });
  await editor.getByRole("button", { name: "Test reply" }).click();
  await page.getByRole("button", { name: "Run paid test" }).click();
  const result = editor.getByRole("status").filter({ hasText: "Пилот цел?" });
  await expect(result).toContainText("Repair");
});

test("whole-message keyword takes priority over a character name", async ({page,runtime}, info) => {
  const config = await (await page.request.get(runtime.url + "/api/config")).json();
  config.ai_messages.characters = [{
    id: "hunter", label: "Hunter", voice_id: "voice", default_delivery: "neutral",
    chat_address: {enabled: true, names: ["Охотник"]},
    images: [{id:"winter",asset:"asset_test.png",description:"Winter"}],
  }];
  config.ai_messages.host_id = "hunter";
  expect((await page.request.post(runtime.url + "/api/config/update", {data:config})).ok()).toBe(true);
  await page.goto(runtime.url + "/#/interactive/reactions");
  const section = page.getByRole("region", {name:"Chat keywords",exact:true});
  await section.getByRole("button", {name:"Add rule"}).click();
  const editor = page.locator("#reaction-editor");
  await editor.getByLabel("Rule name").fill("Winter");
  const phrases = editor.getByLabel("Words and phrases", {exact:true});
  await phrases.fill("Охотник\nМороз");
  await editor.getByLabel("When and how to respond").fill("Announce the call sign.");
  const whole = editor.getByLabel("Match the whole message");
  await whole.focus();
  await page.keyboard.press("Space");
  await expect(editor.getByText("Enter alternatives on one line separated by |.")).toBeVisible();
  await phrases.fill("Охотник Мороз|Hunter Frost");
  const priority = editor.getByLabel("Take priority over names and greetings");
  await expect(priority).toBeChecked();
  await expect(editor.getByLabel("Allow one typo")).toBeDisabled();
  for (const width of [1280,390]) {
    await page.setViewportSize({width,height:720});
    await priority.scrollIntoViewIfNeeded();
    await expect(priority).toBeInViewport();
    expect(await editor.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({path:info.outputPath("whole-"+width+".png")});
  }
  await priority.uncheck();
  await editor.getByText("Test rule",{exact:true}).click();
  const sample = editor.getByLabel("Sample chat message",{exact:true});
  const check = editor.getByRole("button",{name:"Check match"});
  await sample.fill("Охотник мороз!");
  await check.click();
  await expect(editor.getByRole("status")).toContainText("goes to a character");
  await priority.check();
  await check.click();
  await expect(editor.getByRole("status")).toContainText("Winter");
  await expect(editor.getByRole("status")).not.toContainText("goes to a character");
  await sample.fill("Это не Охотник Мороз");
  await check.click();
  await expect(editor.getByRole("status")).toContainText("No matching rules");
  await editor.getByRole("button",{name:"Save",exact:true}).click();
  await expect(section.getByRole("status")).toContainText("Settings saved");
  await runtime.restart();
  await page.reload();
  await section.getByRole("button",{name:"Winter",exact:true}).click();
  await expect(whole).toBeChecked();
  await expect(priority).toBeChecked();
  await expect(phrases).toHaveValue("Охотник Мороз|Hunter Frost");
});
