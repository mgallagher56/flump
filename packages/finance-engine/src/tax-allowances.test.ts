import { describe, expect, it } from "vite-plus/test";
import { selectTaxAllowances } from "./tax-allowances.js";
import type {
  IncomeAllowanceKnown,
  IncomeAllowanceUse,
  TaxAllowancesInput,
} from "./tax-allowances.js";
import type { TaxRecordFields } from "./tax-calculator.js";

/** 22 December 2026: nine calendar months, April to December, into the 2026/27 tax year. */
const TODAY = new Date("2026-12-22T12:00:00Z");

const record = (over: Partial<TaxRecordFields>): TaxRecordFields => ({
  id: "r",
  name: "Record",
  type: "income",
  source: "savings",
  category: "savings_interest",
  amount: 0,
  frequency: "one-off",
  date: "2026-06-01",
  endDate: null,
  notes: null,
  ...over,
});
const interest = (amount: number, over: Partial<TaxRecordFields> = {}) =>
  record({ amount, ...over });
const dividends = (amount: number) => record({ amount, category: "dividend_income" });

const allowances = (over: Partial<TaxAllowancesInput> = {}) =>
  selectTaxAllowances({
    accounts: [],
    closedAccounts: [],
    facts: { employmentType: "employed", annualSalary: 30_000 },
    records: [],
    today: TODAY,
    ...over,
  });
const withSalary = (annualSalary: number, records: Array<TaxRecordFields>, taxRegion = "ENGLAND") =>
  allowances({ facts: { employmentType: "employed", annualSalary, taxRegion }, records });

const known = (use: IncomeAllowanceUse): IncomeAllowanceKnown => {
  if (use.status !== "known") {
    throw new Error(`expected a figure, got ${use.status}`);
  }
  return use;
};
/** [the allowance, used, above it] */
const figures = (use: IncomeAllowanceUse) => {
  const { allowance, used, above } = known(use);
  return [allowance, used, above];
};

/**
 * Worked by hand from GOV.UK's 2026/27 rates: Personal Allowance £12,570, basic rate band £37,700,
 * starting rate for savings up to £5,000 (less any other taxable income), Personal Savings
 * Allowance £1,000 basic, £500 higher and £0 additional rate, dividend allowance £500. Cases set by
 * `fable-decider`, 22 December 2026.
 */
describe("the ISA allowance", () => {
  const cash = { id: "c", name: "Cash ISA", type: "Saving", monthlyContribution: 400 };

  it("counts an adult's ISAs, a Lifetime ISA included, and no child's", () => {
    // (400 + 333.33) x 9 = 6,599.97.
    const { isa } = allowances({
      accounts: [
        cash,
        { id: "l", name: "Lifetime ISA", type: "Saving", monthlyContribution: 333.33 },
        {
          id: "j",
          name: "Junior ISA",
          type: "Saving",
          accountSubtype: "junior_isa",
          childMoney: true,
          monthlyContribution: 100,
        },
        {
          id: "k",
          name: "Child's cash ISA",
          type: "Saving",
          childMoney: true,
          monthlyContribution: 50,
        },
      ],
    });
    expect(isa).toMatchObject({ allowance: 20_000, used: 6600, paidIn: 6600 });
    expect(isa.working.kind).toBe("formula");
  });

  it("stops at the allowance and keeps what the saving comes to", () => {
    // 2,500 x 9 = 22,500, over 20,000.
    const { isa } = allowances({ accounts: [{ ...cash, monthlyContribution: 2500 }] });
    expect(isa).toMatchObject({ used: 20_000, paidIn: 22_500 });
  });

  it("is unknown, never £0, with no monthly saving on an adult ISA", () => {
    for (const accounts of [[], [{ ...cash, monthlyContribution: 0 }]]) {
      expect(allowances({ accounts }).isa).toMatchObject({
        used: null,
        paidIn: null,
        closedThisTaxYear: false,
      });
    }
  });

  it("is unknown for the tax year an adult ISA was closed in, and only that one", () => {
    const old = { ...cash, id: "o", monthlyContribution: 0 };
    const closedOn = (day: string) =>
      allowances({ accounts: [cash], closedAccounts: [{ ...old, closedOn: day }] }).isa;
    expect(closedOn("2026-10-14")).toMatchObject({
      used: null,
      paidIn: null,
      closedThisTaxYear: true,
    });
    // 400 x 9 = 3,600 from the open one: the old one was closed the day before 6 April.
    expect(closedOn("2026-04-05")).toMatchObject({ used: 3600, closedThisTaxYear: false });
  });
});

