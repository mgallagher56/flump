/**
 * plan-a-change: plan a big cost and a dearer bill, read both beside the saved budget, save the
 * plan, use the cost in the budget, and see only that one change leave the plan.
 * Expects a run started with `up --admin` and the homeowner persona: 135 left over every month,
 * 300 saved a month, and 17,600 in savings.
 *   The cost, three months on: 135 x 12 - 6,000 = 4,380 over.
 *   That month needs 5,865, less 3 x 135 kept = 5,460 from savings: 17,600 + 900 - 5,460 = 13,040.
 *   The end: 13,040 + 8 x 300 = 15,440, against 17,600 + 11 x 300 = 20,900.
 *   Energy at 140 and 10% more from next month: 11 x 14 = 154 on top, so 4,534 over.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const monthFromNow = (ahead: number) => {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + ahead, 1))
    .toISOString()
    .slice(0, 7);
};

await journey("plan-a-change", async (j) => {
  const { page, step, api, save } = j;
  await openArea(j, "Budget dates", "/app/budget");
  await openArea(j, "Yearly and one-off bills", "/app/budget");
  await openArea(j, "Plan a change", "/app/plan-a-change");
  await openArea(j, "Flump Plus", "/app/plus");
  const withPlan = page.getByTestId("plan-with-plan");
  const before = JSON.stringify(await api("/budget-entries"));

  await step("open it from Budget's row of pages", async () => {
    await open(page, "/app/budget");
    await page.getByRole("link", { name: "Plan a change" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Plan a change" })).toBeVisible();
    await expect(page.getByText("You have no saved plans yet.")).toBeVisible();
    await page.getByRole("link", { name: "New plan" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "New plan" })).toBeVisible();
  });

  await step("a big cost is worked out as it is typed", async () => {
    await page.getByTestId("plan-starter-bigCost").click();
    await page.getByLabel("What is it for?").fill("New car");
    await page.getByLabel("Month you would pay").selectOption(monthFromNow(3));
    await page.getByRole("radio", { name: "In one go" }).check();
    await page.getByLabel("Cost", { exact: true }).fill("6000");
    await expect(page.getByTestId("plan-yours")).toContainText("£1,620");
    await expect(page.getByTestId("plan-yours")).toContainText("£20,900");
    await expect(withPlan).toContainText("£4,380");
    await expect(withPlan).toContainText("£13,040");
    await expect(withPlan).toContainText("£15,440");
  });

  await step("a second change adds to the first", async () => {
    await page.getByRole("button", { name: "Add to plan" }).click();
    await page.getByTestId("plan-add-change").click();
    await page.getByTestId("plan-starter-costUp").click();
    await page.getByLabel("Which line?").selectOption({ label: "Energy" });
    await page.getByRole("radio", { name: "Percentage" }).check();
    await page.getByLabel("Percentage more").fill("10");
    await page.getByLabel("From").selectOption(monthFromNow(1));
    await page.getByRole("button", { name: "Add to plan" }).click();
    await expect(withPlan).toContainText("£4,534");
  });

  await step("the plan is saved and the budget is not touched", async () => {
    await page.getByTestId("plan-save").click();
    const dialog = page.getByRole("dialog", { name: "Save plan" });
    await dialog.getByLabel("Plan name").fill("New car");
    await dialog.getByRole("button", { name: "Save plan" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "New car" })).toBeVisible();
    await page.waitForURL(/plan-a-change\/[0-9a-f-]{36}$/);
    await page.reload();
    await expect(withPlan).toContainText("£4,534");
    expect(JSON.stringify(await api("/budget-entries"))).toBe(before);
  });

  await step("a second plan is refused on the free plan, and nothing is lost", async () => {
    await open(page, "/app/plan-a-change/new");
    await page.getByTestId("plan-starter-stopLine").click();
    await page.getByLabel("Which line?").selectOption({ label: "Water" });
    await page.getByLabel("From").selectOption(monthFromNow(1));
    await page.getByRole("button", { name: "Add to plan" }).click();
    await page.getByTestId("plan-save").click();
    const dialog = page.getByRole("dialog", { name: "Save plan" });
    await dialog.getByLabel("Plan name").fill("No water");
    await dialog.getByRole("button", { name: "Save plan" }).click();
    await expect(page.getByText(/^You have 1 saved plan/)).toBeVisible();
    await expect(page.getByText(/^Water: stops from/)).toBeVisible();
  });

  await step("the cost opens in the budget's own form, not yet saved", async () => {
    await open(page, "/app/plan-a-change");
    const leave = page.getByRole("button", { name: "Leave without saving" });
    if (await leave.isVisible()) {
      await leave.click();
    }
    await page.getByRole("link", { name: "New car" }).click();
    await page.getByRole("link", { name: "Use in my budget: New car" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Name", { exact: true })).toHaveValue("New car");
    await expect(dialog.getByLabel("Amount", { exact: true })).toHaveValue("6,000");
    expect(JSON.stringify(await api("/budget-entries"))).toBe(before);
  });

  await step("saving it puts it in the budget", async () => {
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(
      page
        .getByRole("list", { name: "Notifications" })
        .getByText("Saved to your budget and taken out of the plan."),
    ).toBeVisible();
    const entries = await api("/budget-entries");
    save("budget-entries.json", entries);
    expect(JSON.stringify(entries)).toContain("New car");
  });

  await step("only that change has left the plan", async () => {
    await open(page, "/app/plan-a-change");
    await page.getByRole("link", { name: "New car" }).click();
    await expect(page.getByRole("button", { name: "Remove Energy" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove New car" })).toHaveCount(0);
  });
});
