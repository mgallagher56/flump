/**
 * self-assessment-pension: add self-employed income, then a payment into the person's own pension
 * from the same menu. See the provider's top-up as the amount is typed, the bill fall by a
 * hand-worked amount, the payment in a group of its own, and all of it again after a reload.
 * Expects the selfemployed persona (Self Assessment on, Wales, no tax records yet).
 * Run: verify-flump seed selfemployed <run-id>, then
 * verify-flump drive self-assessment-pension <run-id>
 */
import { expect, journey, open } from "../scripts/lib.ts";

const SUFFIX = Date.now().toString(36);
const INCOME = `Verify trading ${SUFFIX}`;
const PAYMENT = `Verify SIPP ${SUFFIX}`;

// Worked by hand at 2026/27 rates (Wales uses England's bands). Income 60,000 less the 1,000
// trading allowance: profit 59,000, so 46,430 is taxed. Income Tax 37,700 x 20% + 8,730 x 40% =
// 7,540 + 3,492 = 11,032. Class 4: 37,700 x 6% + 8,730 x 2% = 2,262 + 174.60 = 2,436.60. Bill
// 13,468.60. £8,000 paid is £10,000 with the top-up (8,000 / 0.8), which stretches the 20% band
// over the other 8,730: 8,730 x 20% = 1,746 less, so 11,722.60.
const BILL_BEFORE = "£13,469";
const BILL_AFTER = "£11,723";
const EXTRA_RELIEF = "£1,746";
const now = new Date();
const in2026to27 = now >= new Date("2026-04-06") && now < new Date("2027-04-06");

await journey("self-assessment-pension", async ({ page, step }) => {
  const summary = page.getByRole("region", { name: "Summary" });
  const bill = summary.getByTestId("hero-figure");
  const panel = page.getByRole("region", { name: "Pension payments" });

  await step("add yearly self-employed income of £60,000", async () => {
    await open(page, "/app/self-assessment");
    await page.getByRole("button", { name: "Add income or expense" }).click();
    await page.getByRole("menuitem", { name: "Self-employed income" }).click();
    const dialog = page.getByRole("dialog", { name: "Add income" });
    await dialog.getByRole("textbox", { name: "Name" }).fill(INCOME);
    await dialog.getByRole("textbox", { name: "Amount" }).fill("60000");
    await dialog.getByRole("combobox", { name: "How often" }).selectOption("Yearly");
    await dialog.getByRole("button", { name: "Add income", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(summary).toContainText("£60,000");
    if (in2026to27) {
      await expect(bill).toContainText(BILL_BEFORE);
    }
    await expect(panel).toBeHidden();
  });

  await step("type an £8,000 pension payment: the form says what the provider adds", async () => {
    await page.getByRole("button", { name: "Add income or expense" }).click();
    await page.getByRole("menuitem", { name: "Pension payment you make yourself" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a pension payment" });
    await dialog.getByRole("textbox", { name: "Amount you paid" }).fill("8000");
    await expect(dialog).toContainText(
      "If this payment gets tax relief, your provider adds £2,000, so £10,000 goes into your pension.",
    );
    await dialog.getByRole("combobox", { name: "How often" }).selectOption("Yearly");
    await dialog.getByRole("textbox", { name: "Name" }).fill(PAYMENT);
  });

  const expectRelief = async () => {
    await expect(panel).toContainText("£8,000");
    await expect(panel).toContainText("£2,000");
    await expect(panel).toContainText("£10,000");
    // A pension payment is not a cost, so income after expenses does not change.
    await expect(summary).toContainText("£60,000");
    if (in2026to27) {
      await expect(panel).toContainText(EXTRA_RELIEF);
      await expect(bill).toContainText(BILL_AFTER);
    }
  };

  await step("save it: the bill falls by the extra relief", async () => {
    const dialog = page.getByRole("dialog", { name: "Add a pension payment" });
    await dialog.getByRole("button", { name: "Add payment", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expectRelief();
  });

  await step("the workings show the relief as a line of its own", async () => {
    await page.getByRole("button", { name: "How the estimate is worked out" }).first().click();
    const workings = page.getByRole("dialog", { name: "How the estimate is worked out" });
    await expect(workings).toContainText(
      "You paid £8,000 into your pension and the provider added £2,000 in tax relief.",
    );
    if (in2026to27) {
      await expect(workings).toContainText(EXTRA_RELIEF);
    }
    await page.keyboard.press("Escape");
    await expect(workings).toBeHidden();
  });

  await step("reload: the payment is saved, in a group of its own", async () => {
    await open(page, "/app/self-assessment");
    await expectRelief();
    const group = page.getByTestId("tax-records-pension");
    if (!(await group.isVisible())) {
      await page.getByRole("button", { name: "Records", exact: true }).click();
    }
    await expect(group).toContainText(PAYMENT);
  });
});
