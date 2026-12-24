/**
 * year-plan: open Year plan from the Budget pages, check a month and the year against the saved
 * budget, start the year in January and see that kept after a reload.
 * Expects a run started with `up --admin` and the homeowner persona, whose budget is all monthly:
 *   3,450 in - 3,015 out - 300 saved = 135 left over.
 *   Set aside from next month over the next 12 months: 300 x 11 = 3,300. Left over: 135 x 11 = 1,485.
 *   Over the year: 41,400 in, 36,180 out, 3,600 saved, 1,620 left over.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

await journey("year-plan", async (j) => {
  const { page, step } = j;
  await openArea(j, "Year plan", "/app/year-plan");
  await openArea(j, "Money in and out", "/app/year-plan");
  const months = page.getByRole("list", { name: "Month by month" });

  await step("open it from Budget's row of pages", async () => {
    await open(page, "/app/budget");
    await page.getByRole("link", { name: "Year plan" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Year plan" })).toBeVisible();
    await expect(page.getByTestId("year-plan-ending")).toContainText("£3,300");
    await expect(page.locator("#year-plan-left-over")).toHaveText("£1,485");
    await expect(months.getByRole("listitem").first()).toContainText("£135");
  });

  await step("each month sits over its own figures", async () => {
    const first = months.getByRole("listitem").first();
    const name = await first.getByRole("button").boundingBox();
    const figure = await first.locator("dl > div").first().boundingBox();
    expect(Math.abs((name?.x ?? 0) - (figure?.x ?? 999))).toBeLessThan(2);
  });

  await step("a month opens to the entries behind it", async () => {
    await months.getByRole("button").nth(1).click();
    await expect(months.getByText("Mortgage payment")).toBeVisible();
  });

  await step("money in and out adds the year up", async () => {
    const table = page.getByRole("table", { name: "Money in and out" });
    // The servers reuse their read of the open areas for up to 30 seconds each.
    await expect(async () => {
      await open(page, "/app/year-plan");
      await expect(table).toBeVisible({ timeout: 1000 });
    }).toPass({ intervals: [2000], timeout: 75_000 });
    await expect(table.getByRole("row", { name: /^Money in/ })).toContainText("£41,400");
    await expect(table.getByRole("row", { name: /^Going out/ })).toContainText("£36,180");
    await expect(table.getByRole("row", { name: /^Left over/ })).toContainText("£1,620");
    await table.getByRole("button", { name: "Bills" }).click();
  });

  // The proxy has no read of the profile, so a page loaded afresh is the proof that it was saved.
  const startYear = async (label: string) => {
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" && response.url().endsWith("/api/user-profile"),
    );
    await page.getByLabel("When your year starts").selectOption(label);
    expect((await saved).ok()).toBe(true);
    await page.reload();
  };

  await step("start the year in January: kept after a reload", async () => {
    await startYear("January");
    await expect(months.getByRole("button").first()).toHaveAccessibleName(/January/);
  });

  await step("back to the next 12 months: kept after a reload", async () => {
    await startYear("The next 12 months");
    await expect(page.getByTestId("year-plan-ending")).toContainText("£3,300");
  });

  await step("on a phone, a row a month", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(months.getByRole("button").first()).toContainText("left over");
  });
});
