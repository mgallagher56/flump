/**
 * business: switch Business on in Settings, open it from Income and name it, which brings the
 * Personal and business switch. Add a monthly and a yearly cost on Costs, and see the regular costs a year on its Home. Then
 * add a payment you made yourself with a receipt on Payments, open the saved receipt, and mark the
 * payment as paid back. Type a bank balance, see the months it covers and add money in, then add a yearly date, mark it as done and agree the next one.
 * Expects a run started with `up --admin` and a persona in pounds with no business yet.
 * The business is not on the /api allow-list, so the saved state is proved by a reload.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const NAME = `Verify Studio ${Date.now().toString(36)}`;

await journey("business", async (j) => {
  const { page, step, save } = j;
  await openArea(j, "Business", "/app/business");

  const year = page.locator("#business-year");
  const spaces = page.locator("#space-switch");
  const costs = page.getByRole("region", { name: "Active costs", exact: true });
  const payments = page.getByRole("region", { name: "All payments", exact: true });
  const owed = page.getByRole("region", { name: "Owed back to you" });

  await step("switch Business on in Settings: Income lists it, with no switch yet", async () => {
    await open(page, "/app/settings?tab=what-you-use");
    const own = page.locator("#section-switch-business");
    if (!(await own.isChecked())) {
      await own.click();
      // The switch moves at once. Leaving before its save is answered would cut the save short.
      await page.waitForLoadState("networkidle");
    }
    await expect(own).toBeChecked();
    await open(page, "/app/take-home");
    await expect(spaces).toHaveCount(0);
    await page.getByRole("link", { name: "Business", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/business$/);
    await expect(spaces).toHaveCount(0);
  });

  await step("name the business: the switch and its own menu arrive", async () => {
    await page.getByRole("button", { name: "Name your business" }).click();
    const dialog = page.getByRole("dialog", { name: "Name your business" });
    await dialog.getByRole("textbox", { name: "Business name" }).fill(NAME);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: NAME })).toBeVisible();
    await expect(spaces).toHaveText(NAME);
    await expect(page.getByRole("link", { name: "Payments", exact: true }).first()).toBeVisible();
    await expect(page.getByText("No active costs")).toBeVisible();
  });

  const addCost = async (what: string, amount: string, often: string) => {
    await page.getByRole("button", { name: "Add a cost" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add a cost" });
    await dialog.getByRole("textbox", { name: "What is it?" }).fill(what);
    await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill(amount);
    await dialog
      .getByRole("combobox", { name: "How often is it paid?" })
      .selectOption({ label: often });
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(costs).toContainText(what);
  };

  // £20 x 12 + £60 = £300 a year, £25 a month.
  await step("add £20 a month and £60 a year: £300 a year", async () => {
    await open(page, "/app/business/costs");
    await addCost("Hosting", "20", "Every month");
    await addCost("Insurance", "60", "Every year");
    await open(page, "/app/business");
    await expect(year).toContainText("£300.00");
    await expect(year).toContainText("£25.00 a month, from 2 costs");
  });

  await step("add a £20 payment you made, with its receipt", async () => {
    await open(page, "/app/business/payments");
    await page.getByRole("button", { name: "Add a payment" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add a payment" });
    // Choosing the cost fills in what it was for and the amount.
    await dialog
      .getByRole("combobox", { name: "Which cost is it for?" })
      .selectOption({ label: "Hosting" });
    await expect(dialog.getByRole("textbox", { name: "What was it for?" })).toHaveValue("Hosting");
    await dialog.getByRole("radio", { name: "Me", exact: true }).click();
    const receipt = await page.screenshot({ type: "png" });
    await dialog
      .locator('input[type="file"]')
      .first()
      .setInputFiles({ name: "hosting.png", mimeType: "image/png", buffer: receipt });
    await expect(dialog.getByRole("button", { name: /Remove/ })).toBeVisible();
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(payments).toContainText("with a receipt");
    await expect(owed).toContainText("£20.00");
  });

  await step("reload: the payment is saved and its receipt opens", async () => {
    await open(page, "/app/business/payments");
    await payments.getByRole("button", { name: "Hosting" }).click();
    const view = page
      .getByRole("dialog", { name: "Edit payment" })
      .getByRole("link", { name: /^View / });
    const path = (await view.getAttribute("href")) ?? "";
    expect(path).toMatch(/^\/app\/business\/receipts\//);
    const file = await page.request.get(path);
    const body = await file.body();
    save("receipt.json", {
      status: file.status(),
      type: file.headers()["content-type"],
      bytes: body.length,
    });
    expect(file.status()).toBe(200);
    // Photos are saved as JPEG, whatever was chosen: check the file's own first bytes.
    expect(file.headers()["content-type"]).toBe("image/jpeg");
    expect([...body.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    await page.getByRole("button", { name: "Cancel" }).click();
  });

  await step("mark it as paid back: nothing is owed", async () => {
    await owed.getByRole("button", { name: "Mark as paid back" }).click();
    const dialog = page.getByRole("dialog", { name: "Mark as paid back" });
    await expect(dialog).toContainText("£20.00 for 1 payment");
    await dialog.getByRole("button", { name: "Mark as paid back" }).click();
    // The page behind an open dialog has no roles, so "nothing owed" means nothing until it closes.
    await expect(dialog).toHaveCount(0);
    await expect(owed).toHaveCount(0);
    await page.reload();
    await expect(payments).toContainText("paid back");
    await expect(owed).toHaveCount(0);
  });

  const inBank = page.getByRole("region", { name: "In the bank" });
  await step("type £500 in the bank: it covers 20 months of £25", async () => {
    await open(page, "/app/business");
    await inBank.getByRole("button", { name: "Add bank balance" }).click();
    const dialog = page.getByRole("dialog", { name: "Add bank balance" });
    await dialog.getByRole("textbox", { name: "Balance" }).fill("500");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(inBank).toContainText("£500.00");
    await expect(inBank).toContainText("20 months");
  });

  await step("add £250 of sales: this month shows it beside what was paid", async () => {
    await open(page, "/app/business/money-in");
    await page.getByRole("button", { name: "Add money in" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add money in" });
    await dialog.getByRole("textbox", { name: "What was it for?" }).fill("First sales");
    await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill("250");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("region", { name: "All money in" })).toContainText("First sales");
    await expect(page.getByRole("region", { name: "Month by month" })).toContainText(
      "£250.00 in and £20.00 out",
    );
  });

  await step("add a common date, mark it as done and agree the next one", async () => {
    await open(page, "/app/business/dates");
    await page.getByRole("button", { name: "Add Confirmation statement" }).click();
    const form = page.getByRole("dialog", { name: "Add a date" });
    await expect(form.getByRole("textbox", { name: "What is due?" })).toHaveValue(
      "Confirmation statement",
    );
    await form.getByLabel("Date it is due").fill("2099-01-04");
    await form.getByRole("button", { name: "Save", exact: true }).click();
    await expect(form).toHaveCount(0);
    const ahead = page.getByRole("region", { name: "Coming up" });
    await expect(ahead).toContainText("Due 4 Jan 2099, every year");
    await ahead.getByRole("button", { name: "Mark as done: Confirmation statement" }).click();
    const done = page.getByRole("dialog", { name: "Mark as done" });
    await expect(done.getByLabel("Next date it is due")).toHaveValue("2100-01-04");
    await done.getByRole("button", { name: "Mark as done" }).click();
    await expect(done).toHaveCount(0);
    await page.reload();
    await expect(ahead).toContainText("Due 4 Jan 2100, every year. Last done");
  });

  await step("add a person on People, and make the link that lets them in", async () => {
    await open(page, "/app/business/people");
    await page.getByRole("button", { name: "Add a person" }).first().click();
    const form = page.getByRole("dialog", { name: "Add a person" });
    await form.getByRole("textbox", { name: "Name" }).fill("Priya");
    await form.getByRole("button", { name: "Save", exact: true }).click();
    await expect(form).toHaveCount(0);
    await page.reload();
    await page.getByRole("button", { name: /^Invite.*Priya/ }).click();
    const invite = page.getByRole("dialog", { name: "Invite Priya" });
    await invite.getByRole("button", { name: "Make a link" }).click();
    await expect(invite.getByRole("textbox")).toHaveValue(/\/business\/join\/[\w-]{20,}$/);
    await page.keyboard.press("Escape");
    await expect(invite).toHaveCount(0);
    await expect(page.getByText(/link works until/)).toBeVisible();
  });

  await step("a payment can say she made it, and the business owes her for it", async () => {
    await open(page, "/app/business/payments");
    await page.getByRole("button", { name: "Add a payment" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add a payment" });
    await dialog.getByRole("textbox", { name: "What was it for?" }).fill("Train");
    await dialog.getByRole("textbox", { name: "Amount", exact: true }).fill("30");
    await dialog.getByRole("combobox", { name: "Who paid?" }).selectOption({ label: "Priya" });
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: /Mark as paid back.*Priya/ })).toBeVisible();
  });

  await step("the switch goes back to the person's own Home and menu", async () => {
    await spaces.click();
    await page.getByRole("link", { name: /^Personal/ }).click();
    await expect(spaces).toHaveText("Personal");
    await expect(page.getByRole("link", { name: "Costs", exact: true })).toHaveCount(0);
  });

  await step("and to the business again", async () => {
    await spaces.click();
    await page.getByRole("link", { name: new RegExp(`^${NAME}`) }).click();
    await expect(page).toHaveURL(/\/app\/business$/);
    await expect(page.getByRole("heading", { level: 1, name: NAME })).toBeVisible();
  });

  await step("on the smallest phone the switch and its menu stay on the screen", async () => {
    const size = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 640 });
    await spaces.click();
    await expect(page.getByRole("link", { name: /^Personal/ })).toBeInViewport({ ratio: 1 });
    const spare = await page.evaluate(
      () => document.documentElement.clientWidth - document.documentElement.scrollWidth,
    );
    expect(spare).toBe(0);
    await spaces.click();
    if (size) {
      await page.setViewportSize(size);
    }
  });

  await step("switched off in Settings: no switch, and its page links to the others", async () => {
    await open(page, "/app/settings?tab=what-you-use");
    const own = page.locator("#section-switch-business");
    await own.click();
    await expect(own).not.toBeChecked();
    await expect(spaces).toHaveCount(0);
    await open(page, "/app/business");
    const pages = page.getByRole("navigation", { name: "Business pages" });
    await pages.getByRole("link", { name: "Payments" }).click();
    await expect(page).toHaveURL(/\/app\/business\/payments$/);
    await expect(payments).toContainText("paid back");
    await expect(pages.getByRole("link", { name: "Payments" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  await step("the business's costs stay out of the person's own budget", async () => {
    const budget = JSON.stringify(await j.api("/budget-entries"));
    save("budget-entries.json", budget);
    expect(budget).not.toContain("Hosting");
  });
});
