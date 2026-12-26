import { randomUUID } from "node:crypto";
import { connectAiApp, rowsOf, textOf } from "../../../../apps/e2e/support/mcp.ts";
import { expect, journey, open, openArea } from "../scripts/lib.ts";

const NAME = `Verify Studio ${Date.now().toString(36)}`;

await journey("business-through-ai", async (j) => {
  const { page, step, save } = j;
  await openArea(j, "Business", "/app/business");
  await openArea(j, "Connect AI", "/app/settings?tab=connect-ai");

  await step("switch Business on and name it", async () => {
    await open(page, "/app/settings?tab=what-you-use");
    const own = page.locator("#section-switch-business");
    if (!(await own.isChecked())) {
      await own.click();
    }
    await expect(own).toBeChecked();
    await open(page, "/app/business");
    await page.getByRole("button", { name: "Name your business" }).click();
    const dialog = page.getByRole("dialog", { name: "Name your business" });
    await dialog.getByRole("textbox", { name: "Business name" }).fill(NAME);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: NAME })).toBeVisible();
  });

  const call = await connectAiApp();

  await step("the connector cannot read the business until it is shared", async () => {
    await expect(call("list_business")).rejects.toThrow();
    await open(page, "/app/settings?tab=connect-ai");
    await page.getByRole("button", { name: "Choose what AI can use" }).click();
    const own = page.getByRole("dialog").getByRole("switch", { name: "Business", exact: true });
    await expect(own).not.toBeChecked();
    await own.click();
    await expect(own).toBeChecked();
  });

  let batchId = "";
  await step("an AI app proposes a cost and a payment for it", async () => {
    await expect(async () => {
      expect(await call("list_business")).toMatchObject({ businessName: NAME, costCount: 0 });
    }).toPass({ timeout: 10_000 });
    const staged = await call("stage_changes", {
      idempotencyKey: `verify-${randomUUID()}`,
      changes: [
        {
          ref: "fee",
          kind: "business_cost",
          action: "add",
          fields: {
            name: "Harbour hosting",
            paidTo: "Harbour Ltd",
            amount: 79,
            frequency: "yearly",
          },
        },
        {
          ref: "paid",
          kind: "business_payment",
          action: "add",
          fields: {
            costId: "fee",
            name: "Harbour hosting",
            amount: 79,
            paidOn: "2026-12-03",
            paidBy: "owner",
          },
        },
      ],
    });
    save("staged.json", staged);
    expect(staged).toMatchObject({ status: "staged", changeErrors: [] });
    batchId = textOf(staged, "batchId");
    expect(await call("list_business")).toMatchObject({ costCount: 0, paymentCount: 0 });
  });

  await step("the review shows both", async () => {
    await open(page, `/app/imports/${batchId}`);
    await expect(page.getByRole("main")).toContainText("Harbour hosting");
  });

  await step("save them", async () => {
    await page.getByTestId("import-commit").click();
    await expect(page.getByTestId("import-undo")).toBeVisible();
  });

  await step("Costs lists the cost", async () => {
    await open(page, "/app/business/costs");
    await expect(page.getByRole("region", { name: "Active costs", exact: true })).toContainText(
      "Harbour hosting",
    );
  });

  await step("Payments lists the payment, owed back to its owner", async () => {
    await open(page, "/app/business/payments");
    await expect(page.getByRole("region", { name: "Owed back to you" })).toContainText("£79");
  });

  await step("the connector reads them back; undo takes both away", async () => {
    const read = await call("list_business");
    save("list-business.json", read);
    expect(rowsOf(read, "costs")).toMatchObject([{ name: "Harbour hosting", amountGbp: 79 }]);
    expect(rowsOf(read, "payments")).toMatchObject([
      { name: "Harbour hosting", paidBy: "owner", costId: rowsOf(read, "costs")[0]?.id },
    ]);
    await open(page, `/app/imports/${batchId}`);
    await page.getByTestId("import-undo").click();
    await page.getByRole("alertdialog").getByRole("button", { name: /^Undo/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: /undone/ })).toBeVisible();
    expect(await call("list_business")).toMatchObject({ costCount: 0, paymentCount: 0 });
  });
});
