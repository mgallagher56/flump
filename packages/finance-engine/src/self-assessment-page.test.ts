// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  allowancesUsed,
  availableTaxYears,
  personalAllowanceTaperNote,
  rentalShareLines,
  rentalShareNotice,
  resolveSelectedTaxYear,
  selectSelfAssessmentPage,
  selectSelfAssessmentSource,
  selfAssessmentBillDueDate,
  selfAssessmentEstimates,
  selfAssessmentHeadline,
  selfAssessmentIncomeBars,
  selfAssessmentPaymentPlans,
  selfAssessmentSourceRows,
  selfAssessmentSourceSummary,
  selfAssessmentWorkings,
  taxYearFromParam,
  taxYearToParam,
  uniformRentalShare,
} from "./self-assessment-page.js";
import { calculateUKTax, rentalSharesFromAccounts } from "./tax-calculator.js";
import type { TaxCalculationResult, TaxRecord } from "./tax-calculator.js";

/**
 * By-hand values for each sum the Self Assessment pages moved into the engine (E12 S13 PR 2).
 * 2026/27 rates, England, Wales and Northern Ireland: Personal Allowance £12,570, basic rate 20%,
 * Class 4 6% from £12,570, trading and property allowances £1,000 each, payments on account when
 * the bill is £1,000 or more and no more than 80% of the year's tax is taken at source.
 */

const rec = (over: Partial<TaxRecord>): TaxRecord => ({
  id: "x",
  userId: "u",
  name: "Record",
  source: "self-employed",
  type: "income",
  category: "self_employed_income",
  amount: 100,
  frequency: "monthly",
  date: "2026-04-06",
  endDate: null,
  notes: null,
  receiptFilename: null,
  receiptMimeType: null,
  receiptData: null,
  createdAt: "2026-04-06T00:00:00Z",
  updatedAt: "2026-04-06T00:00:00Z",
  ...over,
});

/** An estimate with no records and no salary (every figure £0 bar the Personal Allowance). */
const EMPTY = calculateUKTax("2026/27", [], 0, 100);
const result = (over: Partial<TaxCalculationResult>): TaxCalculationResult => ({
  ...EMPTY,
  ...over,
});

/** The salary line's amount for an estimate that used `effective` and a page that holds `held`. */
const salaryLine = (effective: number, held: number | null) =>
  selfAssessmentWorkings(result({ effectivePayeSalary: effective }), held, 0).rows[0]?.amount;

/** Each tax line from the PAYE salary's down to the year's tax, and the year's tax to the bill. */
const taxLines = (w: ReturnType<typeof selfAssessmentWorkings>) => {
  const from = w.rows.findIndex((r) => r.key === "salaryTax");
  const to = w.rows.findIndex((r) => r.key === "taxForYear");
  return { lines: w.rows.slice(from, to), rest: w.rows.slice(to) };
};
/** A line's amount as shown, to the pound. */
const pounds = (n: number | null) => Math.round(n ?? Number.NaN);

describe("tax years", () => {
  it("offers the current year and each supported year with records, oldest first", () => {
    // 2019 is before the first supported year (2020/21), so it is left out.
    const records = [
      rec({ date: "2024-07-01", frequency: "one-off" }),
      rec({ date: "2019-05-01", frequency: "one-off" }),
      rec({ date: "2025-04-05", frequency: "one-off" }),
    ];
    expect(availableTaxYears(records, "2026/27")).toEqual(["2024/25", "2026/27"]);
  });

  it("lets the picker open every supported year up to now, and a later year with records", () => {
    const earlier = ["2020/21", "2021/22", "2022/23", "2023/24", "2024/25", "2025/26", "2026/27"];
    const facts = { employmentType: "employed" as const, annualSalary: 30_000 };
    const page = selectSelfAssessmentPage({
      records: [],
      accounts: [],
      facts,
      chosenYear: "2021/22",
      currentTaxYear: "2026/27",
    });
    expect(page.years).toEqual(earlier);
    expect(page.taxYear).toBe("2021/22");
    expect(page.recordYears).toEqual(["2026/27"]);
    expect(page.comparisonYears).toEqual(["2021/22", "2026/27"]);
    const source = selectSelfAssessmentSource({
      source: "rental",
      records: [rec({ source: "rental", frequency: "one-off", date: "2027-05-01" })],
      accounts: [],
      facts,
      yearParam: "2020-21",
      currentTaxYear: "2026/27",
    });
    expect(source.years).toEqual([...earlier, "2027/28"]);
    expect(source.taxYear).toBe("2020/21");
  });

  it("offers every year a monthly record runs on into, up to the current one", () => {
    // From 10 February 2025 with no end: 2024/25, 2025/26 and 2026/27, never 2027/28.
    const open = rec({ date: "2025-02-10" });
    expect(availableTaxYears([open], "2026/27")).toEqual(["2024/25", "2025/26", "2026/27"]);
    // Ended on 30 June 2025: in 2025/26 for April to June, and not after.
    expect(availableTaxYears([{ ...open, endDate: "2025-06-30" }], "2026/27")).toEqual([
      "2024/25",
      "2025/26",
      "2026/27",
    ]);
    // Ended on 31 March 2025, the last month of 2024/25.
    expect(availableTaxYears([{ ...open, endDate: "2025-03-31" }], "2026/27")).toEqual([
      "2024/25",
      "2026/27",
    ]);
    // 3 April 2025 is still 2024/25; 2019 is before the first supported year, 2020/21.
    expect(availableTaxYears([rec({ date: "2025-04-03" })], "2025/26")).toEqual([
      "2024/25",
      "2025/26",
    ]);
    expect(availableTaxYears([rec({ date: "2019-05-01" })], "2022/23")).toEqual([
      "2020/21",
      "2021/22",
      "2022/23",
    ]);
  });

  it("offers one year for a figure given once a year, whatever its end date", () => {
    const yearly = rec({ date: "2024-07-01", frequency: "annual", endDate: "2026-07-01" });
    expect(availableTaxYears([yearly], "2026/27")).toEqual(["2024/25", "2026/27"]);
  });

  it("shows the chosen year on offer, else the current year, else the latest", () => {
    expect(resolveSelectedTaxYear("2024/25", ["2024/25", "2026/27"], "2026/27")).toBe("2024/25");
    expect(resolveSelectedTaxYear("2025/26", ["2024/25", "2026/27"], "2026/27")).toBe("2026/27");
    expect(resolveSelectedTaxYear(null, ["2023/24", "2024/25"], "2026/27")).toBe("2024/25");
    expect(resolveSelectedTaxYear(null, [], "2026/27")).toBe("2026/27");
  });

  it("carries a year in a link as 2026-27 and reads back only a supported year", () => {
    expect(taxYearToParam("2026/27")).toBe("2026-27");
    expect(taxYearFromParam("2026-27")).toBe("2026/27");
    expect(taxYearFromParam("2026/27")).toBeNull();
    expect(taxYearFromParam("2019-20")).toBeNull();
    expect(taxYearFromParam("")).toBeNull();
    expect(taxYearFromParam(null)).toBeNull();
    expect(taxYearFromParam("x2026-27")).toBeNull();
  });
});

