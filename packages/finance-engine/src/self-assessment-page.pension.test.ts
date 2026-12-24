// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { linkableAccountsFor, linkFits } from "./linked-tax-accounts.js";
import {
  pensionPaymentWithTopUp,
  personalAllowanceTaperNote,
  selectSelfAssessmentPage,
  selectSelfAssessmentSource,
  selfAssessmentIncomeBars,
  selfAssessmentWorkings,
} from "./self-assessment-page.js";
import type { SelfAssessmentPageInput, SelfAssessmentWorkings } from "./self-assessment-page.js";
import type { TaxRecordFields, TaxSource } from "./tax-calculator.js";

/**
 * Pension payments on the Self Assessment pages, 2026/27, England. The bills are the vectors of
 * `tax-calculator.pension-payments.test.ts`; here each is what the pages do with them.
 */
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
const paid = (amount: number) => record("savings", "personal_pension", amount, "expense");
/** A profit of exactly `amount`: 1,000 more of income, and 1,000 of costs. */
const sole = (amount: number) => [
  record("self-employed", "self_employed_income", amount + 1000),
  record("self-employed", "office_costs", 1000, "expense"),
];

const pageOf = (
  records: Array<TaxRecordFields>,
  facts: SelfAssessmentPageInput<TaxRecordFields>["facts"] = {
    employmentType: "self-employed",
    annualSalary: null,
    taxRegion: "ENGLAND",
  },
) =>
  selectSelfAssessmentPage({
    records,
    accounts: [],
    facts,
    chosenYear: "2026/27",
    currentTaxYear: "2026/27",
  });

const workingsOf = (page: ReturnType<typeof pageOf>): SelfAssessmentWorkings => {
  if (!page.workings) {
    throw new Error("the year has an estimate");
  }
  return page.workings;
};
const amounts = (workings: SelfAssessmentWorkings) =>
  Object.fromEntries(workings.rows.map((r) => [r.key, r.amount]));

describe("the workings with a pension payment", () => {
  it("take one relief line off, and every other line stays as it is without the payment", () => {
    const without = amounts(workingsOf(pageOf(sole(110_000))));
    const workings = workingsOf(pageOf([...sole(110_000), paid(8000)]));
    const { pensionRelief, bill, ...lines } = amounts(workings);
    // 10,000 with the top-up. 5,000 of allowance back at 40% is 2,000, and 10,000 moves from
    // 40% to 20%: another 2,000.
    expect(pensionRelief).toBe(-4000);
    const { bill: billWithout, ...linesWithout } = without;
    expect(lines).toEqual(linesWithout);
    expect((billWithout ?? 0) - (bill ?? 0)).toBeCloseTo(4000, 2);
    expect(workings.rows.at(-2)?.key).toBe("pensionRelief");
    // 12,570 less half of the 10,000 above 100,000, then all of it back.
    expect(workings.pension).toMatchObject({
      allowanceWithout: 7570,
      allowanceAfter: 12_570,
      overLimit: false,
      annualAllowance: null,
    });
  });

  it("have no line when nothing is taxed above the basic rate", () => {
    const workings = workingsOf(pageOf([...sole(30_000), paid(2400)]));
    expect(workings.rows.map((r) => r.key)).not.toContain("pensionRelief");
    expect(workings.pension).toMatchObject({ extraRelief: 0, allowanceAfter: null });
  });

  it("have no pension part without a payment", () => {
    const workings = workingsOf(pageOf(sole(60_000)));
    expect(workings.pension).toBeNull();
    expect(workings.repaymentFrom).toBe("mortgageCredit");
  });

  it("say the repayment comes from the pension relief", () => {
    const page = pageOf([record("savings", "savings_interest", 600), paid(8000)], {
      employmentType: "employed",
      annualSalary: 60_000,
      taxRegion: "ENGLAND",
    });
    const workings = workingsOf(page);
    expect(workings.repayment).toBeGreaterThan(0);
    expect(workings.repaymentFrom).toBe("pensionRelief");
  });

  it("say when the payments pass the limit, and the standard annual allowance", () => {
    // 24,000 is 30,000 with the top-up; the profit is 20,000.
    expect(workingsOf(pageOf([...sole(20_000), paid(24_000)])).pension).toMatchObject({
      withTopUp: 30_000,
      relieved: 20_000,
      overLimit: true,
      annualAllowance: null,
    });
    // 60,000 is 75,000 with the top-up, above the 60,000 allowance.
    expect(workingsOf(pageOf([...sole(130_000), paid(60_000)])).pension).toMatchObject({
      towardsAllowance: 75_000,
      annualAllowance: 60_000,
      overLimit: false,
    });
    // 48,000 is exactly 60,000, which is not above it.
    expect(
      workingsOf(pageOf([...sole(130_000), paid(48_000)])).pension?.annualAllowance,
    ).toBeNull();
  });
});

