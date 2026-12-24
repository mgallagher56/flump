/**
 * plan-a-change-having-a-child: work out pay during leave, Child Benefit and childcare in one plan,
 * save it, and see that it names no leave and that the budget is not touched.
 * Expects a run started with `up --admin` and the homeowner persona.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const monthFromNow = (ahead: number) => {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + ahead, 1))
    .toISOString()
    .slice(0, 7);
};

await journey("plan-a-change-having-a-child", async (j) => {
  const { page, step, api } = j;
  await openArea(j, "Budget dates", "/app/budget");
  await openArea(j, "Plan a change", "/app/plan-a-change");
  const before = JSON.stringify(await api("/budget-entries"));

  await step("pay during leave is worked out month by month", async () => {
    await open(page, "/app/plan-a-change/new");
    await page.getByTestId("plan-starter-haveChild").click();
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    await page.getByRole("radio", { name: "Mine", exact: true }).check();
    await page.getByLabel("Which pay is yours?").selectOption({ index: 1 });
    await page.getByLabel("Type of leave").selectOption("maternity");
    await page.locator("#plan-change-mineFrom").selectOption(monthFromNow(5));
    await page.getByLabel("Weeks off").fill("39");
    await expect(page.getByText(/^Unverified estimate\./).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /GOV\.UK/ }).first()).toBeVisible();
  });

  await step("Child Benefit and childcare join the same plan", async () => {
    await page.getByRole("radio", { name: "Yes", exact: true }).check();
    await page.getByLabel("Children this plan adds").fill("1");
    await page.getByLabel(/^Children you already get/).fill("0");
    await page.getByLabel("First month with Child Benefit").selectOption(monthFromNow(6));
    await expect(page.getByTestId("plan-child-benefit")).toContainText(
      /Estimated Child Benefit: £1\d\d\.\d\d a month/,
    );
    await page.getByLabel(/^Childcare each month/).fill("800");
    await page.getByLabel("First month of childcare").selectOption(monthFromNow(15));
    await expect(page.getByTestId("plan-with-plan")).toBeVisible();
    await expect(page.getByRole("note", { name: "Guidance, not advice" })).toHaveCount(1);
  });

  await step("the saved plan keeps amounts only, and the budget is not touched", async () => {
    await page.getByRole("button", { name: "Add to plan" }).click();
    await page.getByTestId("plan-save").click();
    const dialog = page.getByRole("dialog", { name: "Save plan" });
    await dialog.getByLabel("Plan name").fill("Next year");
    await dialog.getByRole("button", { name: "Save plan" }).click();
    await page.waitForURL(/plan-a-change\/[0-9a-f-]{36}$/);
    await page.reload();
    for (const name of ["Child Benefit", "Childcare"]) {
      await expect(page.getByRole("button", { name: `Remove ${name}` }).first()).toBeVisible();
    }
    const rows = page.locator('[data-testid^="plan-change-"]');
    const saved = (await rows.allInnerTexts()).join(" ");
    expect(saved).toContain("Childcare");
    expect(saved).not.toMatch(/maternity|leave|weeks|counted|due/i);
    expect(JSON.stringify(await api("/budget-entries"))).toBe(before);
  });
});