describe("the bill due date", () => {
  it("is 31 January after the tax year ends", () => {
    // 2026/27 ends on 5 April 2027; the bill is due on 31 January 2028.
    expect(selfAssessmentBillDueDate("2026/27")).toBe("2028-01-31");
    expect(selfAssessmentBillDueDate("2025/26")).toBe("2027-01-31");
  });
});

describe("payment plans", () => {
  it("gives both plans and expects payments on account for a £3,001 bill with no tax at source", () => {
    // £3,001 bill, £0 at source: £1,000 or more and 0% at source, so payments on account.
    // Half of £3,001 is £1,500.50. January: 3,001 + 1,500.50 = £4,501.50; July: £1,500.50.
    // All at once: the £3,001 bill alone on 31 January 2028 (2026/27 ends 5 April 2027).
    expect(selfAssessmentPaymentPlans(3001, "2026/27", 0)).toEqual({
      expected: "paymentsOnAccount",
      reason: "due",
      threshold: 1000,
      paymentsOnAccount: {
        january: { date: "2028-01-31", amount: 4501.5 },
        july: { date: "2028-07-31", amount: 1500.5 },
      },
      allAtOnce: { january: { date: "2028-01-31", amount: 3001 } },
    });
  });

  it("expects all at once under £1,000, with the rounding to the pound first", () => {
    // £999.40 rounds to £999, under £1,000. Payments on account would be 999 + 499.50 = £1,498.50
    // in January and £499.50 in July; all at once is £999.
    expect(selfAssessmentPaymentPlans(999.4, "2026/27")).toEqual({
      expected: "allAtOnce",
      reason: "bill-under-threshold",
      threshold: 1000,
      paymentsOnAccount: {
        january: { date: "2028-01-31", amount: 1498.5 },
        july: { date: "2028-07-31", amount: 499.5 },
      },
      allAtOnce: { january: { date: "2028-01-31", amount: 999 } },
    });
    // £999.50 rounds to £1,000: exactly the threshold, so payments on account are expected.
    expect(selfAssessmentPaymentPlans(999.5, "2026/27")?.expected).toBe("paymentsOnAccount");
  });

  it("expects all at once when more than 80% of the year's tax is taken at source", () => {
    // £1,000 bill, £4,000 at source: 80% of £5,000 is £4,000, not more, so payments on account.
    expect(selfAssessmentPaymentPlans(1000, "2026/27", 4000)?.expected).toBe("paymentsOnAccount");
    // £4,001 at source: 80% of £5,001 is £4,000.80, and £4,001 is more: all at once.
    expect(selfAssessmentPaymentPlans(1000, "2026/27", 4001)).toMatchObject({
      expected: "allAtOnce",
      reason: "mostly-taken-at-source",
      threshold: 1000,
      // Half of £1,000 is £500: January 1,000 + 500 = £1,500.
      paymentsOnAccount: { january: { amount: 1500 }, july: { amount: 500 } },
      allAtOnce: { january: { amount: 1000 } },
    });
  });

  it("dates 2025/26 a year earlier", () => {
    // 2025/26 ends 5 April 2026: due 31 January 2027, second payment 31 July 2027.
    expect(selfAssessmentPaymentPlans(2000, "2025/26")?.paymentsOnAccount).toEqual({
      january: { date: "2027-01-31", amount: 3000 },
      july: { date: "2027-07-31", amount: 1000 },
    });
  });

  it("has none with no bill, a bill that rounds to £0, or an unsupported year", () => {
    expect(selfAssessmentPaymentPlans(0, "2026/27")).toBeNull();
    expect(selfAssessmentPaymentPlans(0.4, "2026/27")).toBeNull();
    expect(selfAssessmentPaymentPlans(-50, "2026/27")).toBeNull();
    // £0.50 rounds to £1: one pound all at once.
    expect(selfAssessmentPaymentPlans(0.5, "2026/27")?.allAtOnce.january.amount).toBe(1);
    expect(selfAssessmentPaymentPlans(2000, "2019/20")).toBeNull();
  });
});

