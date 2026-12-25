import { describe, expect, it } from "vite-plus/test";
import {
  calculateUKTax,
  incomeOutsidePaye,
  isNotACostRecord,
  recordedTotalsForTaxYear,
} from "./tax-calculator.js";
import type { TaxRecordFields, TaxSource, UkTaxCalculationOptions } from "./tax-calculator.js";

/**
 * Payments into the person's own pension under relief at source, 2026/27. Rules and sources:
 * docs/audit/plans/decisions/2026-12-24-pension-payments.md. The figures were worked out by an
 * independent fable-decider with its own script on 24 December 2026, not by this engine. Two of them
 * (interest beside profit, and dividends beside a salary) were then worked again by hand, because
 * that script always set the Personal Allowance against pay first.
 *
 * England: Personal Allowance 12,570 (tapered above 100,000), basic rate band 37,700, additional
 * rate above 125,140 of taxable income. Class 4: 6% from 12,570 to 50,270, then 2%.
 */
const YEAR = "2026/27";

const record = (
  source: TaxSource,
  category: string,
  amount: number,
  type: "income" | "expense" = "income",
): TaxRecordFields => ({
  id: `${category}-${amount}`,
  type,
  source,
  category,
  name: category,
  amount,
  frequency: "annual",
  date: "2026-06-06",
  endDate: null,
  notes: null,
  accountId: null,
});

const profit = (amount: number) => record("self-employed", "self_employed_income", amount);
const paid = (amount: number) => record("savings", "personal_pension", amount, "expense");

const taxOn = (
  records: Array<TaxRecordFields>,
  salary = 0,
  options: UkTaxCalculationOptions = {},
) => calculateUKTax(YEAR, records, salary, 100, options);

/** Trading income of 1,000 more, with 1,000 of costs, so the profit is exact and no allowance. */
const sole = (amount: number) => [
  profit(amount + 1000),
  record("self-employed", "office_costs", 1000, "expense"),
];

/** The bill as the lines on the page add up: each tax line, less the extra relief and PAYE. */
const sumOfLines = (r: ReturnType<typeof taxOn>) =>
  r.payeTaxDue +
  r.seTaxDue +
  r.allowanceTaperTaxDue +
  r.seClass4NIDue +
  r.rentalPropertyTaxDueBeforeCredit -
  r.rentalPropertyTaxCredit +
  r.savingsTaxDue +
  r.dividendTaxDue -
  r.pensionPayments.extraRelief -
  r.payeTaxDue;

