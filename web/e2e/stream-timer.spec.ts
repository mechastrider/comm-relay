import { test, expect } from "./fixtures";

test(
  "stream timer follows both operator surfaces through edits and restart",
  { tag: "@browser" },
  async ({ page, context, runtime }) => {
    const dock = await context.newPage();
    await dock.setViewportSize({ width: 320, height: 360 });
    await page.goto(runtime.url + "/#/live");
    await dock.goto(runtime.url + "/dock/messages");
    const read = async () =>
      (await page.request.get(runtime.url + "/api/sessions/timer")).json();
    const original = await read();
    const setup = page.locator("#new-stream-timer");
    const input = page.locator("#new-stream-form .stream-duration input");
    await page.locator("#new-stream-button").click();
    await expect(setup).not.toBeChecked();
    await setup.check();
    await expect(input).toHaveValue("120");
    await input.fill("62");
    await input.blur();
    await expect(input).toHaveValue("60");
    await page.locator("#new-stream-prompt-cancel").click();
    expect(await read()).toEqual(original);

    await page.locator("#new-stream-button").click();
    await setup.check();
    await input.fill("15");
    await page.locator("#new-stream-prompt-confirm").click();
    const trigger = dock.locator(".stream-clock");
    await expect(trigger).toHaveAttribute("data-level", "orange");
    await expect(page.locator(".stream-clock")).toHaveAttribute(
      "data-level",
      "orange",
    );
    const before = await read();
    await trigger.click();
    const panel = dock.locator(".stream-panel");
    await panel.getByText("+30", { exact: true }).click();
    await expect(page.locator(".stream-clock")).toHaveAttribute(
      "data-level",
      "quiet",
    );
    const extended = await read();
    expect(extended.duration_minutes).toBe(15);
    expect(
      Date.parse(extended.deadline_at) - Date.parse(before.deadline_at),
    ).toBe(1800000);
    await dock.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await runtime.restart();
    await expect(trigger).not.toHaveClass(/is-stale/);
    expect(await read()).toEqual(extended);
    await trigger.click();
    await panel.locator("fieldset > button").last().click();
    await expect(trigger).toHaveAttribute("data-level", "off");
    await expect(panel.locator("input")).toHaveValue("15");
    await panel.locator("input").fill("5");
    await panel.locator(".btn-start").click();
    await expect(page.locator(".stream-clock")).toHaveAttribute(
      "data-level",
      "red",
    );
    expect((await read()).session_id).toBe(before.session_id);
    await page.locator("#new-stream-button").click();
    await expect(setup).toBeChecked();
    await expect(input).toHaveValue("5");
  },
);

test("timer conflict refreshes without repeating the extension", async ({
  page,
  runtime,
}) => {
  const endpoint = runtime.url + "/api/sessions/timer";
  await page.request.post(runtime.url + "/api/sessions/start", {
    data: { timer: { enabled: true, duration_minutes: 20 } },
  });
  await page.goto(runtime.url + "/dock/messages");
  await expect(page.locator(".stream-clock")).toHaveAttribute(
    "data-level",
    "yellow",
  );
  await page.locator(".stream-clock").click();
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "POST") {
      const data = route.request().postDataJSON();
      await page.request.post(endpoint, { data: { ...data, minutes: 30 } });
    }
    await route.continue();
  });
  await page.getByText("+5", { exact: true }).click();
  await expect(page.locator(".stream-feedback")).toContainText(
    /другом окне|another window/,
  );
  await expect(page.locator(".stream-clock")).toHaveAttribute(
    "data-level",
    "quiet",
  );
  expect((await (await page.request.get(endpoint)).json()).revision).toBe(2);
});