describe("the Personal Allowance taper line", () => {
  it("is approaching from £90,000, in the band from £100,000 to £125,140, both ends included", () => {
    expect(personalAllowanceTaperNote(89_999)).toBeNull();
    expect(personalAllowanceTaperNote(90_000)).toEqual({
      kind: "approaching",
      totalIncome: 90_000,
    });
    expect(personalAllowanceTaperNote(99_999)?.kind).toBe("approaching");
    expect(personalAllowanceTaperNote(100_000)).toEqual({
      kind: "in-band",
      totalIncome: 100_000,
    });
    // £125,140 = £100,000 + 2 x £12,570, where the allowance is gone.
    expect(personalAllowanceTaperNote(125_140)?.kind).toBe("in-band");
    expect(personalAllowanceTaperNote(125_141)).toBeNull();
  });
});

describe("the headline", () => {
  it("rounds the bill, income and income after expenses as web did", () => {
    // Income 10,000.40 + 2,000 + 100.30 = 12,100.70, shown as £12,101.
    // Costs 1,000.60 + 200 = 1,200.60, rounded first to 1,201; 12,100.70 - 1,201 = 10,899.70,
    // shown as £10,900. Bill £1,234.50 shown as £1,235.
    const r = result({
      seIncomeGross: 10_000.4,
      rentalIncomeGrossShare: 2000,
      savingsInterestGross: 100.3,
      seExpenses: 1000.6,
      rentalExpensesExclInterestShare: 200,
      netAdditionalTaxToPay: 1234.5,
      payments: { ...EMPTY.payments, paymentsOnAccountDue: true },
      propertyAllowanceUsed: 1000,
    });
    expect(selfAssessmentHeadline(r, "2026/27")).toEqual({
      hasIncome: true,
      bill: 1235,
      income: 12_101,
      costs: 1201,
      incomeAfterExpenses: 10_900,
      billDue: "2028-01-31",
      paymentsOnAccountDue: true,
      allowances: { trading: false, property: true },
    });
  });

  it("never shows a bill below £0, and has no after-expenses figure when costs round to £0", () => {
    const r = result({
      seIncomeGross: 500,
      seExpenses: 0.4,
      netAdditionalTaxToPay: -20,
    });
    const h = selfAssessmentHeadline(r, "2026/27");
    expect(h.bill).toBe(0);
    expect(h.incomeAfterExpenses).toBeNull();
    // Costs of 0.50 round to £1: 500 - 1 = £499.
    expect(
      selfAssessmentHeadline(result({ seIncomeGross: 500, seExpenses: 0.5 }), "2026/27"),
    ).toMatchObject({ incomeAfterExpenses: 499 });
  });

  it("has no income without an estimate or with £0 income outside PAYE", () => {
    expect(selfAssessmentHeadline(undefined, "2026/27")).toMatchObject({
      hasIncome: false,
      bill: 0,
      paymentsOnAccountDue: false,
    });
    expect(selfAssessmentHeadline(result({}), "2026/27").hasIncome).toBe(false);
  });

  it("reads which allowances the estimate used", () => {
    expect(allowancesUsed(undefined)).toEqual({
      trading: false,
      property: false,
    });
    expect(
      allowancesUsed(result({ tradingAllowanceUsed: 1000, propertyAllowanceUsed: 600 })),
    ).toEqual({ trading: true, property: true });
  });
});

describe("income sources", () => {
  // £100 a month from 6 April 2026: 12 months, £1,200.
  const monthly = rec({ id: "a" });
  const records = [
    monthly,
    // A £250 expense: 1,200 - 250 = £950.
    rec({
      id: "b",
      type: "expense",
      category: "office_costs",
      amount: 250,
      frequency: "one-off",
    }),
    // Rent of £500 a month: £6,000.
    rec({ id: "c", source: "rental", category: "rental_income", amount: 500 }),
    // In 2025/26 only: left out of 2026/27.
    rec({ id: "d", amount: 900, frequency: "one-off", date: "2025-06-01" }),
  ];

  it("counts a source's records in the year and nets income less expenses", () => {
    expect(selfAssessmentSourceSummary(records, "self-employed", "2026/27")).toEqual({
      count: 2,
      net: 950,
    });
    expect(selfAssessmentSourceSummary(records, "savings", "2026/27")).toEqual({
      count: 0,
      net: 0,
    });
  });

  it("lists sources with records in the page's order, showing totals with two sources outside PAYE", () => {
    expect(selfAssessmentSourceRows(records, "2026/27")).toEqual([
      { source: "self-employed", count: 2, net: 950, showTotal: true },
      { source: "rental", count: 1, net: 6000, showTotal: true },
    ]);
  });

  it("leaves the figure to the strip with one source outside PAYE, and always shows PAYE's", () => {
    const one = [
      monthly,
      rec({
        id: "p",
        source: "paye",
        category: "bonus",
        amount: 3000,
        frequency: "one-off",
      }),
    ];
    expect(selfAssessmentSourceRows(one, "2026/27")).toEqual([
      { source: "self-employed", count: 1, net: 1200, showTotal: false },
      { source: "paye", count: 1, net: 3000, showTotal: true },
    ]);
  });
});

