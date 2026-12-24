/**
 * budget-yearly-bills: switch the area on, add a yearly bill, say the month it is paid in from the
 * card, add a cost that happens once, and check the card, "Left over" and what was saved.
 *
 * Expects the homeowner persona (135 left over) on a new run started with `up --admin`. Its
 * figures are for a run in December 2026: change the years and the workings for another month.
 * Run: verify-flump drive budget-yearly-bills <run-id>
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

await journey("budget-yearly-bills", async (j) => {
  const { page, step, api, save } = j;
  const left = page.getByRole("group", { name: "Left over", exact: true });
  const card = page.locator("#budget-yearly-bills");
  await step("before: 135 left over, no Once choice", async () => {
    await open(page, "/app/budget");
    await expect(left).toContainText("£135");
    await expect(card).toHaveCount(0);
    await page.getByRole("button", { name: "Edit budget" }).click();
    await page.getByRole("button", { name: "Add to bills", exact: true }).click();
    const t = await page.locator("#budget-editor-new-frequency-bills").textContent();
    expect(t).not.toContain("Once");
  });
  await openArea(j, "Yearly and one-off bills", "/app/budget");
  await step("add a yearly bill with no month", async () => {
    await expect(async () => {
      await open(page, "/app/budget");
      await page.getByRole("button", { name: "Edit budget" }).click();
      await page.getByRole("button", { name: "Add to bills", exact: true }).click();
      expect(await page.locator("#budget-editor-new-frequency-bills").textContent()).toContain(
        "Once",
      );
    }).toPass({ intervals: [3000], timeout: 75_000 });
    await page.locator("#budget-editor-new-name-bills").fill("Car insurance");
    await page.locator("#budget-editor-new-amount-bills").fill("600");
    await page.locator("#budget-editor-new-frequency-bills").selectOption("annual");
    await page.getByRole("button", { name: "Add to Bills", exact: true }).click();
    await expect(page.getByLabel("Amount for Car insurance")).toBeVisible();
    await page.getByRole("button", { name: "Finish editing" }).first().click();
    await expect(left).toContainText("£85"); // 135 - 50
    await expect(card).toContainText("No month yet");
  });
  await step("press Add months on the card", async () => {
    await card.getByRole("button", { name: /Add months/ }).click();
    await page.locator("[id$='-months-btn']:focus").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.locator("#budget-due-month-3").click();
  });
  await step("save the months", async () => {
    await page.locator("#budget-due-months-save").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
  await step("choose Once for a boiler", async () => {
    await page.getByRole("button", { name: "Add to expenses", exact: true }).click();
    await page.locator("#budget-editor-new-name-expenses").fill("Boiler");
    await page.locator("#budget-editor-new-amount-expenses").fill("2400");
    await page.locator("#budget-editor-new-frequency-expenses").selectOption("once");
    await expect(page.getByRole("dialog")).toBeVisible();
  });
  await step("due August 2027, set aside from January 2027", async () => {
    await page.locator("#budget-one-off-due-month").selectOption("08");
    await page.locator("#budget-one-off-from-month").selectOption("01");
    await expect(page.locator("#budget-one-off-preview")).toContainText(
      "£300 a month counts from January 2027 to August 2027.",
    );
  });
  await step("save the one-off", async () => {
    await page.locator("#budget-one-off-save").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const add = page.getByRole("button", { name: "Add to Expenses", exact: true });
    if (await add.count()) {
      await add.click();
    }
  });
  await step("reload: card and left over", async () => {
    await open(page, "/app/budget");
    await expect(card).toBeVisible();
    await expect(left).toContainText("£85"); // the boiler starts in January
    await expect(card).toContainText("£150"); // by August: 3,000 due - (9 x 50 + 2,400)
    await card.scrollIntoViewIfNeeded();
  });
  await step("saved as sent", async () => {
    const entries = (await api("/budget-entries")) as Array<Record<string, unknown>>;
    const rows = entries.filter((entry) => ["Boiler", "Car insurance"].includes(`${entry.name}`));
    save("rows.json", rows);
    const boiler = rows.find((entry) => entry.name === "Boiler");
    expect(boiler).toMatchObject({
      oneOff: true,
      startMonth: "2027-01",
      endMonth: "2027-08",
      amount: 2400,
      isEssential: false,
    });
    expect(rows.find((entry) => entry.name === "Car insurance")).toMatchObject({ dueMonths: [3] });
  });
  await step("narrow screen", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/app/budget");
    await expect(card).toBeVisible();
  });
});
