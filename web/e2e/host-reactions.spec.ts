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
  await page.goto(runtime.url + "/#/interactive");
  await page.reload();
  await page.getByRole("button", { name: /Jake.*Pilot/ }).click();
  await page.getByRole("button", { name: "Assign as host" }).click();
  await expect(
    page.getByRole("button", { name: "Host", exact: true }),
  ).toBeDisabled();
  await page.getByRole("tab", { name: "Reactions" }).click();
  const gg = page.getByRole("form", { name: "GG reaction" });
  await gg.getByRole("checkbox").check();
  await gg.getByLabel("Host instruction").fill("Celebrate the match.");
  await gg.getByRole("button", { name: "Save" }).click();
  await expect(gg.getByRole("status")).toContainText("Settings saved");
  await page.goto(runtime.url + "/#/audience/greetings");
  await expect(page).toHaveURL(/interactive\/reactions/);
  await expect(gg.getByRole("checkbox")).toBeChecked();
  await expect(
    page
      .getByRole("form", { name: "Greeting", exact: true })
      .getByRole("checkbox", {name:"Enabled",exact:true}),
  ).not.toBeChecked();
  const greeting = page.getByRole("form", {name:"Greeting",exact:true});
  await greeting.getByLabel("Use viewer history").check();
  await greeting.getByLabel("Host instruction").fill("Welcome the pilot.");
  await greeting.getByRole("button",{name:"Save",exact:true}).click();
  await expect(greeting.getByRole("status")).toContainText("Settings saved");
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
  await page.getByRole("tab", { name: "Characters" }).click();
  await page.getByRole("button", { name: /Riana.*Pilot/ }).click();
  await page.getByRole("button", { name: "Assign as host" }).click();
  await expect(
    page.getByRole("button", { name: "Host", exact: true }),
  ).toBeDisabled();
  await runtime.restart();
  await page.goto(runtime.url + "/#/interactive/reactions");
  await page.reload();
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
  await section.getByLabel("Rule name").fill("Age");
  await section.getByLabel("Words and phrases",{exact:true}).fill("джейк\nвозраст|сколько лет");
  await section.getByLabel("When and how to respond").fill("Only answer a question about your age.");
  await section.getByLabel("Allow one typo",{exact:false}).check();
  await section.getByRole("button",{name:"Save",exact:true}).click();
  await expect(section.getByRole("status")).toContainText("Settings saved");
  await runtime.restart();
  await page.reload();
  await expect(section.getByLabel("Rule name")).toHaveValue("Age");
  await page.setViewportSize({width:390,height:700});
  await section.getByLabel("Sample chat message",{exact:true}).fill("Сколько лет, Джйек?");
  await section.getByRole("button",{name:"Check match"}).click();
  await expect(section.getByRole("status")).toContainText("Джйек");
  await section.getByLabel("Sample chat message",{exact:true}).fill("Привет, Джейк!");
  await section.getByRole("button",{name:"Check match"}).click();
  await expect(section.getByRole("status")).toContainText("No unambiguous match");
});

test("shared keyword limits persist in Interactive Settings", async ({ page, runtime }) => {
  await page.goto(runtime.url + "/#/interactive/settings");
  const interval = page.getByLabel("Keyword reaction interval, seconds", { exact: true });
  const hourly = page.getByLabel("Keyword reaction attempts per hour", { exact: true });
  await expect(interval).toHaveValue("60");
  await expect(hourly).toHaveValue("10");
  await interval.fill("0");
  await hourly.fill("3");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Settings saved", { exact: true })).toBeVisible();
  await runtime.restart();
  await page.reload();
  await expect(interval).toHaveValue("0");
  await expect(hourly).toHaveValue("3");
});
