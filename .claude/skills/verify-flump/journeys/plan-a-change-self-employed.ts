/**
 * plan-a-change-self-employed: work out the tax on new work beside a job that stops, save it, and
 * see that the plan holds only its lines and that the budget is not touched.
 * Expects a run started with `up --admin` and the homeowner persona. The work starts next month, so
 * the first January payment always falls inside the 24 months.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const nextMonth = () => {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1))
    .toISOString()
    .slice(0, 7);
};

await journey("plan-a-change-self-employed", async (j) => {
  const { page, step, api } = j;
  await openArea(j, "Budget dates", "/app/budget");
  await openArea(j, "Plan a change", "/app/plan-a-change");
  const before = JSON.stringify(await api("/budget-entries"));
  const tax = page.getByTestId("plan-self-employed-tax");

  await step("the form starts empty and shows no figure", async () => {
    await open(page, "/app/plan-a-change/new");
    await page.getByTestId("plan-starter-selfEmployed").click();
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
    await expect(tax).toHaveCount(0);
  });

  await step("the tax and the months it leaves are worked out", async () => {
    await page.locator("#plan-change-from").selectOption(nextMonth());
    await page.getByRole("checkbox").first().check();
    await page.getByRole("radio", { name: "The same each month" }).check();
    await page.locator("#plan-change-profit").fill("5000");
    await page.locator("#plan-change-jobFirst").fill("45000");
    await page.locator("#plan-change-jobLater").fill("0");
    await expect(tax).toContainText("Illustration");
    await expect(tax).toContainText("National Insurance");
    await expect(tax).toContainText(/January 20\d\d/);
    await expect(tax).toContainText(/Student loan repayments/);
    await expect(page.getByText(/^Unverified estimate\./).first()).toBeVisible();
    await expect(page.getByTestId("plan-with-plan")).toBeVisible();
    await expect(page.getByRole("note", { name: "Guidance, not advice" })).toHaveCount(1);
  });

  await step("the saved plan keeps its lines only, and the budget is not touched", async () => {
    await page.getByRole("button", { name: "Add to plan" }).click();
    await page.getByTestId("plan-save").click();
    const dialog = page.getByRole("dialog", { name: "Save plan" });
    await dialog.getByLabel("Plan name").fill("New work");
    await dialog.getByRole("button", { name: "Save plan" }).click();
    await page.waitForURL(/plan-a-change\/[0-9a-f-]{36}$/);
    await page.reload();
    for (const name of ["New work", "Self Assessment tax"]) {
      await expect(page.getByRole("button", { name: `Remove ${name}` }).first()).toBeVisible();
    }
    const rows = page.locator('[data-testid^="plan-change-"]');
    const saved = (await rows.allInnerTexts()).join(" ");
    expect(saved).toContain("£5,000");
    expect(saved).not.toMatch(/45,000|set aside|self-employed/i);
    expect(JSON.stringify(await api("/budget-entries"))).toBe(before);
  });
});
