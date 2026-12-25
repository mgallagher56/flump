/**
 * plan-a-change-next-year: open "Plan next year" from the Year plan, put a percentage on one bill,
 * read the year beside the budget's own, save the plan, and see that the budget is not touched.
 * Expects a run started with `up --admin` and the homeowner persona: 135 left over every month.
 *   As it is, January to December: 135 x 12 = 1,620.
 *   Energy at 140 and 7.5% more from April: 140 x 1.075 = 150.50, and 9 x 10.50 = 94.50 less, so
 *   1,525.50, shown as £1,526.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const nextYear = new Date().getUTCFullYear() + 1;

await journey("plan-a-change-next-year", async (j) => {
  const { page, step, api } = j;
  await openArea(j, "Budget dates", "/app/budget");
  await openArea(j, "Year plan", "/app/year-plan");
  await openArea(j, "Plan a change", "/app/plan-a-change");
  await openArea(j, "Plan next year", "/app/plan-a-change/new");
  const before = JSON.stringify(await api("/budget-entries"));
  const form = page.getByTestId("plan-change-form");
  const leftOver = form.getByRole("row", { name: /^Left over/ });

  await step("the Year plan opens the form with nothing filled in", async () => {
    await expect(async () => {
      await open(page, "/app/year-plan");
      await page.getByRole("link", { name: "Plan next year" }).click({ timeout: 1000 });
    }).toPass({ intervals: [2000], timeout: 75_000 });
    await expect(
      form.getByText(`This plans January ${nextYear} to December ${nextYear}.`),
    ).toBeVisible();
    await expect(form.getByRole("checkbox", { checked: true })).toHaveCount(0);
    await expect(form.getByRole("radio", { name: "Changes", checked: true })).toHaveCount(0);
    for (const box of await form.getByRole("textbox").all()) {
      await expect(box).toHaveValue("");
    }
  });

  await step("a form with nothing changed says so", async () => {
    await page.getByRole("button", { name: "Add to plan" }).click();
    await expect(form.getByText("Change at least one thing for next year.")).toBeVisible();
  });

  await step("a percentage shows the new amount and the year's totals", async () => {
    const bills = form.getByRole("group", { name: "Bills" });
    await bills.getByLabel("Percentage more").fill("7.5");
    await bills.getByLabel("First month").selectOption(`${nextYear}-04`);
    await bills.getByRole("checkbox", { name: "Energy" }).check();
    await expect(bills.getByText("£140 becomes £150.50 a month.")).toBeVisible();
    await expect(leftOver.getByRole("cell").nth(0)).toHaveText("£1,620");
    await expect(leftOver.getByRole("cell").nth(1)).toHaveText("£1,526");
  });

  await step("the saved plan holds the new amount, and the budget is not touched", async () => {
    await page.getByRole("button", { name: "Add to plan" }).click();
    await page.getByTestId("plan-save").click();
    const dialog = page.getByRole("dialog", { name: "Save plan" });
    await dialog.getByLabel("Plan name").fill("Next year");
    await dialog.getByRole("button", { name: "Save plan" }).click();
    await page.waitForURL(/plan-a-change\/[0-9a-f-]{36}$/);
    await page.reload();
    await expect(page.locator('[data-testid^="plan-change-"]').first()).toContainText(
      `£150.50 a month from April ${nextYear}`,
    );
    expect(JSON.stringify(await api("/budget-entries"))).toBe(before);
  });
});
