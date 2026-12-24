// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  rentalShareLines,
  rentalShareNotice,
  resolveSelectedTaxYear,
  selectSelfAssessmentPage,
  selectSelfAssessmentSource,
  selfAssessmentEstimates,
  selfAssessmentHeadline,
  selfAssessmentWorkings,
} from "./self-assessment-page.js";
import { calculateUKTax } from "./tax-calculator.js";
import type { TaxCalculationResult, TaxRecord } from "./tax-calculator.js";

/**
 * Each comparison and branch of the Self Assessment page selectors on its edge, by hand
 * (E12 S13 PR 2), so a wrong guard fails a test (Stryker on `self-assessment-page.ts`).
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

const EMPTY = calculateUKTax("2026/27", [], 0, 100);
const result = (over: Partial<TaxCalculationResult>): TaxCalculationResult => ({
  ...EMPTY,
  ...over,
});

const flat = {
  id: "a",
  name: "Flat A",
  type: "Property",
  accountSubtype: "rental",
  ownership: "joint",
  sharePercent: 50,
};
const rent = rec({ id: "rent", source: "rental", category: "rental_income", amount: 1000 });

/** Whether the workings say the property allowance ignores finance costs brought forward. */
const ignores = (propertyAllowanceUsed: number, financeCostsBroughtForward: number) =>
  selfAssessmentWorkings(result({ propertyAllowanceUsed, financeCostsBroughtForward }), null, 0)
    .allowanceIgnoresBroughtForward;

const facts = { employmentType: "employed", annualSalary: 40_000, taxRegion: "ENGLAND" };

/** A source page's comparison for these records. */
const only = (records: Array<TaxRecord>, source: "rental" | "self-employed") =>
  selectSelfAssessmentSource({
    source,
    records,
    accounts: [],
    facts,
    yearParam: null,
    currentTaxYear: "2026/27",
  }).comparison;

describe("years and estimates on their edges", () => {
  it("falls back to the latest year on offer, not another", () => {
    expect(resolveSelectedTaxYear(null, ["2022/23", "2023/24", "2024/25"], "2026/27")).toBe(
      "2024/25",
    );
  });

  it("skips an unsupported year entirely: no missing facts for it", () => {
    const e = selfAssessmentEstimates(
      { employmentType: "employed", annualSalary: 30_000 },
      [],
      ["2019/20"],
    );
    expect(e).toEqual({ results: {}, missing: {}, refused: {} });
  });
});

describe("the headline on its edges", () => {
  it("reads £0 for every figure without an estimate", () => {
    expect(selfAssessmentHeadline(undefined, "2026/27")).toEqual({
      hasIncome: false,
      bill: 0,
      income: 0,
      costs: 0,
      incomeAfterExpenses: null,
      billDue: "2028-01-31",
      paymentsOnAccountDue: false,
      allowances: { trading: false, property: false },
    });
  });

  it("says the allowance ignores brought forward costs only when both are present", () => {
    expect(ignores(1000, 0)).toBe(false);
    expect(ignores(0, 500)).toBe(false);
    expect(ignores(1000, 500)).toBe(true);
  });
});

