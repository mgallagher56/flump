// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  pensionPayInChoices,
  selectMortgageBesidePension,
  withdrawalTaxChoices,
} from "./mortgage-beside-pension.js";
import type { MortgageBesidePensionInput } from "./mortgage-beside-pension.js";
import type { PensionProfile } from "./pension-page.js";

const today = new Date("2026-12-22T12:00:00Z");
const employed: PensionProfile = {
  annualSalary: 45_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  pensionPercent: 5,
  pensionEmployerPercent: 3,
  isSalarySacrifice: true,
};
const input = (over: Partial<MortgageBesidePensionInput> = {}): MortgageBesidePensionInput => ({
  loanAmount: 200_000,
  annualRatePct: 4.5,
  termYears: 25,
  mortgageType: "repayment",
  monthly: 200,
  years: 10,
  payIn: "own",
  growthPct: 5,
  withdrawalTaxPct: 20,
  saved: { profile: employed, accounts: [], details: [] },
  today,
  ...over,
});
const ready = (over: Partial<MortgageBesidePensionInput> = {}) => {
  const result = selectMortgageBesidePension(input(over));
  if (result.status !== "ready") {
    throw new Error(`no figures: ${result.gap}`);
  }
  return result;
};
const gap = (over: Partial<MortgageBesidePensionInput>) => {
  const result = selectMortgageBesidePension(input(over));
  return result.status === "unavailable" ? result.gap : "ready";
};

/**
 * Expected figures come from the plan's worked examples (E16-overpay-beside-pension-plan.md), worked
 * out in a separate script and again by an independent reviewer, never from this function.
 */
