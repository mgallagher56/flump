// Expects a run started with `up --admin` and the homeowner persona: 218 months left on the
// mortgage, 20 on its fixed rate and the credit card as the last debt paid off.
import { getUkMonth } from "../../../../packages/format/src/ukClock.ts";
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const monthFromNow = (ahead: number) => {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + ahead, 1));
};
const nameOf = (date: Date) => date.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });

await journey("plan-a-change-next-few-years", async (j) => {
  const { page, step, api } = j;
  await openArea(j, "Budget dates", "/app/budget");
  await openArea(j, "Plan a change", "/app/plan-a-change");
  const before = JSON.stringify(await api("/budget-entries"));
  const list = page.locator("#next-few-years");
  const row = (words: string) => list.getByRole("link").filter({ hasText: words });

  await step(
    "the list shows saved dates and estimates, each with its label and no amount",
    async () => {
      await open(page, "/app/plan-a-change");
      const fixed = row("The fixed rate on Residential mortgage ends.");
      await expect(fixed).toContainText(nameOf(monthFromNow(20)));
      await expect(fixed).not.toContainText("Estimate");
      const paidOff = row("Residential mortgage could be paid off.");
      await expect(paidOff).toContainText(String(monthFromNow(218).getUTCFullYear()));
      await expect(paidOff).toContainText("Estimate");
      expect(await list.textContent()).not.toContain("£");
    },
  );

  await step("the last debt's month is the debt-free month on the Debt page", async () => {
    const card = row("Credit card could be paid off.");
    const [month = ""] = await card.locator("span span").first().allInnerTexts();
    const year = await card.locator("xpath=ancestor::ul/preceding-sibling::h3").innerText();
    await card.click();
    await page.waitForURL(/\/app\/debt/);
    await expect(page.locator("main")).toContainText(`${month} ${year}`);
  });

  await step("one plan's changes join only when it is picked, as an illustration", async () => {
    await open(page, "/app/plan-a-change/new?try=pause");
    await page.getByLabel("Which cost?").selectOption({ label: "Eating out" });
    await page.getByLabel("From").selectOption(getUkMonth(monthFromNow(1)));
    await page.getByLabel("Until").selectOption(getUkMonth(monthFromNow(3)));
    await page.getByRole("button", { name: "Add to plan" }).click();
    await page.getByTestId("plan-save").click();
    const dialog = page.getByRole("dialog", { name: "Save plan" });
    await dialog.getByLabel("Plan name").fill("Fewer meals out");
    await dialog.getByRole("button", { name: "Save plan" }).click();
    await page.waitForURL(/plan-a-change\/[0-9a-f-]{36}$/);
    await open(page, "/app/plan-a-change");
    await expect(row("Eating out")).toHaveCount(0);
    await list.getByLabel("Show changes from a plan").selectOption({ label: "Fewer meals out" });
    const paused = row("Eating out is paused in this plan.");
    await expect(paused).toContainText(nameOf(monthFromNow(1)));
    await expect(paused).toContainText("Illustration");
    await expect(row("The pause on Eating out ends in this plan.")).toContainText(
      nameOf(monthFromNow(3)),
    );
    expect(JSON.stringify(await api("/budget-entries"))).toBe(before);
  });

  await step("without Flump Plus one line and a link show, and no date", async () => {
    await openArea(j, "Flump Plus", "/app/plus");
    await open(page, "/app/plan-a-change");
    await expect(list).toContainText("This list is part of Flump Plus.");
    await expect(list.getByRole("link")).toHaveText(["See Flump Plus"]);
    await expect(list.getByLabel("Show changes from a plan")).toHaveCount(0);
  });
});
