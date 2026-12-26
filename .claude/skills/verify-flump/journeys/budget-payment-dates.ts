import { expect, journey, open } from "../scripts/lib.ts";

await journey("budget-payment-dates", async ({ page, step, api, save }) => {
  const left = page.getByRole("group", { name: "Left over", exact: true });
  const card = page.locator("#budget-payments");
  await step("before: 135 left over, no card", async () => {
    await open(page, "/app/budget");
    await expect(left).toContainText("£135");
    await expect(card).toHaveCount(0);
  });
  await step("add a cost with a payment date", async () => {
    await page.getByRole("button", { name: "Edit budget" }).click();
    await page.getByRole("button", { name: "Set payment dates" }).click();
    await page.getByRole("button", { name: "Add to expenses", exact: true }).click();
    await page.locator("#budget-editor-new-name-expenses").fill("Gym");
    await page.locator("#budget-editor-new-amount-expenses").fill("40");
    await page.locator("#budget-editor-new-expenses-payment-day").selectOption("31");
    await page.getByRole("button", { name: "Add to Expenses", exact: true }).click();
    await expect(page.getByLabel("Payment date, Gym")).toHaveValue("31");
  });
  await step("give the mortgage a payment date", async () => {
    await page.getByLabel(/^Payment date, Mortgage/).selectOption("1");
    await expect(page.getByLabel(/^Payment date, Mortgage/)).toHaveValue("1");
    await expect(async () => {
      const rows = (await api("/budget-entries")) as Array<{ paymentDay: number | null }>;
      expect(rows.filter((entry) => entry.paymentDay !== null)).toHaveLength(2);
    }).toPass({ timeout: 15_000 });
  });
  await step("reload: the card in date order, only Gym off what is left", async () => {
    await open(page, "/app/budget");
    await expect(card).toBeVisible();
    await expect(left).toContainText("£95"); // 135 - 40
    const items = card.getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText("1st");
    await expect(items.last()).toContainText("Gym");
    await card.scrollIntoViewIfNeeded();
  });
  await step("saved as sent", async () => {
    const rows = (await api("/budget-entries")) as Array<{ paymentDay: number | null }>;
    const dated = rows.filter((entry) => entry.paymentDay !== null);
    save("rows.json", dated);
    expect(new Set(dated.map((entry) => entry.paymentDay))).toEqual(new Set([1, 31]));
  });
  await step("narrow screen", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/app/budget");
    await expect(async () => {
      await card.scrollIntoViewIfNeeded();
      await expect(card).toBeInViewport();
    }).toPass({ timeout: 15_000 });
  });
  await step("narrow screen, editing", async () => {
    await page.getByRole("button", { name: "Edit budget" }).click();
    await page.getByRole("button", { name: "Set payment dates" }).click();
    await page.getByLabel("Payment date, Gym").scrollIntoViewIfNeeded();
  });
  await step("the quick action says it is for the budget", async () => {
    await page.getByRole("button", { name: "Finish editing" }).first().click();
    await page.getByRole("button", { name: "Quick actions" }).click();
    await expect(page.getByText("Add a budget expense", { exact: true })).toBeVisible();
  });
});
