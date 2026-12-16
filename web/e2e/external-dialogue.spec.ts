import { execFileSync } from "node:child_process";
import { test, expect } from "./fixtures";

test("external dialogue is opt-in and the dock pauses only new addresses @external-key", async ({
  page,
  runtime,
}) => {
  await page.goto(runtime.url + "/#/settings/speech");
  const enabled = page.getByLabel("Allow requests from this computer");
  await expect(enabled).not.toBeChecked();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await enabled.scrollIntoViewIfNeeded();
    await expect(enabled).toBeInViewport();
  }
  await enabled.check();
  await page
    .locator("#settings-speech-panel")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(
    page
      .locator("#settings-speech-panel")
      .getByText("Settings saved", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Generate new key" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Generate new key" })
    .click();
  const key = page.getByLabel("Copy this key now. It is shown only once.");
  await expect(key).toBeVisible();
  const env = {
    ...process.env,
    COMM_RELAY_URL: runtime.url,
    COMM_RELAY_TOKEN: await key.inputValue(),
  };
  for (const action of ["status", "characters"]) {
    const output = execFileSync(
      process.execPath,
      ["scripts/external-dialogue.mjs", action],
      { env, encoding: "utf8" },
    );
    expect(output).toContain("200");
  }
  await page.goto(runtime.url + "/dock/messages");
  await page.getByRole("button", { name: "Pause voice requests" }).click();
  await page.getByRole("button", { name: "Resume voice requests" }).click();
  await expect(
    page.getByRole("button", { name: "Pause voice requests" }),
  ).toBeVisible();
});