describe("8,000 paid by a self-employed person (10,000 with the top-up)", () => {
  it.each([
    // Taxable 17,430, all in the basic band: 3,486.00. Raising the limit saves nothing.
    [30_000, 3486, 0, 4531.8],
    // Taxable 47,430: 9,730 was at 40%. Now all of it is at 20%: 9,730 x 20% = 1,946 saved.
    [60_000, 9486, 1946, 11_942.6],
    // Adjusted net income 100,000, so the allowance is 12,570 not 7,570: 5,000 x 40% = 2,000, and
    // 10,000 more in the basic band: 2,000.
    [110_000, 29_432, 4000, 32_888.6],
    // Adjusted net income 120,000: allowance 2,570 not 0. Taxable 127,430: (47,700 at 20%) +
    // (79,730 at 40%) = 41,432. Before: 37,700 at 20%, 87,440 at 40%, 4,860 at 45% = 44,703.
    [130_000, 41_432, 3271, 45_288.6],
    // Both limits go up by 10,000: 10,000 x 25% (45% to 20%) = 2,500. No allowance either way.
    [160_000, 55_703, 2500, 60_159.6],
  ])("profit %i: Income Tax %d, extra relief %d, bill %d", (amount, incomeTax, relief, bill) => {
    const r = taxOn([...sole(amount), paid(8000)]);
    expect(r.pensionPayments).toMatchObject({
      paid: 8000,
      withTopUp: 10_000,
      relieved: 10_000,
    });
    expect(r.totalIncomeTaxDue).toBeCloseTo(incomeTax, 2);
    expect(r.pensionPayments.extraRelief).toBeCloseTo(relief, 2);
    expect(r.netAdditionalTaxToPay).toBeCloseTo(bill, 2);
    expect(sumOfLines(r)).toBeCloseTo(bill, 2);
    // National Insurance is the same with or without the payment.
    expect(r.totalNIDue).toBe(taxOn(sole(amount)).totalNIDue);
  });

  it("shows the allowance after the relief, and keeps the one before it for the workings", () => {
    const r = taxOn([...sole(110_000), paid(8000)]);
    expect(r.personalAllowance).toBe(12_570);
    expect(r.totalTaxableIncome).toBe(97_430);
    expect(r.pensionPayments.allowanceWithout).toBe(7570);
  });

  it("halves the smaller bill for payments on account", () => {
    // 11,942.60 / 2 = 5,971.30.
    expect(taxOn([...sole(60_000), paid(8000)]).payments.july?.amount).toBeCloseTo(5971.3, 2);
  });

  it.each([
    // Scottish higher rate 42%, so 10,000 moved to the 20% band saves 22%: 2,200.
    [60_000, 10_982.05, 2200, 13_438.65],
    // 10,000 from 42% to 20% saves 2,200; the 45% advanced rate starts 10,000 higher and 5,000 of
    // allowance comes back, which saves the other 2,550.
    [110_000, 32_732.05, 4750, 36_188.65],
  ])("in Scotland, profit %i: Income Tax %d, relief %d, bill %d", (amount, tax, relief, bill) => {
    const r = taxOn([...sole(amount), paid(8000)], 0, { region: "SCOTLAND" });
    expect(r.totalIncomeTaxDue).toBeCloseTo(tax, 2);
    expect(r.pensionPayments.extraRelief).toBeCloseTo(relief, 2);
    expect(r.netAdditionalTaxToPay).toBeCloseTo(bill, 2);
  });

  it("raises the Personal Savings Allowance when the raised limit brings income under it", () => {
    // Profit 45,000 and interest 6,000: taxable 38,430 is over 37,700, so the savings allowance was
    // 500. The Personal Allowance went where it saves most (ITA 2007 s.25(2)): 5,500 on interest,
    // leaving 37,930 of profit (7,540 + 230 x 40% = 7,632) and 500 of interest, all covered. The
    // limit is now 47,700: 32,430 x 20% = 6,486, and interest less the 1,000 allowance is 1,000.
    const r = taxOn([...sole(45_000), record("savings", "savings_interest", 6000), paid(8000)]);
    expect(r.personalSavingsAllowance).toBe(1000);
    expect(r.totalIncomeTaxDue).toBeCloseTo(7486, 2);
    expect(r.pensionPayments.extraRelief).toBeCloseTo(146, 2);
    expect(r.netAdditionalTaxToPay).toBeCloseTo(9431.8, 2);
    // The savings line stays as it would be without the payment: 7,632 less 6,486.
    expect(r.savingsTaxDue).toBeCloseTo(1146, 2);
    expect(sumOfLines(r)).toBeCloseTo(9431.8, 2);
  });
});

describe("8,000 paid by an employee", () => {
  it("takes the relief off the bill on other income, and leaves the PAYE tax alone", () => {
    // Salary 60,000 and profit 10,000: taxable 57,430 is 7,540 + 7,892 = 15,432; the relief is
    // 10,000 x 20% = 2,000. PAYE took 11,432.
    const r = taxOn([...sole(10_000), paid(8000)], 60_000);
    expect(r.payeTaxDue).toBeCloseTo(11_432, 2);
    expect(r.totalIncomeTaxDue).toBeCloseTo(13_432, 2);
    expect(r.netAdditionalTaxToPay).toBeCloseTo(2000, 2);
    // 11,432 of 13,432 (85%) was taken at source, so no payments on account; without the payment
    // it was 11,432 of 15,432 (74%).
    expect(r.payments.paymentsOnAccountDue).toBe(false);
    expect(taxOn(sole(10_000), 60_000).payments.paymentsOnAccountDue).toBe(true);
  });

  it("expects PAYE tax back when the relief is more than the bill", () => {
    // Before: 11,432 on the salary, and dividends of 1,000 less 500 at 35.75% = 178.75.
    // After: the limit is 47,700 and the salary's taxable part 47,430, so 270 of the Personal
    // Allowance does more on the dividends (ITA 2007 s.25(2)). Salary 47,700 x 20% = 9,540, and
    // dividends 730 less 500 at 35.75% = 82.23. That is 9,622.23, and PAYE took 11,432.
    const r = taxOn([record("savings", "dividend_income", 1000), paid(8000)], 60_000);
    expect(r.dividendTaxDue).toBeCloseTo(178.75, 2);
    expect(r.pensionPayments.extraRelief).toBeCloseTo(1988.52, 2);
    expect(r.netAdditionalTaxToPay).toBe(0);
    expect(r.estimatedRepayment).toBeCloseTo(1809.77, 2);
  });
});