describe("the workings", () => {
  it("lists the lines in order, sums savings and dividends, and negates the Section 24 credit", () => {
    // Savings £120.50 + dividends £300 = £420.50.
    const w = selfAssessmentWorkings(
      result({
        effectivePayeSalary: 30_000,
        savingsInterestGross: 120.5,
        dividendIncomeGross: 300,
        rentalPropertyTaxCredit: 180,
        payeTaxDue: 3486,
        netAdditionalTaxToPay: 50,
      }),
      30_000,
      30_420.5,
    );
    expect(w.rows.map((r) => [r.key, r.amount, r.emphasis])).toEqual([
      ["salary", 30_000, "none"],
      ["selfEmployedProfit", 0, "none"],
      ["rentalProfitShare", 0, "none"],
      ["savingsAndDividends", 420.5, "none"],
      ["totalIncome", 0, "subtotal"],
      // The empty estimate's Personal Allowance, read through unchanged.
      ["personalAllowance", 12_570, "none"],
      ["taxableIncome", 0, "none"],
      ["salaryTax", 3486, "none"],
      ["selfEmployedTax", 0, "none"],
      ["class4", 0, "none"],
      ["rentalTax", 0, "none"],
      ["section24Credit", -180, "none"],
      // The bill £50 plus the PAYE tax £3,486 = £3,536; less the PAYE tax is the bill again.
      ["taxForYear", 3536, "subtotal"],
      ["payeTaken", -3486, "none"],
      ["bill", 50, "total"],
    ]);
    expect(w).toMatchObject({
      repayment: null,
      class4Note: null,
      allowanceIgnoresBroughtForward: false,
      financeCostsCarriedForward: null,
      taper: null,
    });
  });

  it("adds the taper, savings and dividend tax lines only when there is such tax", () => {
    const w = selfAssessmentWorkings(
      result({ allowanceTaperTaxDue: 1, savingsTaxDue: 2, dividendTaxDue: 3 }),
      0,
      0,
    );
    expect(w.rows.map((r) => r.key)).toEqual([
      "salary",
      "selfEmployedProfit",
      "rentalProfitShare",
      "savingsAndDividends",
      "totalIncome",
      "personalAllowance",
      "taxableIncome",
      "selfEmployedTax",
      "allowanceTaperTax",
      "class4",
      "rentalTax",
      "section24Credit",
      "savingsTax",
      "dividendTax",
      "bill",
    ]);
  });

  it("salary, profit and rent: the PAYE tax is shown and taken off, to the pound", () => {
    // By hand, 2026/27 England: salary £74,000; self-employed £14,000 less £1,800 expenses =
    // £12,200 profit; rent £14,000 less £1,964 expenses = £12,036 profit. Total income £98,236,
    // Personal Allowance £12,570 (under £100,000), taxable £85,666.
    // PAYE tax on the salary alone: £74,000 - £12,570 = £61,430 taxable; £37,700 at 20% = £7,540,
    // £23,730 at 40% = £9,492; £17,032.
    // Salary and profit £86,200: £73,630 taxable; £7,540 + £35,930 at 40% (£14,372) = £21,912;
    // less £17,032 = £4,880 on the profit (£12,200 at 40%).
    // Class 4: the profit £12,200 is under the £12,570 lower profits limit, £0.
    // Rent: £12,036 at 40% = £4,814.40; no mortgage interest, so no credit.
    // Year's tax £17,032 + £4,880 + £4,814.40 = £26,726.40; bill £26,726.40 - £17,032 = £9,694.40.
    // To the pound: £9,694 + £17,032 = £26,726 for the year.
    const records = [
      rec({ id: "se", amount: 14_000, frequency: "annual" }),
      rec({
        id: "se-x",
        type: "expense",
        category: "office_costs",
        amount: 1800,
        frequency: "annual",
      }),
      rec({
        id: "r",
        source: "rental",
        category: "rental_income",
        amount: 14_000,
        frequency: "annual",
      }),
      rec({
        id: "r-x",
        source: "rental",
        type: "expense",
        category: "repairs_maintenance",
        amount: 1964,
        frequency: "annual",
      }),
    ];
    const r = calculateUKTax("2026/27", records, 74_000, 100);
    const w = selfAssessmentWorkings(r, 74_000, 98_236);
    expect(w.rows.map((row) => [row.key, row.amount])).toEqual([
      ["salary", 74_000],
      ["selfEmployedProfit", 12_200],
      ["rentalProfitShare", 12_036],
      ["savingsAndDividends", 0],
      ["totalIncome", 98_236],
      ["personalAllowance", 12_570],
      ["taxableIncome", 85_666],
      ["salaryTax", 17_032],
      ["selfEmployedTax", 4880],
      ["class4", 0],
      ["rentalTax", expect.closeTo(4814.4, 6)],
      ["section24Credit", -0],
      ["taxForYear", 26_726],
      ["payeTaken", -17_032],
      ["bill", expect.closeTo(9694.4, 6)],
    ]);
    // On screen, in whole pounds: the tax lines add up to the year's tax, and the year's tax less
    // the PAYE tax is the bill.
    const { lines, rest } = taxLines(w);
    expect(lines.reduce((sum, l) => sum + pounds(l.amount), 0)).toBe(26_726);
    expect(pounds(rest[0]?.amount ?? null) + pounds(rest[1]?.amount ?? null)).toBe(9694);
    expect(pounds(rest[2]?.amount ?? null)).toBe(9694);
  });

  it("the year's tax counts Class 4 National Insurance, as the bill does", () => {
    // By hand, 2026/27 England: salary £30,000; self-employed £21,500 less £1,500 = £20,000 profit.
    // PAYE tax: £30,000 - £12,570 = £17,430 at 20% = £3,486.
    // Salary and profit £50,000: £37,430 at 20% = £7,486; less £3,486 = £4,000 on the profit.
    // Class 4: £20,000 - £12,570 = £7,430 at 6% = £445.80 (under the annual maximum).
    // Year's tax £3,486 + £4,000 + £445.80 = £7,931.80; bill £4,445.80, £4,446 to the pound;
    // £4,446 + £3,486 = £7,932 for the year.
    const records = [
      rec({ id: "se", amount: 21_500, frequency: "annual" }),
      rec({
        id: "se-x",
        type: "expense",
        category: "office_costs",
        amount: 1500,
        frequency: "annual",
      }),
    ];
    const r = calculateUKTax("2026/27", records, 30_000, 100);
    expect(r.class4AnnualMaximumApplied).toBe(false);
    const w = selfAssessmentWorkings(r, 30_000, 50_000);
    const amount = (key: string) => w.rows.find((row) => row.key === key)?.amount;
    expect(amount("salaryTax")).toBe(3486);
    expect(amount("selfEmployedTax")).toBeCloseTo(4000, 6);
    expect(amount("class4")).toBeCloseTo(445.8, 6);
    expect(amount("taxForYear")).toBe(7932);
    expect(amount("payeTaken")).toBe(-3486);
    expect(amount("bill")).toBeCloseTo(4445.8, 6);
    const { lines } = taxLines(w);
    // £3,486 + £4,000 + £446 + £0 + £0 = £7,932.
    expect(lines.reduce((sum, l) => sum + pounds(l.amount), 0)).toBe(7932);
  });

  it("says when the tax lines, each to the pound, miss the year's tax by rounding", () => {
    // Web's every-source case, worked by hand (2026/27 England): salary £60,000, profit £40,800,
    // rent £13,800 with £6,540 mortgage interest, savings £960, dividends £600. Total £116,160,
    // Personal Allowance £12,570 - (£16,160 / 2) = £4,490.
    // Non-savings £114,600 - £4,490 = £110,110: £7,540 + £72,410 at 40% (£28,964) = £36,504.
    // Savings £960 less the £500 allowance, £460 at 40% = £184. Dividends £600 less £500,
    // £100 at 35.75% = £35.75. Section 24 credit 20% of £6,540 = £1,308.
    // Class 4: 6% of £28,230 is £1,693.80; the reg 100 maximum (Case 3, Class 1 £3,016 above
    // £2,262) is £28,230 at 2% = £564.60.
    // The year's tax £36,504 + £184 + £35.75 - £1,308 + £564.60 = £35,980.35, £35,980.
    // The lines as shown: £11,432 + £16,480 + £312 + £565 + £8,280 - £1,308 + £184 + £36 = £35,981.
    const w = selfAssessmentWorkings(
      result({
        effectivePayeSalary: 60_000,
        payeTaxDue: 11_432,
        seTaxDue: 16_480,
        allowanceTaperTaxDue: 312,
        seClass4NIDue: 564.6,
        rentalPropertyTaxDueBeforeCredit: 8280,
        rentalPropertyTaxCredit: 1308,
        savingsTaxDue: 184,
        dividendTaxDue: 35.75,
        totalTaxDue: 35_980.35,
        netAdditionalTaxToPay: 24_548.35,
      }),
      60_000,
      116_160,
    );
    expect(w.rows.find((row) => row.key === "taxForYear")?.amount).toBe(35_980);
    expect(w.rounding).toEqual({ linesTotal: 35_981, shown: 35_980 });
  });

  it("says nothing of rounding when the lines add up, or miss by more than rounding can", () => {
    // £3,486 + £4,000 + £445.80 (£446) = £7,932, the year's tax as shown: no gap.
    expect(
      selfAssessmentWorkings(
        result({
          effectivePayeSalary: 30_000,
          payeTaxDue: 3486,
          seTaxDue: 4000,
          seClass4NIDue: 445.8,
          totalTaxDue: 7931.8,
          netAdditionalTaxToPay: 4445.8,
        }),
        30_000,
        50_000,
      ).rounding,
    ).toBeNull();
    // No PAYE salary: the lines lead to the bill. £100.40 + £200.40 = £300 shown, £300.80 is £301.
    expect(
      selfAssessmentWorkings(
        result({ seTaxDue: 100.4, seClass4NIDue: 200.4, netAdditionalTaxToPay: 300.8 }),
        null,
        0,
      ).rounding,
    ).toEqual({ linesTotal: 300, shown: 301 });
    // £100 of lines against a £500 bill is not rounding: no note blames rounding for it.
    expect(
      selfAssessmentWorkings(result({ seTaxDue: 100, netAdditionalTaxToPay: 500 }), null, 0)
        .rounding,
    ).toBeNull();
  });

  it("has no PAYE lines without a PAYE salary: the tax lines are the bill", () => {
    const w = selfAssessmentWorkings(result({ netAdditionalTaxToPay: 2712 }), null, 0);
    const keys = w.rows.map((r) => r.key);
    expect(keys).not.toContain("salaryTax");
    expect(keys).not.toContain("taxForYear");
    expect(keys).not.toContain("payeTaken");
  });

  it("with a repayment, the year's tax is the PAYE tax less the repayment", () => {
    // PAYE tax £2,000, the year's tax £1,760 after the credit: £240 repaid, a bill of £0.
    const w = selfAssessmentWorkings(
      result({
        effectivePayeSalary: 20_000,
        payeTaxDue: 2000,
        totalTaxDue: 1760,
        netAdditionalTaxToPay: 0,
        estimatedRepayment: 240,
      }),
      20_000,
      20_000,
    );
    const amount = (key: string) => w.rows.find((row) => row.key === key)?.amount;
    expect(amount("taxForYear")).toBe(1760);
    expect(amount("payeTaken")).toBe(-2000);
    expect(amount("bill")).toBe(0);
    expect(w.repayment).toBe(240);
  });

  it("shows the salary as not set only when none is held and the estimate used none", () => {
    expect(salaryLine(0, null)).toBeNull();
    expect(salaryLine(0, 0)).toBe(0);
    expect(salaryLine(25_000, null)).toBe(25_000);
  });

  it("names a repayment, finance costs carried forward and the allowance ignoring those brought forward", () => {
    const w = selfAssessmentWorkings(
      result({
        estimatedRepayment: 240,
        financeCostsCarriedForward: 1800,
        propertyAllowanceUsed: 1000,
        financeCostsBroughtForward: 500,
      }),
      null,
      100_000,
    );
    expect(w).toMatchObject({
      repayment: 240,
      financeCostsCarriedForward: 1800,
      allowanceIgnoresBroughtForward: true,
      taper: { kind: "in-band", totalIncome: 100_000 },
    });
    // Brought forward costs without the allowance: no line.
    expect(
      selfAssessmentWorkings(result({ financeCostsBroughtForward: 500 }), null, 0)
        .allowanceIgnoresBroughtForward,
    ).toBe(false);
  });
});

