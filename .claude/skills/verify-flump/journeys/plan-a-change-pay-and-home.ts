/**
 * plan-a-change-pay-and-home: work out pay on new hours, then a move to a bought home, in one plan,
 * save it, and see that the budget is not touched.
 * Expects a run started with `up --admin` and the homeowner persona.
 *   The move: 300,000 less a 30,000 deposit is a 270,000 mortgage. Stamp Duty is 125,000 x 2% +
 *   50,000 x 5% = 5,000. At 4.5% over 25 years the payment is 1,500.75 a month.
 *   Paid in the month of the move: 30,000 + 5,000 + 3,000 = 38,000.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const monthFromNow = (ahead: number) => {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + ahead, 1))
    .toISOString()
    .slice(0, 7);
};

await journey("plan-a-change-pay-and-home", async (j) => {
  const { page, step, api } = j;
  await openArea(j, "Budget dates", "/app/budget");
  await openArea(j, "Plan a change", "/app/plan-a-change");
  const before = JSON.stringify(await api("/budget-entries"));

  await step("new hours are worked out from the saved pay", async () => {
    await open(page, "/app/plan-a-change/new");
    await page.getByTestId("plan-starter-newPay").click();
    await page.getByLabel("Which pay?").selectOption({ index: 1 });
    await page.getByRole("radio", { name: "New hours" }).check();
    await page.getByLabel("Hours a week now").fill("40");
    await page.getByLabel("New hours a week").fill("30");
    await expect(page.getByTestId("plan-new-pay-result")).toContainText("Take-home pay");
    await expect(page.getByText(/^Unverified estimate\./)).toBeVisible();
    await page.getByLabel("From").selectOption(monthFromNow(2));
    await expect(page.getByTestId("plan-with-plan")).toBeVisible();
    await expect(page.getByRole("note", { name: "Guidance, not advice" })).toHaveCount(1);
  });

  await step("a move to a bought home adds up its own costs", async () => {
    await page.getByRole("button", { name: "Add to plan" }).click();
    await page.getByTestId("plan-add-change").click();
    await page.getByTestId("plan-starter-moveHome").click();
    await page.getByLabel("Month you would move").selectOption(monthFromNow(4));
    await page.getByRole("radio", { name: "Buy" }).check();
    await page.getByLabel("Price of the home").fill("300000");
    await page.getByLabel("Deposit", { exact: true }).fill("30000");
    await page.getByRole("radio", { name: "England or Northern Ireland" }).check();
    await page.getByRole("radio", { name: "No", exact: true }).check();
    await expect(page.getByTestId("plan-move-tax")).toContainText("£5,000");
    await page.getByRole("radio", { name: "Work it out from a rate" }).check();
    await page.getByLabel("Interest rate").fill("4.5");
    await page.getByLabel("Number of years").fill("25");
    await expect(page.getByTestId("plan-move-payment")).toContainText("£1,501 a month");
    await page.getByLabel(/^Other one-off costs/).fill("3000");
    await expect(page.getByTestId("plan-move-up-front")).toContainText("£38,000");
  });

  await step("the plan is saved with every line, and the budget is not touched", async () => {
    await page.getByRole("button", { name: "Add to plan" }).click();
    await page.getByTestId("plan-save").click();
    const dialog = page.getByRole("dialog", { name: "Save plan" });
    await dialog.getByLabel("Plan name").fill("New home");
    await dialog.getByRole("button", { name: "Save plan" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "New home" })).toBeVisible();
    await page.waitForURL(/plan-a-change\/[0-9a-f-]{36}$/);
    await page.reload();
    for (const name of ["Home deposit", "Stamp Duty", "Moving costs", "Mortgage"]) {
      await expect(page.getByRole("button", { name: `Remove ${name}` })).toBeVisible();
    }
    expect(JSON.stringify(await api("/budget-entries"))).toBe(before);
  });
});
