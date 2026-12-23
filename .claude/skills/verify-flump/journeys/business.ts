/**
 * business: on /app/business name a business, add a monthly and a yearly cost, and see the regular
 * costs a year. Then add a payment you made yourself with a receipt, open the saved receipt, and
 * mark the payment as paid back.
 * Expects a run started with `up --admin` and a persona in pounds with no business yet.
 * The business is not on the /api allow-list, so the saved state is proved by a reload.
 */
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const NAME = `Verify Studio ${Date.now().toString(36)}`;

await journey("business", async (j) => {
  const { page, step, save } = j;
  await openArea(j, "Business", "/app/business");

  const year = page.locator("#business-year");
  const costs = page.getByRole("region", { name: "Costs", exact: true });
  const payments = page.getByRole("region", { name: "Payments", exact: true });
  const owed = page.getByRole("region", { name: "Owed back to you" });

  await step("name the business", async () => {
    await open(page, "/app/business");
    await page.getByRole("button", { name: "Name your business" }).click();
    const dialog = page.getByRole("dialog", { name: "Name your business" });
    await dialog.getByRole("textbox", { name: "Business name" }).fill(NAME);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: NAME })).toBeVisible();
    await expect(costs).toContainText("No active costs");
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
    await addCost("Hosting", "20", "Every month");
    await addCost("Insurance", "60", "Every year");
    await expect(year).toContainText("£300.00");
    await expect(year).toContainText("£25.00 a month, from 2 costs");
  });

  await step("add a £20 payment you made, with its receipt", async () => {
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
    await open(page, "/app/business");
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
    await expect(owed).toHaveCount(0);
    await page.reload();
    await expect(payments).toContainText("paid back");
    await expect(owed).toHaveCount(0);
  });

  await step("the business's costs stay out of the person's own budget", async () => {
    const budget = JSON.stringify(await j.api("/budget-entries"));
    save("budget-entries.json", budget);
    expect(budget).not.toContain("Hosting");
  });
});