describe("the limit on relief", () => {
  it("is 3,600 with rent and no earnings", () => {
    // 2,880 paid makes 3,600. Rent is not earnings.
    const r = taxOn([record("rental", "rental_income", 40_000), paid(8000)]);
    expect(r.pensionPayments).toMatchObject({
      withTopUp: 10_000,
      limit: 3600,
      relieved: 3600,
      extraRelief: 0,
    });
  });

  it("is the profit when that is lower than the payments", () => {
    const r = taxOn([...sole(20_000), paid(24_000)]);
    expect(r.pensionPayments).toMatchObject({
      withTopUp: 30_000,
      limit: 20_000,
      relieved: 20_000,
    });
    expect(r.netAdditionalTaxToPay).toBeCloseTo(1931.8, 2);
  });

  it("counts pay, bonuses and taxable benefits, less a net pay pension", () => {
    const records = [
      record("paye", "paye_bonus", 2000),
      record("paye", "paye_benefit", 1000),
      record("paye", "paye_pension", 4000, "expense"),
      paid(80),
    ];
    // 30,000 + 2,000 + 1,000 - 4,000 already relieved under net pay.
    expect(taxOn(records, 30_000).pensionPayments.limit).toBe(29_000);
    // Sacrificed pay is not pay, and uses none of the limit: 33,000 - 4,000 again. The next test
    // has a year where the two methods differ.
    expect(taxOn(records, 30_000, { isSalarySacrifice: true }).pensionPayments.limit).toBe(29_000);
  });

  it("keeps the 3,600 under salary sacrifice, and a net pay pension uses it", () => {
    const records = [record("paye", "paye_pension", 3000, "expense"), paid(8000)];
    expect(taxOn(records, 5000, { isSalarySacrifice: true }).pensionPayments.limit).toBe(3600);
    expect(taxOn(records, 5000).pensionPayments.limit).toBe(2000);
  });
});

describe("the mortgage interest credit beside the relief", () => {
  it("uses the restored allowance for the credit's limit, inside the one relief line", () => {
    // Profit 100,000 and rent 10,000, mortgage interest 10,000: the lines add up to the bill.
    const records = [
      ...sole(100_000),
      record("rental", "rental_income", 10_000),
      record("rental", "mortgage_interest", 10_000, "expense"),
    ];
    const before = taxOn(records);
    const after = taxOn([...records, paid(8000)]);
    expect(after.rentalPropertyTaxCredit).toBe(before.rentalPropertyTaxCredit);
    // Allowance 5,000 x 40% + band 10,000 x 20%.
    expect(after.pensionPayments.extraRelief).toBeCloseTo(4000, 2);
    expect(before.netAdditionalTaxToPay - after.netAdditionalTaxToPay).toBeCloseTo(4000, 2);
    expect(sumOfLines(after)).toBeCloseTo(after.netAdditionalTaxToPay, 2);
  });
});

describe("a pension payment is not a cost", () => {
  it("is in no total of income after expenses", () => {
    const records = [record("savings", "savings_interest", 500), paid(8000)];
    expect(recordedTotalsForTaxYear(records, YEAR)).toEqual({ income: 500, expenses: 0 });
    expect(incomeOutsidePaye(taxOn(records, 20_000))).toEqual({ income: 500, costs: 0 });
    expect(taxOn(records, 20_000).savingsExpenses).toBe(0);
    expect(isNotACostRecord({ source: "savings", category: "personal_pension" })).toBe(true);
    expect(isNotACostRecord({ source: "savings", category: "investment_fees" })).toBe(false);
  });

  it("adds up monthly payments and changes nothing without any", () => {
    const monthly = { ...paid(200), frequency: "monthly" as const, date: "2026-04-06" };
    expect(taxOn([...sole(60_000), monthly]).pensionPayments.paid).toBe(2400);
    const without = taxOn(sole(60_000));
    expect(without.pensionPayments).toMatchObject({ paid: 0, relieved: 0 });
    // Income Tax 7,540 + 9,730 x 40% = 11,432. Class 4 2,262 + 194.60 = 2,456.60.
    expect(without.netAdditionalTaxToPay).toBe(13_888.6);
  });
});
