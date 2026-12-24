// @vitest-environment node
import { calculateUKTax, selectTaxPot } from "@flump/finance-engine";
import type { TaxRecordFields } from "@flump/finance-engine";
import { businessCostTotals } from "@flump/finance-engine/business-costs";
import { calculateInvoiceTotals, calculateWorkLogAmount } from "@flump/finance-engine/invoicing";
import { describe, expect, it } from "vite-plus/test";
import { formatGbp } from "./pounds";
import {
  EXAMPLE_COMPANY,
  EXAMPLE_HOURS,
  EXAMPLE_INVOICE,
  EXAMPLE_POT_BARS,
  EXAMPLE_RECEIPT,
  EXAMPLE_TAX_POT,
  EXAMPLE_TAX_YEAR,
  EXAMPLE_YEARS,
  hoursInWords,
} from "./selfEmployedExample";

const { taxYear, income, takenOff, left, bill } = EXAMPLE_TAX_YEAR;
const taken = (name: string) => takenOff.find((row) => row.name === name)?.amount;

const record = (type: "income" | "expense", category: string, amount: number): TaxRecordFields => ({
  id: category,
  name: category,
  source: "self-employed",
  type,
  category,
  amount,
  frequency: "one-off",
  date: "2026-06-01",
  endDate: null,
  notes: null,
});

/** The app's own estimate for the example's year: no salary, one income and one cost. */
const estimate = calculateUKTax(
  taxYear,
  [record("income", "self_employed_income", income), record("expense", "other_expenses", 4000)],
  0,
  100,
);

describe("the week and its invoice", () => {
  it("bills the hours in the week at the rate", () => {
    // 6 + 4 + 0 + 7 + 3 = 20, and 20 x 40 = 800.
    expect(EXAMPLE_HOURS.map((day) => day.value)).toEqual([6, 4, 0, 7, 3]);
    expect(EXAMPLE_INVOICE.total).toBe(800);
    const { hours, rate, total } = EXAMPLE_INVOICE;
    expect(EXAMPLE_HOURS.reduce((sum, day) => sum + day.value, 0)).toBe(hours);
    const amount = calculateWorkLogAmount(hours, rate);
    expect(calculateInvoiceTotals([{ hoursWorked: hours, amount }]).total).toBe(total);
  });

  it("marks each day worked with its own hours", () => {
    for (const { value, mark } of EXAMPLE_HOURS) {
      expect(mark).toBe(value > 0 ? hoursInWords(value) : undefined);
    }
  });
});

describe("the tax year agrees with the app's estimate", () => {
  it("Income Tax, National Insurance and the bill", () => {
    // Profit 30,000 - 4,000 = 26,000. Income Tax: (26,000 - 12,570) x 20% = 2,686.
    // Class 4: 13,430 x 6% = 805.80. Bill: 2,686 + 805.80 = 3,491.80.
    expect([taken("Costs"), taken("Income Tax"), taken("National Insurance"), bill]).toEqual([
      4000, 2686, 805.8, 3491.8,
    ]);
    expect(estimate.totalIncomeTaxDue).toBeCloseTo(2686, 6);
    expect(estimate.seClass4NIDue).toBeCloseTo(805.8, 6);
    expect(estimate.netAdditionalTaxToPay).toBeCloseTo(3491.8, 6);
  });

  it("leaves what is left", () => {
    // 30,000 - 4,000 - 2,686 - 805.80 = 22,508.20.
    expect(left).toBe(22_508.2);
    expect(income - takenOff.reduce((sum, row) => sum + row.amount, 0)).toBeCloseTo(left, 6);
  });

  it("is the later of the two years compared", () => {
    expect(EXAMPLE_YEARS.map(({ bars }) => bars.at(-1)?.value)).toEqual([income, taken("Costs")]);
    for (const { value, mark } of EXAMPLE_YEARS.flatMap(({ bars }) => bars)) {
      expect(mark).toBe(formatGbp(value));
    }
  });
});

describe("the tax pot agrees with the app's own", () => {
  const { start, monthly, months, from } = EXAMPLE_TAX_POT;

  it("counts the account, then spreads the rest of the bill to the month it is due", () => {
    const pot = selectTaxPot({
      years: [taxYear],
      estimates: { results: { [taxYear]: estimate }, missing: {}, refused: {} },
      currentTaxYear: taxYear,
      today: `${from}-24`,
      accounts: [{ id: "pot", name: "Tax", type: "Saving", balance: start }],
      accountId: "pot",
    });
    // 3,491.80 is 3,492 to the pound. 3,492 - 892 = 2,600, and 2,600 / 13 = 200.
    expect([EXAMPLE_TAX_POT.bill, monthly, months]).toEqual([3492, 200, 13]);
    expect(pot.monthly).toBe(monthly);
    expect(pot.bills).toMatchObject([
      { bill: EXAMPLE_TAX_POT.bill, counted: start, months, dueDate: "2028-01-31" },
    ]);
    // The line under the picture: HMRC may ask for payments on account for a bill this size.
    expect(pot.bills[0]?.paymentsOnAccount).not.toBeNull();
  });

  it("draws one bar a month from the pot now to the bill", () => {
    expect(EXAMPLE_POT_BARS).toHaveLength(months + 1);
    expect(EXAMPLE_POT_BARS[0]).toEqual({ name: "Dec 2026", value: 892, mark: "£892" });
    expect(EXAMPLE_POT_BARS[1]).toEqual({ name: "Jan 2027", value: 1092, faint: true });
    expect(EXAMPLE_POT_BARS.at(-1)).toEqual({ name: "31 Jan 2028", value: 3492, faint: true });
  });
});

describe("the records and the company add up", () => {
  it("the receipt", () => {
    // 18 + 24.50 = 42.50.
    expect(EXAMPLE_RECEIPT.total).toBe(42.5);
    expect(EXAMPLE_RECEIPT.items.reduce((sum, item) => sum + item.amount, 0)).toBe(42.5);
    expect(EXAMPLE_RECEIPT.date.startsWith(`${EXAMPLE_RECEIPT.shortDate} `)).toBe(true);
  });

  it("the company's regular costs, a month and a year", () => {
    const totals = businessCostTotals(
      EXAMPLE_COMPANY.costs.map(({ name, amount }) => ({
        id: name,
        name,
        amount,
        frequency: "monthly",
        status: "active",
      })),
    );
    // 90 + 42 + 28 = 160, and 160 x 12 = 1,920.
    expect([EXAMPLE_COMPANY.monthly, EXAMPLE_COMPANY.yearly]).toEqual([160, 1920]);
    expect(totals).toMatchObject({ aMonth: 160, aYear: 1920, regular: 3 });
  });
});
