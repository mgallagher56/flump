/**
 * plan-a-change-things-to-try: open the fixed list on the Year plan, pause one cost and set more
 * aside, read what each does, save the plan, and see that the budget is not touched.
 * Expects a run started with `up --admin` and the homeowner persona: 135 left over every month.
 *   Eating out, 120 a month, paused for 3 months: 135 x 12 + 3 x 120 = 1,980 left over.
 *   Easy access savings from 200 to 250 from next month: 11 x 50 = 550 more set aside and 550
 *   less left over, 1,620 - 550 = 1,070.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const monthFromNow = (ahead: number) => {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + ahead, 1))
    .toISOString()
    .slice(0, 7);
};

await journey("plan-a-change-things-to-try", async (j) => {
  const { page, step, api } = j;
  await openArea(j, "Budget dates", "/app/budget");
  await openArea(j, "Year plan", "/app/year-plan");
  await openArea(j, "Plan a change", "/app/plan-a-change");
  const before = JSON.stringify(await api("/budget-entries"));
  const result = page.getByTestId("plan-try-result");

  await step("the list is last on the Year plan, with no figure on a row", async () => {
    await open(page, "/app/year-plan");
    const rows = page.locator("#things-to-try").getByRole("link");
    await expect(rows).toHaveCount(5);
    expect((await rows.allInnerTexts()).join(" ")).not.toMatch(/[£\d]/);
  });

  await step("a pause on one cost leaves out Essential lines and says what it does", async () => {
    await page.getByTestId("try-pause").click();
    const cost = page.getByLabel("Which cost?");
    await expect(cost).toHaveValue("");
    const offered = await cost.locator("option").allInnerTexts();
    expect(offered).toContain("Eating out");
    expect(offered).not.toContain("Groceries");
    expect(offered).not.toContain("Car loan payment");
    await cost.selectOption({ label: "Eating out" });
    await page.getByLabel("From").selectOption(monthFromNow(1));
    await page.getByLabel("Until").selectOption(monthFromNow(3));
    await expect(result).toContainText("Illustration");
    await expect(result).toContainText("£1,980 is left over in the next 12 months.");
    await expect(result).toContainText("That is £360 more than your figures.");
  });

  await step("a different amount set aside says both figures, and offers no ISA", async () => {
    await open(page, "/app/year-plan");
    await page.getByTestId("try-setAside").click();
    const line = page.getByLabel("Which savings line?");
    expect(await line.locator("option").allInnerTexts()).not.toContain("Cash ISA");
    await line.selectOption({ label: "Easy access savings" });
    await page.getByLabel("New amount each month").fill("250");
    await page.getByLabel("From").selectOption(monthFromNow(1));
    await expect(result).toContainText("That is £550 more than your figures.");
    await expect(result).toContainText("£1,070 is left over in the next 12 months.");
    await expect(result).toContainText("That is £550 less than your figures.");
  });

  await step("the saved plan holds the change, and the budget is not touched", async () => {
    await page.getByRole("button", { name: "Add to plan" }).click();
    await page.getByTestId("plan-save").click();
    const dialog = page.getByRole("dialog", { name: "Save plan" });
    await dialog.getByLabel("Plan name").fill("Set more aside");
    await dialog.getByRole("button", { name: "Save plan" }).click();
    await page.waitForURL(/plan-a-change\/[0-9a-f-]{36}$/);
    await page.reload();
    await expect(page.locator('[data-testid^="plan-change-"]').first()).toContainText(
      "Easy access savings",
    );
    expect(JSON.stringify(await api("/budget-entries"))).toBe(before);
  });

  await step("without Flump Plus the form stays closed and one note says so", async () => {
    await openArea(j, "Flump Plus", "/app/plus");
    await open(page, "/app/year-plan");
    await expect(page.getByText("These are part of Flump Plus.")).toBeVisible();
    await page.getByTestId("try-extraMoney").click();
    await expect(page.getByText(/^This form is part of Flump Plus\./)).toBeVisible();
    await expect(page.getByTestId("plan-change-form")).toHaveCount(0);
  });
});
