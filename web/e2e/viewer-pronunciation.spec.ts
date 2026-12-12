import { test, expect } from "./fixtures";

test("viewer pronunciation survives restart without changing the displayed name", async ({
  page,
  runtime,
}) => {
  const openViewer = async () => {
    await page.goto(runtime.url + "/#/audience");
    await page
      .locator(".audience-viewers-table__name-button", { hasText: "Night Owl" })
      .click();
  };
  await openViewer();
  const field = page.getByLabel("Name pronunciation", { exact: true });
  await field.fill("Найт");
  await field
    .locator("..")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(
    page.getByText("Pronunciation saved", { exact: true }),
  ).toBeVisible();
  await runtime.restart();
  await page.reload();
  if (!(await field.count())) await openViewer();
  await expect(field).toHaveValue("Найт");
  await expect(page.locator("#viewer-display-name")).toHaveValue("Night Owl");
});
