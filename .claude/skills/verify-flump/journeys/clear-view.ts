/**
 * clear-view: choose Clear view in Settings, check its figures, see it stand in for Home, follow
 * an Update link and switch back.
 * Expects a run started with `up --admin` and the homeowner persona:
 *   Own: 3,400 + 7,600 + 10,000 + 96,000 + 310,000 = 427,000.
 *   Owe: 186,000 + 8,400 + 1,200 = 195,600. Net worth: 427,000 - 195,600 = 231,400.
 *   Money in 3,450, money out 3,015 + 300 saved = 3,315, left over 135.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

await journey("clear-view", async (j) => {
  const { page, step } = j;
  await openArea(j, "Clear view", "/app/clear-view");
  const view = page.locator("#clear-view");

  await step("choose it in Settings", async () => {
    await open(page, "/app/settings?tab=general");
    await page.getByRole("radio", { name: /^Clear view/ }).check({ force: true });
    await page.getByRole("link", { name: "Go to your figures" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your money" })).toBeVisible();
  });

  await step("the figures are the ones the rest of the app shows", async () => {
    for (const figure of ["£231,400", "£135", "£427,000", "£195,600", "£3,450", "£3,315"]) {
      await expect(view.getByText(figure, { exact: true }).first()).toBeVisible();
    }
  });

  await step("Home goes to it", async () => {
    await open(page, "/");
    await expect(page).toHaveURL(/\/app\/clear-view$/);
  });

  await step("Update opens Accounts", async () => {
    await page.getByRole("link", { name: "Update what you own" }).click();
    await expect(page).toHaveURL(/\/app\/accounts/);
  });

  await step("on a phone nothing scrolls sideways", async () => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, "/app/clear-view");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });

  await step("switch back to Full view", async () => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByRole("button", { name: "Switch to Full view" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(view).toHaveCount(0);
    await open(page, "/app/settings?tab=general");
    await expect(page.getByRole("radio", { name: /^Full view/ })).toBeChecked();
  });
});