describe("the Personal Savings Allowance", () => {
  it.each([
    // [salary, interest, allowance, used, above]
    // Taxable pay 17,430, over the 5,000 starting rate band: the allowance covers all 600.
    [30_000, 600, 1000, 600, 0],
    // 1,400 - 1,000 = 400.
    [30_000, 1400, 1000, 1000, 400],
    // Taxable pay 47,430 is over 37,700: higher rate. 800 - 500 = 300.
    [60_000, 800, 500, 500, 300],
    // Taxable pay 2,430 leaves 2,570 of the starting rate. 4,000 - 2,570 - 1,000 = 430.
    [15_000, 4000, 1000, 1000, 430],
    // 270 of the Personal Allowance is left. Taxable 124,000 + 600 - 270 = 124,330: 600 - 500.
    [124_000, 600, 500, 500, 100],
  ])("salary £%i, interest £%i", (salary, amount, allowance, used, above) => {
    expect(figures(withSalary(salary, [interest(amount)]).savingsInterest)).toEqual([
      allowance,
      used,
      above,
    ]);
  });

  it("splits the interest to the penny between what covers it", () => {
    expect(known(withSalary(15_000, [interest(4000)]).savingsInterest).parts).toEqual({
      recorded: 4000,
      personalAllowance: 0,
      startingRate: 2570,
      allowance: 1000,
      above: 430,
    });
  });

  it("sets the Personal Allowance against interest where that costs less tax", () => {
    // 49,500 + 900 - 12,570 = 37,830, over 37,700, so £500. Leaving 400 to the Personal
    // Allowance puts 400 of pay in the basic band instead, and nothing is above the £500.
    const use = known(withSalary(49_500, [interest(900)]).savingsInterest);
    expect([use.allowance, use.used, use.above]).toEqual([500, 500, 0]);
    expect(use.parts.personalAllowance).toBe(400);
  });

  it("is £0 of the allowance when the Personal Allowance covers the interest", () => {
    // 12,000 + 300 is under 12,570.
    const use = known(withSalary(12_000, [interest(300)]).savingsInterest);
    expect([use.allowance, use.used, use.above]).toEqual([1000, 0, 0]);
    expect(use.parts).toMatchObject({ recorded: 300, personalAllowance: 300, allowance: 0 });
  });

  it("is £0 for an additional rate taxpayer", () => {
    expect(figures(withSalary(130_000, [interest(800)]).savingsInterest)).toEqual([0, 0, 800]);
  });

  it("follows the UK bands in Scotland", () => {
    // Taxable 32,430 + 900 is a Scottish higher rate income, but under 37,700.
    expect(figures(withSalary(45_000, [interest(900)], "SCOTLAND").savingsInterest)).toEqual([
      1000, 900, 0,
    ]);
  });

  it("rounds what is used down, so the allowance never reads full before it is", () => {
    // 650.40 + 349.35 = 999.75.
    expect(
      figures(withSalary(30_000, [interest(650.4), interest(349.35)]).savingsInterest),
    ).toEqual([1000, 999, 0]);
  });

  it("counts a monthly record to 5 April, months still to come included", () => {
    // December, January, February and March: 4 x 100.
    const monthly = interest(100, { frequency: "monthly", date: "2026-12-01" });
    expect(figures(withSalary(30_000, [monthly]).savingsInterest)).toEqual([1000, 400, 0]);
  });
});

describe("the dividend allowance", () => {
  it.each([
    // The Personal Allowance covers 12,570 - 10,000 = 2,570. 3,000 - 2,570 = 430.
    [10_000, 3000, 430, 0],
    // 2,000 - 500.
    [40_000, 2000, 500, 1500],
    [130_000, 300, 300, 0],
  ])("salary £%i, dividends £%i", (salary, amount, used, above) => {
    expect(figures(withSalary(salary, [dividends(amount)]).dividends)).toEqual([500, used, above]);
  });

  it("comes after interest for the Personal Allowance", () => {
    // 570 left after pay: 300 goes to interest, 270 to dividends. 700 - 270 = 430.
    const { dividends: use } = withSalary(12_000, [interest(300), dividends(700)]);
    expect(known(use).parts).toEqual({
      recorded: 700,
      personalAllowance: 270,
      startingRate: 0,
      allowance: 430,
      above: 0,
    });
  });
});

