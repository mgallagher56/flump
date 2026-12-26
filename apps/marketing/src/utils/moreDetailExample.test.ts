// @vitest-environment node
import {
  applyAccountShare,
  calculateRetirementPlan,
  calculateUKTax,
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
  simulateMortgageOverpayment,
} from "@flump/finance-engine";
import type { TaxRecordFields } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  EXAMPLE_JOINT,
  EXAMPLE_LATEST_TAX_YEAR,
  EXAMPLE_OVERPAYMENT,
  EXAMPLE_RETIREMENT,
  EXAMPLE_TAX_BARS,
} from "./moreDetailExample";
import { EXAMPLE_TAX_YEAR } from "./selfEmployedExample";

const record = (type: "income" | "expense", amount: number, year: string): TaxRecordFields => ({
  id: type,
  name: type,
  source: "self-employed",
  type,
  category: type === "income" ? "self_employed_income" : "other_expenses",
  amount,
  frequency: "one-off",
  date: `${year.slice(0, 4)}-06-01`,
  endDate: null,
  notes: null,
});

const monthAfter = (months: number) =>
  new Date(Date.UTC(2026, 10 + months, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

describe("Income by tax year", () => {
  it("cuts each year into its costs, the app's own bill and the rest", () => {
    // 2024/25: profit 22,000 - 2,400 = 19,600; (19,600 - 12,570) x 26% = 1,827.80.
    // 2025/26: profit 26,000 - 3,100 = 22,900; (22,900 - 12,570) x 26% = 2,685.80.
    // 2026/27: profit 30,000 - 4,000 = 26,000; (26,000 - 12,570) x 26% = 3,491.80.
    // 26% is 20% Income Tax and 6% Class 4 National Insurance.
    expect(EXAMPLE_TAX_BARS.map(({ parts }) => parts?.map(({ value }) => value))).toEqual([
      [2400, 1828, 17_772],
      [3100, 2686, 20_214],
      [4000, 3492, 22_508],
    ]);
    for (const { name, value, parts = [] } of EXAMPLE_TAX_BARS) {
      const costs = parts[0]?.value ?? 0;
      const records = [record("income", value, name), record("expense", costs, name)];
      const bill = calculateUKTax(name, records, 0, 100).netAdditionalTaxToPay;
      expect(Math.round(bill), name).toBe(parts[1]?.value);
      expect(
        parts.reduce((sum, part) => sum + part.value, 0),
        name,
      ).toBe(value);
    }
  });

  it("ends on the year the Working for yourself page shows", () => {
    const { taxYear, income, bill } = EXAMPLE_TAX_YEAR;
    expect(EXAMPLE_LATEST_TAX_YEAR).toMatchObject({
      name: taxYear,
      income,
      costs: 4000,
      bill: Math.round(bill),
    });
  });
});

describe("Yearly income from 67", () => {
  it("is what the app estimates for the example household's pension, at its middle growth", () => {
    // Aged 37 on £35,000, paying 5% with 4% from the employer, £21,000 saved so far.
    const plan = calculateRetirementPlan({
      currentAge: 37,
      retirementAge: EXAMPLE_RETIREMENT.age,
      planToAge: 90,
      accounts: [{ type: "Pension", balanceGbp: 21_000 }],
      workplacePension: { annualSalary: 35_000, employeePercent: 5, employerPercent: 4 },
      target: EXAMPLE_RETIREMENT.target,
      statePension: { statePensionAge: 67, qualifyingYears: 35, taxYear: "2026/27" },
      tax: { taxYear: "2026/27", region: "ENGLAND_NI_WALES" },
    });
    expect(EXAMPLE_RETIREMENT.growthPercent).toBe(DEFAULT_RETIREMENT_GROWTH_CASES.middle * 100);
    expect(EXAMPLE_RETIREMENT.inflationPercent).toBe(DEFAULT_RETIREMENT_INFLATION_RATE * 100);
    const [statePension, pension] = EXAMPLE_RETIREMENT.parts;
    // The full new State Pension in 2026/27 is £241.30 a week: 241.30 x 52 = 12,547.60.
    expect(statePension?.amount).toBe(12_548);
    expect(Math.round(plan.incomeAfterTaxBySource?.statePensionGbp ?? 0)).toBe(12_548);
    expect(Math.round(plan.incomeAfterTaxBySource?.pensionsGbp.middle ?? 0)).toBe(pension?.amount);
    expect(Math.round(plan.estimatedYearlyIncomeAfterTaxGbp?.middle ?? 0)).toBe(
      EXAMPLE_RETIREMENT.total,
    );
    // 12,548 + 10,307 = 22,855.
    expect([pension?.amount, EXAMPLE_RETIREMENT.total]).toEqual([10_307, 22_855]);
  });
});

describe("£100 more a month", () => {
  const { now, more, extra } = EXAMPLE_OVERPAYMENT;
  const schedule = simulateMortgageOverpayment({
    loanAmount: 155_000,
    annualRatePct: EXAMPLE_OVERPAYMENT.ratePercent,
    termYears: 27,
    overpayment: extra,
  });

  it("draws the engine's balances for both payments", () => {
    for (const { x, y } of now.points) {
      expect(Math.round(schedule?.standardBalances[x * 12] ?? -1)).toBe(y);
    }
    for (const { x, y } of more.points) {
      expect(Math.round(schedule?.overpayBalances[x * 12] ?? -1)).toBe(y);
    }
  });

  it("names each payment and the month it ends", () => {
    // 27 years is 324 months; £100 more takes 60 months, 5 years, off it.
    expect([schedule?.totalMonths, schedule?.newTermMonths]).toEqual([324, 264]);
    expect([now.ends, more.ends]).toEqual([monthAfter(324), monthAfter(264)]);
    expect([now.ends, more.ends]).toEqual(["November 2053", "November 2048"]);
    expect(Math.round(schedule?.monthlyScheduled ?? 0)).toBe(now.monthly);
    expect(more.monthly).toBe(now.monthly + extra);
  });
});

describe("Joint savings", () => {
  it("counts the person's half, as the app does", () => {
    // Half of 8,000 is 4,000.
    const { balance, counted, parts } = EXAMPLE_JOINT;
    expect(applyAccountShare(balance, { type: "Saving", ownership: "joint" })).toBe(4000);
    expect([counted, ...parts.map(({ amount }) => amount)]).toEqual([4000, 4000, 4000]);
  });
});