describe("the taper line", () => {
  it("reads the income left after the pension payments", () => {
    expect(personalAllowanceTaperNote(110_000, 10_000)).toEqual({
      kind: "in-band",
      totalIncome: 100_000,
      afterPensionPayments: true,
    });
    expect(personalAllowanceTaperNote(110_000, 10_001)?.kind).toBe("approaching");
    expect(personalAllowanceTaperNote(99_000, 10_000)).toBeNull();
    expect(personalAllowanceTaperNote(130_000, 0)).toBeNull();
    expect(personalAllowanceTaperNote(110_000)).toEqual({ kind: "in-band", totalIncome: 110_000 });
  });

  it("takes the relieved payments off the page's own total", () => {
    const page = pageOf([...sole(110_000), paid(8000)]);
    expect(workingsOf(page).taper?.totalIncome).toBe(100_000);
    if (!page.result) {
      throw new Error("the year has an estimate");
    }
    expect(selfAssessmentWorkings(page.result, null, 110_000).taper).toEqual(
      workingsOf(page).taper,
    );
  });
});

describe("where pension payments are listed", () => {
  const records = [...sole(60_000), paid(8000)];

  it("have a part of their own and are in no income source", () => {
    const page = pageOf(records);
    expect(page.pension).toMatchObject({ paid: 8000, topUp: 2000, withTopUp: 10_000 });
    expect(page.pension?.note?.extraRelief).toBe(1946);
    expect(page.sources).toEqual([
      { source: "self-employed", count: 2, net: 60_000, showTotal: false },
    ]);
    expect(page.recordSources).toEqual(["self-employed", "pension"]);
    expect(page.headline).toMatchObject({ income: 61_000, costs: 1000 });
  });

  it("show what was paid even with no estimate", () => {
    const page = pageOf([paid(8000)]);
    expect(page.result).toBeUndefined();
    expect(page.pension).toEqual({ paid: 8000, topUp: 2000, withTopUp: 10_000, note: null });
    expect(page.sources).toEqual([]);
    expect(pageOf(sole(60_000)).pension).toBeNull();
  });

  it("are not on the savings page", () => {
    const source = selectSelfAssessmentSource({
      source: "savings",
      records: [...records, record("savings", "savings_interest", 500)],
      accounts: [],
      facts: { employmentType: "self-employed", annualSalary: null, taxRegion: "ENGLAND" },
      yearParam: "2026-27",
      currentTaxYear: "2026/27",
    });
    expect(source).toMatchObject({ income: 500, expenses: 0, recordCount: 1 });
  });

  it("add no year to the income chart", () => {
    const facts = { employmentType: "self-employed", annualSalary: null, taxRegion: "ENGLAND" };
    const payment = { ...paid(100), date: "2024-06-06" };
    const income = [
      record("self-employed", "self_employed_income", 9000),
      { ...record("self-employed", "self_employed_income", 8000), date: "2025-06-06" },
    ];
    expect(
      selfAssessmentIncomeBars({ ...facts, accounts: [] }, [...income, payment], "2026/27"),
    ).toEqual(selfAssessmentIncomeBars({ ...facts, accounts: [] }, income, "2026/27"));
  });
});

describe("the account a pension payment is linked to", () => {
  const accounts = [
    { id: "sipp", type: "Pension" },
    { id: "saver", type: "Saving" },
  ];

  it("is a pension account, which no other savings record can use", () => {
    expect(linkableAccountsFor("savings", accounts, "personal_pension").map((a) => a.id)).toEqual([
      "sipp",
    ]);
    expect(linkableAccountsFor("savings", accounts).map((a) => a.id)).toEqual(["saver"]);
    expect(linkFits("savings", "sipp", accounts, "personal_pension")).toBe(true);
    expect(linkFits("savings", "sipp", accounts, "savings_interest")).toBe(false);
  });
});

describe("pensionPaymentWithTopUp", () => {
  it("divides by 0.8, to the penny", () => {
    expect(pensionPaymentWithTopUp(80, "2026/27")).toBe(100);
    expect(pensionPaymentWithTopUp(33.33, "2026/27")).toBe(41.66);
  });
});