describe("rental shares", () => {
  const flatA = {
    id: "a",
    name: "Flat A",
    type: "Property",
    accountSubtype: "rental",
    ownership: "joint",
    sharePercent: 50,
  };
  const flatB = {
    id: "b",
    name: " ",
    type: "Property",
    accountSubtype: "rental",
    ownership: "joint",
    sharePercent: 25,
  };
  const unlinked = rec({
    id: "u",
    source: "rental",
    category: "rental_income",
    amount: 1000,
  });
  const linkedB = rec({
    id: "l",
    source: "rental",
    category: "rental_income",
    amount: 400,
    accountId: "b",
  });

  it("shares differ: an unlinked record counts in full beside a linked one", () => {
    expect(rentalShareNotice([flatA, flatB], [unlinked, linkedB], "2026/27")).toBe("shares-differ");
    // Only the linked property is named; a blank name reads "Rental property".
    expect(rentalShareLines([flatA, flatB], [unlinked, linkedB], "2026/27")).toEqual([
      { accountId: "b", name: "Rental property", sharePercent: 25 },
    ]);
    expect(uniformRentalShare([flatA, flatB], [unlinked, linkedB], "2026/27")).toBeNull();
    // The estimate: £1,000 x 12 = £12,000 in full, plus £400 x 12 x 25% = £1,200: £13,200.
    const page = selectSelfAssessmentPage({
      records: [unlinked, linkedB],
      accounts: [flatA, flatB],
      facts: {
        employmentType: "employed",
        annualSalary: 30_000,
        taxRegion: "ENGLAND",
      },
      chosenYear: null,
      currentTaxYear: "2026/27",
    });
    expect(page.result?.rentalIncomeGrossShare).toBe(13_200);
    expect(page.shareNotice).toBe("shares-differ");
    expect(page.shareNotices[page.taxYear]).toBe("shares-differ");
  });

  it("no rental property: counted in full, no lines", () => {
    expect(rentalShareNotice([], [unlinked], "2026/27")).toBe("no-rental-property");
    expect(rentalShareLines([], [unlinked], "2026/27")).toEqual([]);
    expect(uniformRentalShare([], [unlinked], "2026/27")).toBe(100);
  });

  it("one rental property: its share applies, no notice, its line", () => {
    expect(rentalShareNotice([flatA], [unlinked], "2026/27")).toBeNull();
    expect(rentalShareLines([flatA], [unlinked], "2026/27")).toEqual([
      { accountId: "a", name: "Flat A", sharePercent: 50 },
    ]);
    expect(uniformRentalShare([flatA], [unlinked], "2026/27")).toBe(50);
  });

  it("every record linked, or none in the year: no notice", () => {
    expect(rentalShareNotice([flatA, flatB], [linkedB], "2026/27")).toBeNull();
    expect(rentalShareNotice([], [unlinked], "2024/25")).toBeNull();
    expect(uniformRentalShare([flatA, flatB], [], "2026/27")).toBeNull();
  });
});