describe("selectMortgageBesidePension", () => {
  it("example A: the same £24,000 on each side, each side adding up", () => {
    const { overpay, pension, months, endsWithMortgage, maxYears } = ready();
    expect(months).toBe(120);
    // 145,316.96 owed without, 115,077.34 with: 30,239.61 less, of which 24,000 was paid in.
    expect(overpay).toEqual({ paidIn: 24_000, interest: 6240, total: 30_240 });
    // 250 a month at 5% for 120 months is 38,590.79. A quarter is tax-free and the rest is taxed
    // at 20%, 5,788.62, which leaves 32,802.17.
    expect(pension).toEqual({
      paidIn: 24_000,
      relief: 6000,
      growth: 8591,
      tax: 5789,
      total: 32_802,
      range: { lower: 28_177, higher: 38_276 },
      monthlyIn: 250,
      monthlyInFromRule: null,
      notes: [],
    });
    // The overpaid mortgage ends in month 227, so 226 months, into the 19th year, can be compared.
    expect(maxYears).toBe(19);
    expect(endsWithMortgage).toBe(false);
  });

  it("example B: interest-only adds the lower payments to what is no longer owed", () => {
    // Month k's interest falls by 200 x (k - 1) x 4.5% / 12: 0.75 x (0 + 1 + ... + 119) = 5,355.
    expect(ready({ mortgageType: "interest-only" }).overpay).toEqual({
      paidIn: 24_000,
      interest: 5355,
      total: 29_355,
    });
  });

  it("an interest-only mortgage still owed at the end compares the whole term", () => {
    const result = ready({ mortgageType: "interest-only", years: 25 });
    expect(result.months).toBe(300);
    expect(result.maxYears).toBe(25);
    expect(result.endsWithMortgage).toBe(false);
    // Asked for longer, it stops at the term and says so.
    expect(ready({ mortgageType: "interest-only", years: 40 })).toMatchObject({
      months: 300,
      endsWithMortgage: true,
    });
  });

  it("example C: stops the month before the overpaid mortgage is cleared", () => {
    const result = ready({
      loanAmount: 40_000,
      annualRatePct: 4,
      termYears: 20,
      monthly: 1000,
      saved: { profile: employed, accounts: [], details: [] },
    });
    // Cleared in month 35.
    expect(result.months).toBe(34);
    expect(result.maxYears).toBe(3);
    expect(result.endsWithMortgage).toBe(true);
    expect(result.overpay.paidIn).toBe(34_000);
    expect(result.pension.paidIn).toBe(34_000);
  });

  it("example D: salary sacrifice, with National Insurance due above £2,000 from April 2029", () => {
    const { pension } = ready({ payIn: "work" });
    // 2,400 / 0.72 = 3,333.33 a year now; 2,400 / 0.80 = 3,000 from April 2029.
    expect(pension.monthlyIn).toBeCloseTo(277.78, 2);
    expect(pension.monthlyInFromRule).toBeCloseTo(250, 2);
    // January 2027 to March 2029 is 27 payments: 27 x 277.78 + 93 x 250 = 30,750, less 24,000.
    expect(pension.relief).toBe(6750);
  });

  it("the April 2029 rule starts with the April 2029 payment", () => {
    // Three years from 1 January 2027 needs all 27 earlier payments and 9 later ones: 9,750 in all.
    expect(ready({ payIn: "work", years: 3 }).pension.relief).toBe(9750 - 7200);
    // Two years ends before it, so nothing changes and nothing is said.
    expect(ready({ payIn: "work", years: 2 }).pension).toMatchObject({
      relief: 6667 - 4800,
      monthlyInFromRule: null,
    });
    // Once the date has passed every payment is under it.
    expect(
      ready({ payIn: "work", years: 1, today: new Date("2029-03-20T12:00:00Z") }).pension.relief,
    ).toBe(3000 - 2400);
  });

  it("April 2029 can be the last payment compared", () => {
    // From May 2028, the 12th payment is April 2029's: 11 x 277.78 + 250 = 3,305.56, less 2,400.
    const result = ready({ payIn: "work", years: 1, today: new Date("2028-04-20T12:00:00Z") });
    expect(result.pension.relief).toBe(906);
    expect(result.pension.monthlyInFromRule).toBeCloseTo(250, 2);
  });

  it("a sacrifice that stays under £2,000 a year is the same after April 2029", () => {
    // 1,200 / 0.72 = 1,666.67 a year, with nothing else going in.
    const profile = { ...employed, pensionPercent: 0 };
    const { pension } = ready({
      payIn: "work",
      monthly: 100,
      saved: { profile, accounts: [], details: [] },
    });
    expect(pension.monthlyIn).toBeCloseTo(138.89, 2);
    expect(pension.monthlyInFromRule).toBeNull();
  });

  it("says when a student loan plan's threshold is not published, and leaves it out", () => {
    const today27 = new Date("2027-05-01T12:00:00Z");
    const withPlan = (plan: string) =>
      ready({
        payIn: "work",
        years: 1,
        today: today27,
        saved: { profile: { ...employed, studentLoanPlans: [plan] }, accounts: [], details: [] },
      }).pension;
    expect(withPlan("plan1").notes).toEqual([
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
    ]);
    expect(withPlan("plan1").monthlyIn).toBeCloseTo(277.78, 2);
    // Plan 2's is published: 200 / 0.63.
    expect(withPlan("plan2").notes).toEqual([]);
    expect(withPlan("plan2").monthlyIn).toBeCloseTo(317.46, 2);
  });

  it("works the pay out at the rates of the day it is given", () => {
    // Plan 2 starts at 28,470 in 2025/26. From 30,500 the first 2,030 costs 63p in the pound,
    // 1,278.90, and the other 1,121.10 costs 72p: 1,557.08, so 3,587.08 a year.
    const profile = {
      ...employed,
      annualSalary: 30_500,
      pensionPercent: 0,
      studentLoanPlans: ["plan2"],
    };
    const { monthlyIn } = ready({
      payIn: "work",
      years: 1,
      today: new Date("2025-06-01T12:00:00Z"),
      saved: { profile, accounts: [], details: [] },
    }).pension;
    expect(Math.abs(monthlyIn - 3587.08 / 12)).toBeLessThan(0.15);
  });

  it("a workplace pension taken before Income Tax saves no National Insurance, before or after 2029", () => {
    const { pension } = ready({
      payIn: "work",
      saved: { profile: { ...employed, isSalarySacrifice: false }, accounts: [], details: [] },
    });
    // 2,400 / 0.80 = 3,000 a year: 30,000 over ten years.
    expect(pension.relief).toBe(6000);
    expect(pension.monthlyInFromRule).toBeNull();
  });

  it("Scotland: a personal pension still gets 20% relief, and work uses the Scottish rates", () => {
    const profile: PensionProfile = { ...employed, taxRegion: "SCOTLAND" };
    const saved = { profile, accounts: [], details: [] };
    expect(ready({ saved }).pension.monthlyIn).toBe(250);
    // Taxable pay is 30,180, in the 21% band: 1 - 0.21 - 0.08 = 0.71; 2,400 / 0.71 = 3,380.28,
    // which leaves 26,799.72 taxable. The 21% band of 2026/27 starts at 16,956, so none is at 20%.
    expect(ready({ saved, payIn: "work" }).pension.monthlyIn).toBeCloseTo(3380.28 / 12, 2);
    expect(withdrawalTaxChoices(profile, today)).toEqual([0, 19, 20, 21, 42, 45, 48]);
  });

  it("the tax-free part stops at the lump sum allowance", () => {
    // 2,500 x 1.25 = 3,125 a month for 35 years at 12% is over £16 million, so a quarter is well
    // past £268,275 and the tax is 40% of everything above it.
    const { pension } = ready({
      loanAmount: 5_000_000,
      termYears: 40,
      years: 35,
      monthly: 2500,
      growthPct: 12,
      withdrawalTaxPct: 40,
      saved: { profile: { annualSalary: 80_000 }, accounts: [], details: [] },
    });
    const pot = pension.total + pension.tax;
    expect(pot).toBeGreaterThan(4 * 268_275);
    expect(Math.abs(pension.tax - (pot - 268_275) * 0.4)).toBeLessThan(1);
  });

  it("no tax when taken out leaves the whole pot", () => {
    expect(ready({ withdrawalTaxPct: 0 }).pension).toMatchObject({ tax: 0, total: 38_591 });
  });

  it("says why there are no figures", () => {
    expect(gap({ loanAmount: 0 })).toBe("mortgage-details");
    expect(gap({ monthly: 0 })).toBe("amount");
    expect(gap({ loanAmount: 1000, monthly: 2000 })).toBe("cleared");
    // 1,000 less the first payment of about 85 and the 600 is about 318, cleared by the second.
    expect(ready({ loanAmount: 1000, termYears: 1, monthly: 600 }).months).toBe(1);
    expect(gap({ payIn: "work", monthly: 3000 })).toBe("pay-too-low");
    const selfEmployed = { ...employed, employmentType: "self-employed" } as const;
    expect(
      gap({ payIn: "work", saved: { profile: selfEmployed, accounts: [], details: [] } }),
    ).toBe("work-details");
    // 3,000 a month with relief is exactly the £45,000 salary; a pound more is above it.
    expect(gap({ monthly: 3000 })).toBe("ready");
    expect(gap({ monthly: 3001 })).toBe("relief-limit");
    // With no pay saved, £3,600 a year with relief is £240 a month.
    const noPay = { profile: {}, accounts: [], details: [] };
    expect(gap({ saved: noPay, monthly: 240 })).toBe("ready");
    expect(gap({ saved: noPay, monthly: 241 })).toBe("relief-limit");
  });

  it("counts what already goes in against the annual allowance", () => {
    // 8% of 100,000 is 8,000 in already, so 52,000 with relief, 3,466.67 a month, reaches £60,000.
    const profile: PensionProfile = {
      annualSalary: 100_000,
      employmentType: "employed",
      taxRegion: "ENGLAND",
      pensionPercent: 5,
      pensionEmployerPercent: 3,
      isSalarySacrifice: false,
    };
    const saved = { profile, accounts: [], details: [] };
    expect(gap({ saved, monthly: 3466 })).toBe("ready");
    expect(gap({ saved, monthly: 3467 })).toBe("annual-allowance");
    // £100 a month set on a pot is £1,200 more: 50,800, 3,386.67 a month.
    const pot = { id: "p", name: "Pot", type: "Pension", balance: 0, monthlyContribution: 100 };
    const withPot = { ...saved, accounts: [pot] };
    expect(gap({ saved: withPot, monthly: 3386 })).toBe("ready");
    expect(gap({ saved: withPot, monthly: 3387 })).toBe("annual-allowance");
  });

  it("the allowance itself is not above it, and work counts against it too", () => {
    // 4,000 x 1.25 x 12 is exactly 60,000.
    const saved = { profile: { annualSalary: 80_000 }, accounts: [], details: [] };
    expect(gap({ saved, monthly: 4000 })).toBe("ready");
    expect(gap({ saved, monthly: 4001 })).toBe("annual-allowance");
    // 12,000 in already leaves 48,000; 5,000 a month less take-home needs well over that.
    const work = { profile: { ...employed, annualSalary: 150_000 }, accounts: [], details: [] };
    expect(gap({ payIn: "work", saved: work, monthly: 5000 })).toBe("annual-allowance");
  });

  it("never gives a difference or a winner", () => {
    expect(Object.keys(ready()).sort()).toEqual(
      ["endsWithMortgage", "maxYears", "months", "overpay", "pension", "status"].sort(),
    );
  });
});