describe("what cannot be worked out", () => {
  it("has no figure without a record of that kind, whatever else is recorded", () => {
    const rent = record({ source: "rental", category: "rental_income", amount: 9000 });
    const shown = withSalary(30_000, [rent, dividends(100)]);
    expect(shown.savingsInterest).toEqual({ status: "noRecords" });
    expect(shown.dividends.status).toBe("known");
    expect(allowances().dividends).toEqual({ status: "noRecords" });
  });

  it("does not count another tax year's record", () => {
    const { savingsInterest } = withSalary(30_000, [interest(600, { date: "2026-04-05" })]);
    expect(savingsInterest).toEqual({ status: "noRecords" });
  });

  it("names the salary an employee has not saved", () => {
    const { savingsInterest, dividends: other } = allowances({
      facts: { employmentType: "employed", annualSalary: null },
      records: [interest(600)],
    });
    expect(savingsInterest).toEqual({ status: "missing", missing: ["annualSalary"] });
    // Nothing recorded comes first: a salary would not give this row a figure.
    expect(other).toEqual({ status: "noRecords" });
  });

  it("still counts the person's share of a joint rental closed since", () => {
    const flat = {
      id: "flat",
      name: "Flat",
      type: "Property",
      accountSubtype: "rental",
      ownership: "joint",
      sharePercent: 50,
      closedOn: "2026-10-14",
    };
    const rent = record({
      source: "rental",
      category: "rental_income",
      amount: 8000,
      accountId: "flat",
    });
    const shown = allowances({
      closedAccounts: [flat],
      facts: { employmentType: "employed", annualSalary: 45_000 },
      records: [rent, interest(600)],
    });
    // Half of 8,000 is 4,000, so 49,600 in all: basic rate. The full 8,000 would pass 50,270.
    expect(figures(shown.savingsInterest)).toEqual([1000, 600, 0]);
  });

  it("names the income a self-employed person has not recorded", () => {
    const { savingsInterest } = allowances({
      facts: { employmentType: "self-employed", annualSalary: null },
      records: [interest(600)],
    });
    expect(savingsInterest).toEqual({ status: "missing", missing: ["selfEmploymentRecords"] });
  });

  it("gives the engine's refusal for a year whose Scottish rates are not published", () => {
    const { savingsInterest } = allowances({
      facts: { employmentType: "employed", annualSalary: 30_000, taxRegion: "SCOTLAND" },
      records: [interest(600, { date: "2027-06-01" })],
      today: new Date("2027-06-10T12:00:00Z"),
    });
    expect(savingsInterest).toMatchObject({
      status: "refused",
      notice: expect.stringContaining("2027/28"),
    });
  });

  it("says records that were not read are unavailable, and still works out the ISA", () => {
    const shown = allowances({
      records: null,
      accounts: [{ id: "c", name: "Cash ISA", type: "Saving", monthlyContribution: 100 }],
    });
    expect(shown.savingsInterest).toEqual({ status: "unavailable" });
    expect(shown.dividends).toEqual({ status: "unavailable" });
    expect(shown.isa.used).toBe(900);
  });
});

describe("the year's rates", () => {
  it("gives the tax year and the amounts the notes state", () => {
    expect(allowances()).toMatchObject({
      taxYear: "2026/27",
      savingsAllowance: { basic: 1000, higher: 500, noneAbove: 125_140 },
      capitalGainsExemptAmount: 3000,
    });
  });

  it("states the Capital Gains Tax amount for 2027/28 and none for a year it does not hold", () => {
    expect(allowances({ today: new Date("2027-06-10T12:00:00Z") })).toMatchObject({
      taxYear: "2027/28",
      capitalGainsExemptAmount: 3000,
    });
    expect(allowances({ today: new Date("2025-06-10T12:00:00Z") })).toMatchObject({
      taxYear: "2025/26",
      capitalGainsExemptAmount: null,
    });
  });
});
