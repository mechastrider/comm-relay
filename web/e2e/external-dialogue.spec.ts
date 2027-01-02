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
  const key = page.getByLabel("New API key");
  await expect(key).toBeVisible();
  const env = {
    ...process.env,
    COMM_RELAY_URL: runtime.url,
    COMM_RELAY_TOKEN: await key.inputValue(),
  };
  const copy = page.getByRole("button", { name: "Copy key" });
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          const field = document.querySelector<HTMLInputElement>(
            'input[aria-label="New API key"]',
          );
          if (!field || !text || text !== field.value)
            throw new Error("Unexpected clipboard value");
        },
      },
    });
  });
  await copy.click();
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    document.execCommand = () => false;
  });
  await copy.click();
  await expect(
    page.getByText("Could not copy. Select the key and copy it manually."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(key).toHaveCount(0);
  const replace = page.getByRole("button", { name: "Replace", exact: true });
  await expect(replace).toBeFocused();
  await page.reload();
  await expect(replace).toBeVisible();
  await expect(key).toHaveCount(0);
  for (const action of ["status", "characters"]) {
    const output = execFileSync(
      process.execPath,
      ["scripts/external-dialogue.mjs", action],
      { env, encoding: "utf8" },
    );
    expect(output).toContain("200");
  }
  await page.goto(runtime.url + "/#/live");
  await page.getByRole("button", { name: "Pause voice requests" }).click();
  const dock = await page.context().newPage();
  await dock.goto(runtime.url + "/dock/messages");
  await dock.getByRole("button", { name: "Resume voice requests" }).click();
  await expect(page.getByRole("button", { name: "Pause voice requests" })).toBeVisible();
  await dock.close();
  await page.goto(runtime.url + "/dock/messages");
  await page.getByRole("button", { name: "Pause voice requests" }).click();
  await page.getByRole("button", { name: "Resume voice requests" }).click();
  await expect(
    page.getByRole("button", { name: "Pause voice requests" }),
  ).toBeVisible();
});