describe("the ways to pay in", () => {
  it("offers work only with the pay, contribution and method saved", () => {
    expect(pensionPayInChoices(employed)).toEqual(["work", "own"]);
    expect(pensionPayInChoices({ ...employed, isSalarySacrifice: null })).toEqual(["own"]);
    expect(pensionPayInChoices({ ...employed, employmentType: "self-employed" })).toEqual(["own"]);
    expect(pensionPayInChoices(null)).toEqual(["own"]);
  });

  it("offers no tax and the year's three rates outside Scotland", () => {
    expect(withdrawalTaxChoices(employed, today)).toEqual([0, 20, 40, 45]);
  });

  it("offers Scotland the other rates while the year's own are not published", () => {
    const later = new Date("2027-05-01T12:00:00Z");
    const scottish: PensionProfile = { ...employed, taxRegion: "SCOTLAND" };
    expect(withdrawalTaxChoices(scottish, later)).toEqual([0, 20, 40, 45]);
    const saved = { profile: scottish, accounts: [], details: [] };
    expect(gap({ payIn: "work", saved, today: later })).toBe("scottish-rates");
  });
});

describe("the entry", () => {
  it("reaches no tax vector catalogue", () => {
    const reach = (file: string, seen = new Set<string>()): Set<string> => {
      if (!seen.has(file)) {
        seen.add(file);
        const source = readFileSync(file, "utf8");
        for (const m of source.matchAll(
          /^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms,
        )) {
          reach(resolve(dirname(file), String(m[1]).replace(/\.js$/, ".ts")), seen);
        }
      }
      return seen;
    };
    const files = [...reach(resolve(__dirname, "mortgage-beside-pension-entry.ts"))];
    expect(files.some((f) => f.endsWith("/mortgage.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("uk-tax.vectors"))).toEqual([]);
  });
});