describe("rental shares on their edges", () => {
  it("names no account with an empty id", () => {
    expect(rentalShareLines([{ ...flat, id: "" }], [rent], "2026/27")).toEqual([]);
  });

  it("names only rental properties for unlinked records, never a mortgage or a saving", () => {
    const loan = { id: "m", name: "Loan", type: "Mortgage", accountSubtype: null };
    const saver = { id: "s", name: "Saver", type: "Saving", accountSubtype: "rental" };
    const home = { id: "h", name: "Home", type: "Property", accountSubtype: "home" };
    expect(rentalShareLines([flat, loan, saver, home], [rent], "2026/27")).toEqual([
      { accountId: "a", name: "Flat A", sharePercent: 50 },
    ]);
  });

  it("names the rental property beside a linked mortgage when one record is unlinked", () => {
    const loan = { id: "m", name: "Loan", type: "Mortgage", accountSubtype: null };
    const linked = rec({
      id: "l",
      source: "rental",
      type: "expense",
      category: "mortgage_interest",
      accountId: "m",
    });
    // A sole mortgage counts at 100%.
    expect(rentalShareLines([flat, loan], [rent, linked], "2026/27")).toEqual([
      { accountId: "a", name: "Flat A", sharePercent: 50 },
      { accountId: "m", name: "Loan", sharePercent: 100 },
    ]);
    expect(rentalShareLines([flat, loan], [linked], "2026/27")).toEqual([
      { accountId: "m", name: "Loan", sharePercent: 100 },
    ]);
  });

  it("reads 'Rental property' for an account with no name", () => {
    const { name: _name, ...nameless } = flat;
    expect(rentalShareLines([nameless], [rent], "2026/27")[0]?.name).toBe("Rental property");
  });

  it("counts only rental records, and a link to an unknown account as unlinked", () => {
    expect(rentalShareNotice([], [rec({ id: "se" })], "2026/27")).toBeNull();
    expect(rentalShareNotice([], [{ ...rent, accountId: "gone" }], "2026/27")).toBe(
      "no-rental-property",
    );
  });
});

describe("the list page on its edges", () => {
  it("lists a record active in an earlier year on offer under that year, not other dates", () => {
    const page = selectSelfAssessmentPage({
      records: [rec({ id: "old", frequency: "one-off", date: "2024-07-01" })],
      accounts: [],
      facts: { employmentType: "employed", annualSalary: 30_000 },
      chosenYear: null,
      currentTaxYear: "2026/27",
    });
    expect(page.recordYears).toEqual(["2024/25", "2026/27"]);
    expect(page.otherDateRecords).toEqual([]);
  });
});