describe("each year's estimate", () => {
  it("works out known years, names missing facts and keeps refused years apart", () => {
    const records = [rec({ amount: 1000 }), rec({ id: "y", amount: 1000, date: "2027-04-06" })];
    const scot = selfAssessmentEstimates(
      {
        employmentType: "employed",
        annualSalary: 30_000,
        taxRegion: "SCOTLAND",
      },
      records,
      ["2019/20", "2026/27", "2027/28"],
    );
    expect(Object.keys(scot.results)).toEqual(["2026/27"]);
    expect(scot.refused["2027/28"]).toBe(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    const noSalary = selfAssessmentEstimates(
      { employmentType: "employed", annualSalary: null },
      records,
      ["2026/27"],
    );
    expect(noSalary).toEqual({
      results: {},
      missing: { "2026/27": ["annualSalary"] },
      refused: {},
    });
  });
});

describe("the list page", () => {
  it("a self-employed person with £2,000 a month of trading income", () => {
    // Income £24,000 with no expenses: the £1,000 trading allowance, profit £23,000.
    // Income Tax (23,000 - 12,570) x 20% = £2,086; Class 4 10,430 x 6% = £625.80.
    // Bill £2,711.80, shown as £2,712. Payments on account: half of £2,712 = £1,356.
    // January 2,712 + 1,356 = £4,068 on 31 January 2028; July £1,356 on 31 July 2028.
    const page = selectSelfAssessmentPage({
      records: [rec({ amount: 2000 }), rec({ id: "o", frequency: "one-off", date: "2018-05-01" })],
      accounts: [],
      facts: {
        employmentType: "self-employed",
        annualSalary: 0,
        taxRegion: "ENGLAND",
      },
      chosenYear: "2026/27",
      currentTaxYear: "2026/27",
    });
    expect(page.recordYears).toEqual(["2026/27"]);
    expect(page.headline).toEqual({
      hasIncome: true,
      bill: 2712,
      income: 24_000,
      costs: 0,
      incomeAfterExpenses: null,
      billDue: "2028-01-31",
      paymentsOnAccountDue: true,
      allowances: { trading: true, property: false },
    });
    // A £2,712 bill: half is £1,356, so 2,712 + 1,356 = £4,068 in January.
    expect(page.payments).toEqual({
      expected: "paymentsOnAccount",
      reason: "due",
      threshold: 1000,
      paymentsOnAccount: {
        january: { date: "2028-01-31", amount: 4068 },
        july: { date: "2028-07-31", amount: 1356 },
      },
      allAtOnce: { january: { date: "2028-01-31", amount: 2712 } },
    });
    expect(page.workings?.rows.find((r) => r.key === "class4")?.amount).toBeCloseTo(625.8, 2);
    expect(page.sources).toEqual([
      { source: "self-employed", count: 1, net: 24_000, showTotal: false },
    ]);
    expect(page.hasRecordsInYear).toBe(true);
    expect(page.recordSources).toEqual(["self-employed"]);
    // The 2018 record counts towards no year on offer.
    expect(page.otherDateRecords.map((r) => r.id)).toEqual(["o"]);
  });

  it("names the taper from the salary held when the estimate's total income is £0", () => {
    // Self-employed, salary 0, a £600 one-off: under the trading allowance, so total income £0
    // and the line falls back to the salary held (0): no taper line.
    const page = selectSelfAssessmentPage({
      records: [rec({ amount: 600, frequency: "one-off" })],
      accounts: [],
      facts: { employmentType: "self-employed", annualSalary: 0 },
      chosenYear: null,
      currentTaxYear: "2026/27",
    });
    expect(page.result?.totalGrossIncome).toBe(0);
    expect(page.workingsTotalIncome).toBe(0);
    expect(page.workings?.taper).toBeNull();
    expect(page.payments).toBeNull();
    expect(page.missing).toBeNull();
    expect(page.refusalNotice).toBeNull();
  });

  it("falls back to the salary held for the taper line when the estimate's total income is £0", () => {
    // Self-employed with a saved salary of £95,000, which is not PAYE pay, and a £600 one-off
    // under the trading allowance: total income £0, so the line reads £95,000: approaching.
    const page = selectSelfAssessmentPage({
      records: [rec({ amount: 600, frequency: "one-off" })],
      accounts: [],
      facts: { employmentType: "self-employed", annualSalary: 95_000 },
      chosenYear: null,
      currentTaxYear: "2026/27",
    });
    expect(page.result?.totalGrossIncome).toBe(0);
    expect(page.workingsTotalIncome).toBe(95_000);
    expect(page.workings?.taper).toEqual({
      kind: "approaching",
      totalIncome: 95_000,
    });
  });

  it("has no workings or payments without an estimate", () => {
    const page = selectSelfAssessmentPage({
      records: [rec({})],
      accounts: [],
      facts: { employmentType: "employed", annualSalary: null },
      chosenYear: null,
      currentTaxYear: "2026/27",
    });
    expect(page.result).toBeUndefined();
    expect(page.missing).toEqual(["annualSalary"]);
    expect(page.workings).toBeNull();
    expect(page.payments).toBeNull();
    expect(page.headline.hasIncome).toBe(false);
    // No estimate and no salary held: 0.
    expect(page.workingsTotalIncome).toBe(0);
  });
});

const once = (id: string, date: string, amount: number) =>
  rec({ id, date, amount, frequency: "one-off" });

describe("income by tax year", () => {
  const facts = {
    employmentType: "self-employed",
    annualSalary: 0,
    taxRegion: "ENGLAND",
    accounts: [],
  } as const;

  it("draws the years a monthly record runs through, though it is dated in only one", () => {
    // £1,000 from 6 April 2024 is 12 months in each year; the sale adds £500 in 2025/26.
    expect(
      selfAssessmentIncomeBars(
        facts,
        [rec({ amount: 1000, date: "2024-04-06" }), once("s", "2025-07-01", 500)],
        "2026/27",
      ),
    ).toEqual([
      { id: "2024/25", value: 12_000, isCurrent: false },
      { id: "2025/26", value: 12_500, isCurrent: false },
      { id: "2026/27", value: 12_000, isCurrent: true },
    ]);
  });

  it("leaves out salary records and a year that has not started", () => {
    const records = [
      once("a", "2024-07-01", 100),
      once("b", "2025-07-01", 200),
      once("c", "2027-07-01", 300),
      { ...once("p", "2026-07-01", 400), source: "paye" as const },
    ];
    expect(selfAssessmentIncomeBars(facts, records, "2026/27")).toEqual([]);
  });

  it("has no figure while the estimate is missing a fact", () => {
    const records = [rec({ amount: 1000, date: "2024-04-06" })];
    expect(
      selfAssessmentIncomeBars(
        { ...facts, employmentType: "employed", annualSalary: null },
        records,
        "2026/27",
      ),
    ).toEqual([]);
  });
});

describe("a source page", () => {
  const flat = {
    id: "f",
    name: "Flat",
    type: "Property",
    accountSubtype: "rental",
    ownership: "joint",
    sharePercent: 50,
  };
  const rent = [
    // £1,000 a month: £12,000; £300 a month interest: £3,600; £50 a month costs: £600.
    rec({ id: "r", source: "rental", category: "rental_income", amount: 1000 }),
    rec({
      id: "i",
      source: "rental",
      type: "expense",
      category: "mortgage_interest",
      amount: 300,
    }),
    rec({
      id: "c",
      source: "rental",
      type: "expense",
      category: "rent_rates_insurance",
      amount: 50,
    }),
  ];

  it("totals the source's income and expenses for the year from its param", () => {
    const page = selectSelfAssessmentSource({
      source: "rental",
      records: rent,
      accounts: [flat],
      facts: {
        employmentType: "employed",
        annualSalary: 40_000,
        taxRegion: "ENGLAND",
      },
      yearParam: "2026-27",
      currentTaxYear: "2026/27",
    });
    // Expenses 3,600 + 600 = £4,200, the whole property.
    expect([page.taxYear, page.income, page.expenses, page.recordCount]).toEqual([
      "2026/27",
      12_000,
      4200,
      3,
    ]);
    // The comparison reads the person's 50% share: costs £600 x 50% = £300, interest £1,800.
    expect(page.comparison?.value.recordedExpenses).toBe(300);
    expect(page.estimate).toBeDefined();
    expect(page.comparison?.used).toBe(page.estimate?.propertyAllowanceUsed);
    expect(page.rentalShare).toBe(50);
    expect(page.shareNotice).toBeNull();
  });

  it("works the fallback ledger out with no salary and the saved region when the estimate is unknown", () => {
    // Self-employed with rent but no trading record: unknown, so the ledger has no salary.
    const accounts = [flat];
    const page = selectSelfAssessmentSource({
      source: "rental",
      records: rent,
      accounts,
      facts: {
        employmentType: "self-employed",
        annualSalary: 40_000,
        taxRegion: "SCOTLAND",
      },
      yearParam: null,
      currentTaxYear: "2026/27",
    });
    expect(page.estimate).toBeUndefined();
    expect(page.missing).toEqual(["selfEmploymentRecords"]);
    expect(page.comparison?.used).toBeNull();
    // Rent £12,000 at 50%: £6,000.
    expect(page.ledger.rentalIncomeGrossShare).toBe(6000);
    expect(page.ledger).toEqual(
      calculateUKTax("2026/27", rent, 0, 100, {
        region: "SCOTLAND",
        rentalShares: rentalSharesFromAccounts(accounts),
      }),
    );
  });

  it("reads totals under the other UK bands in a year with no Scottish rates", () => {
    const later = rent.map((r) => ({ ...r, date: "2027-04-06" }));
    const page = selectSelfAssessmentSource({
      source: "rental",
      records: later,
      accounts: [flat],
      facts: {
        employmentType: "employed",
        annualSalary: 40_000,
        taxRegion: "SCOTLAND",
      },
      yearParam: "2027-28",
      currentTaxYear: "2026/27",
    });
    expect(page.taxYear).toBe("2027/28");
    expect(page.refusalNotice).toBe(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    expect(page.estimate).toBeUndefined();
    expect(page.ledger.rentalIncomeGrossShare).toBe(6000);
    expect(page.comparison?.value.recordedExpenses).toBe(300);
  });

  it("has no comparison for savings or a source with nothing recorded, and no notice off rental", () => {
    const base = {
      records: rent,
      accounts: [],
      facts: { employmentType: "employed", annualSalary: 40_000 },
      yearParam: null,
      currentTaxYear: "2026/27",
    };
    expect(selectSelfAssessmentSource({ ...base, source: "savings" }).comparison).toBeNull();
    expect(selectSelfAssessmentSource({ ...base, source: "self-employed" }).comparison).toBeNull();
    expect(selectSelfAssessmentSource({ ...base, source: "self-employed" }).shareNotice).toBeNull();
    expect(selectSelfAssessmentSource({ ...base, source: "rental" }).shareNotice).toBe(
      "no-rental-property",
    );
  });
});
