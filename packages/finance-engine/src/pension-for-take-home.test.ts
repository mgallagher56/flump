// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { pensionForTakeHome } from "./pension-for-take-home.js";

const base = { taxYear: "2026/27", region: "ENGLAND_NI_WALES" } as const;
/** How far an answer is from the one worked by hand: each deduction rounds to a penny on its own. */
const offBy = (answer: number | null, byHand: number) => Math.abs((answer ?? 0) - byHand);
const sacrifice = (pct: number) => ({ method: "salary-sacrifice", pct }) as const;

describe("pensionForTakeHome, 2026/27, a cost of £2,400 a year", () => {
  it("basic rate salary sacrifice: each £1 costs 72p (20% tax, 8% National Insurance)", () => {
    // 45,000 salary, 2,250 already in. 2,400 / 0.72 = 3,333.33
    const scenario = { ...base, salary: 45_000, pension: sacrifice(5) };
    expect(offBy(pensionForTakeHome(scenario, 2400), 3333.33)).toBeLessThan(0.015);
  });

  it("higher rate salary sacrifice: each £1 costs 58p (40% tax, 2% National Insurance)", () => {
    // 60,000 less 3,000 leaves 57,000; 4,138 more stays above 50,270. 2,400 / 0.58 = 4,137.93
    const scenario = { ...base, salary: 60_000, pension: sacrifice(5) };
    expect(offBy(pensionForTakeHome(scenario, 2400), 4137.93)).toBeLessThan(0.015);
  });

  it("assumes salary sacrifice when there is no pension yet", () => {
    // 2,400 / 0.72 again, with nothing already in.
    expect(offBy(pensionForTakeHome({ ...base, salary: 45_000 }, 2400), 3333.33)).toBeLessThan(
      0.015,
    );
  });

  it("a net pay pension saves tax and no National Insurance", () => {
    // 2,400 / 0.80 = 3,000
    const scenario = { ...base, salary: 45_000, pension: { method: "net-pay", pct: 5 } } as const;
    expect(pensionForTakeHome(scenario, 2400)).toBeCloseTo(3000, 1);
  });

  it("relief at source gives what leaves take-home, before relief is added", () => {
    const scenario = {
      ...base,
      salary: 30_000,
      pension: { method: "relief-at-source", amount: 0 },
    } as const;
    expect(pensionForTakeHome(scenario, 2400)).toBeCloseTo(2400, 1);
  });

  it("a student loan repayment falls with the sacrifice, so more goes in", () => {
    // Plan 2 takes 9% above its threshold, which 45,000 is well over. 2,400 / (1 - 0.37) = 3,809.52
    const scenario = {
      ...base,
      salary: 45_000,
      pension: sacrifice(5),
      studentLoans: ["plan2"],
    } as const;
    expect(offBy(pensionForTakeHome(scenario, 2400), 3809.52)).toBeLessThan(0.015);
  });

  it("crosses from the higher to the basic rate inside one contribution", () => {
    // 51,270: the first 1,000 costs 580, the other 1,820 costs 72p in the pound:
    // 1,820 / 0.72 = 2,527.78, so 3,527.78 in all.
    const scenario = { ...base, salary: 51_270, pension: sacrifice(0) };
    expect(offBy(pensionForTakeHome(scenario, 2400), 3527.78)).toBeLessThan(0.015);
  });

  it("from April 2029 National Insurance stays due above £2,000", () => {
    const scheduledRules = ["ni.salarySacrificePensionCap2029"] as const;
    // 2,250 is already above the cap, so every new pound costs 80p: 3,000.
    expect(
      pensionForTakeHome({ ...base, salary: 45_000, pension: sacrifice(5), scheduledRules }, 2400),
    ).toBeCloseTo(3000, 1);
    // 1,350 in (3% of 45,000) leaves 650 under the cap at 72p = 468; 1,932 / 0.8 = 2,415; 3,065.
    expect(
      pensionForTakeHome({ ...base, salary: 45_000, pension: sacrifice(3), scheduledRules }, 2400),
    ).toBeCloseTo(3065, 1);
  });

  it("leaves Child Benefit's stepped charge out", () => {
    const scenario = { ...base, salary: 65_000, pension: sacrifice(0) };
    expect(pensionForTakeHome({ ...scenario, childBenefit: { children: 2 } }, 2400)).toBe(
      pensionForTakeHome(scenario, 2400),
    );
  });

  it("is null when the pay cannot cover it, and 0 for no cost", () => {
    const scenario = { ...base, salary: 10_000, pension: sacrifice(0) };
    // All 10,000 is below the tax and National Insurance lines, so £1 costs £1.
    expect(pensionForTakeHome(scenario, 9999)).toBeCloseTo(9999, 1);
    expect(pensionForTakeHome(scenario, 10_000)).toBeCloseTo(10_000, 1);
    expect(pensionForTakeHome(scenario, 10_001)).toBeNull();
    // A penny more than there is counts too.
    expect(pensionForTakeHome(scenario, 10_000.01)).toBeNull();
    expect(pensionForTakeHome(scenario, 0)).toBe(0);
    expect(pensionForTakeHome(scenario, -100)).toBe(0);
    expect(pensionForTakeHome(scenario, Number.NaN)).toBeNull();
  });
});