describe("a source page on its edges", () => {
  it("uses the estimate itself when known, with the saved salary, and no missing facts", () => {
    const page = selectSelfAssessmentSource({
      source: "self-employed",
      records: [
        rec({ id: "s", amount: 500 }),
        rec({ id: "r", source: "rental", category: "rental_income", amount: 700 }),
        rec({ id: "o", amount: 900, frequency: "one-off", date: "2025-06-01" }),
      ],
      accounts: [],
      facts,
      yearParam: null,
      currentTaxYear: "2026/27",
    });
    expect(page.estimate?.effectivePayeSalary).toBe(40_000);
    expect(page.missing).toBeNull();
    // One self-employed record in 2026/27: the rental one and the 2025/26 one are left out.
    expect(page.recordCount).toBe(1);
    // £500 x 12 = £6,000 of trading income against the £1,000 trading allowance.
    expect(page.comparison?.value).toMatchObject({
      source: "self-employed",
      recordedExpenses: 0,
    });
    expect(page.comparison?.used).toBe(1000);
  });

  it("compares with only income, or only expenses, recorded", () => {
    expect(only([rent], "rental")?.value.source).toBe("rental");
    expect(
      only(
        [rec({ id: "e", type: "expense", category: "office_costs", amount: 30 })],
        "self-employed",
      )?.value.recordedExpenses,
    ).toBe(360);
  });

  it("has no comparison for savings with records", () => {
    const page = selectSelfAssessmentSource({
      source: "savings",
      records: [rec({ id: "i", source: "savings", category: "savings_interest", amount: 50 })],
      accounts: [],
      facts,
      yearParam: null,
      currentTaxYear: "2026/27",
    });
    expect(page.comparison).toBeNull();
    expect(page.income).toBe(600);
  });

  it("keeps Scottish rates in the fallback ledger in a year that has them", () => {
    // No rental property: £3,000 a month counted in full, £36,000. Self-employed with no trading
    // record, so the estimate is unknown and the ledger has no salary. Scottish bands tax the
    // £23,430 above the allowance differently from the UK bands, so the region shows.
    const big = rec({ id: "b", source: "rental", category: "rental_income", amount: 3000 });
    const page = selectSelfAssessmentSource({
      source: "rental",
      records: [big],
      accounts: [],
      facts: { employmentType: "self-employed", annualSalary: 40_000, taxRegion: "SCOTLAND" },
      yearParam: null,
      currentTaxYear: "2026/27",
    });
    const options = {
      rentalShares: {
        byAccountId: {},
        unlinked: { share: 100, basis: "no-rental-property" as const },
      },
    };
    const scottish = calculateUKTax("2026/27", [big], 0, 100, { ...options, region: "SCOTLAND" });
    const uk = calculateUKTax("2026/27", [big], 0, 100, { ...options, region: "ENGLAND_NI_WALES" });
    expect(scottish.rentalPropertyTaxDueBeforeCredit).not.toBe(uk.rentalPropertyTaxDueBeforeCredit);
    expect(page.ledger).toEqual(scottish);
  });

  it("reads the UK bands for the ledger in a year with no Scottish rates", () => {
    const big = rec({
      id: "b",
      source: "rental",
      category: "rental_income",
      amount: 3000,
      date: "2027-04-06",
    });
    const page = selectSelfAssessmentSource({
      source: "rental",
      records: [big],
      accounts: [],
      facts: { employmentType: "employed", annualSalary: 40_000, taxRegion: "SCOTLAND" },
      yearParam: "2027-28",
      currentTaxYear: "2026/27",
    });
    expect(page.refusalNotice).not.toBeNull();
    expect(page.ledger).toEqual(
      calculateUKTax("2027/28", [big], 0, 100, {
        region: "ENGLAND_NI_WALES",
        rentalShares: { byAccountId: {}, unlinked: { share: 100, basis: "no-rental-property" } },
      }),
    );
  });

  it("leaves a legacy PAYE salary record out of the fallback ledger", () => {
    const legacy = rec({
      id: "p",
      source: "paye",
      category: "paye_salary",
      amount: 30_000,
      frequency: "annual",
    });
    const page = selectSelfAssessmentSource({
      source: "rental",
      records: [rent, legacy],
      accounts: [],
      facts: { employmentType: "employed", annualSalary: null },
      yearParam: null,
      currentTaxYear: "2026/27",
    });
    expect(page.estimate).toBeUndefined();
    // Rent £12,000 only: the £30,000 legacy salary is not counted.
    expect(page.ledger.totalGrossIncome).toBe(12_000);
  });
});

describe("the saved pension method reaches the source page's ledger", () => {
  // 2026/27, no saved salary (unknown estimate, so the ledger is worked out with no salary):
  // 35,000 of bonus and 5,000 logged as employee pension. Class 1 PT 12,570, main rate 8%.
  // Salary sacrifice: Class 1 pay 35,000 - 5,000 = 30,000; 17,430 x 8% = 1,394.40.
  // Net pay: Class 1 pay 35,000; 22,430 x 8% = 1,794.40.
  const records = [
    rec({
      id: "bonus",
      source: "paye",
      category: "paye_bonus",
      amount: 35_000,
      frequency: "annual",
    }),
    rec({
      id: "pension",
      source: "paye",
      type: "expense",
      category: "paye_pension",
      amount: 5000,
      frequency: "annual",
    }),
    rec({ id: "trade", amount: 40_000, frequency: "annual" }),
  ];
  const sourceFor = (isSalarySacrifice: boolean | null) =>
    selectSelfAssessmentSource({
      source: "self-employed",
      records,
      accounts: [],
      facts: { employmentType: "employed", annualSalary: null, isSalarySacrifice },
      yearParam: "2026-27",
      currentTaxYear: "2026/27",
    });

  it("salary sacrifice: 1,394.40", () => {
    const page = sourceFor(true);
    expect(page.estimate).toBeUndefined();
    expect(page.ledger.class1AssumedAtMainRate).toBe(1394.4);
  });

  it("not answered: net pay, 1,794.40", () => {
    expect(sourceFor(null).ledger.class1AssumedAtMainRate).toBe(1794.4);
  });
});
