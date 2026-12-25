import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import type { PlanAddedLine, PlanAmountChange, PlanStop } from "./plan-change.js";
import { comparePlan, planBreathingRoom } from "./plan-comparison.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { YearPlanFacts } from "./year-plan.js";

const line = (over: Partial<BudgetEntryItem> & { id: string }): BudgetEntryItem => ({
  category: "expenses",
  name: over.id,
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});

/** 2,400 in, 1,900 out and 200 saved: 300 left over every month. */
const LINES = [
  line({ id: "pay", category: "income", amount: 2400, isIncome: true }),
  line({ id: "rent", category: "housing", amount: 1900 }),
  line({ id: "isa", category: "savings", amount: 200, isEssential: false }),
];
const facts = (over: Partial<YearPlanFacts> = {}): YearPlanFacts => ({
  lines: LINES,
  savings: 5000,
  thisMonth: "2027-01",
  ...over,
});
const cost = (over: Partial<PlanAddedLine> = {}): PlanAddedLine => ({
  id: "car",
  kind: "add",
  name: "Car",
  category: "expenses",
  isIncome: false,
  isEssential: false,
  amount: 4000,
  frequency: "monthly",
  startMonth: "2027-04",
  endMonth: "2027-04",
  ...over,
});
const noPay = (over: Partial<PlanStop> = {}): PlanStop => ({
  id: "stop",
  kind: "stop",
  line: { entryId: "pay" },
  lineName: "Pay",
  fromMonth: "2027-03",
  toMonth: null,
  ...over,
});

describe("comparePlan", () => {
  it("shows two equal sides when nothing is changed", () => {
    const { periods, missing } = comparePlan(facts(), []);
    expect(missing).toEqual([]);
    expect(periods.map(({ from, to }) => [from, to])).toEqual([
      ["2027-01", "2027-12"],
      ["2028-01", "2028-12"],
    ]);
    // 12 x 300 = 3,600 left over. Savings from February: 11 x 200 = 2,200, so 7,200 in December.
    expect(periods[0].sides?.yours).toEqual({
      leftOver: 3600,
      shortMonths: 0,
      setAside: 2200,
      balance: {
        lowest: 5000,
        lowestMonth: "2027-01",
        end: 7200,
        endMonth: "2027-12",
        beyond: 0,
      },
      cover: { kind: "none" },
    });
    // The second year carries on from the first: 7,200 + 200 in January, + 12 x 200 by December.
    expect(periods[1].sides?.yours).toMatchObject({
      leftOver: 3600,
      setAside: 2400,
      balance: { lowest: 7400, lowestMonth: "2028-01", end: 9600 },
    });
    for (const { sides } of periods) {
      expect(sides?.withPlan).toEqual(sides?.yours);
    }
  });

  it("adds a year up as the year plan does, rounding a weekly amount once", () => {
    const weekly = line({ id: "lunch", amount: 10.01, frequency: "weekly" });
    const { periods } = comparePlan(facts({ lines: [...LINES, weekly] }), []);
    // 52 x 10.01 = 520.52 a year, and 3,600 - 520.52 = 3,079.48. Twelve rounded months give 520.56.
    expect(periods.map(({ sides }) => sides?.yours.leftOver)).toEqual([3079.48, 3079.48]);
  });

  it("counts a yearly line every month once its new amount is a monthly one", () => {
    const yearly = { ...line({ id: "isa", category: "savings", amount: 1200 }), dueMonths: [1] };
    const own = [...LINES.slice(0, 2), { ...yearly, frequency: "annual" }];
    const monthly: PlanAmountChange = {
      id: "isa-up",
      kind: "amount",
      line: { entryId: "isa" },
      lineName: "ISA",
      to: { amount: 200, frequency: "monthly" },
      fromMonth: "2027-03",
      toMonth: "2027-10",
    };
    const setAside = (change: PlanAmountChange) =>
      comparePlan(facts({ lines: own }), [change]).periods.map(({ sides }) => [
        sides?.yours.setAside,
        sides?.withPlan.setAside,
      ]);
    // Yours: £1,200 each January, and this January is not ahead. With the plan: 8 x 200 = 1,600
    // from March to October, then January 2028 pays 1,200 again.
    expect(setAside(monthly)).toEqual([
      [0, 1600],
      [1200, 1200],
    ]);
    // For good: 10 x 200 = 2,000 by December, then 12 x 200 = 2,400.
    expect(setAside({ ...monthly, toMonth: null })).toEqual([
      [0, 2000],
      [1200, 2400],
    ]);
    // A new yearly amount still lands in January.
    expect(
      setAside({ ...monthly, toMonth: null, to: { amount: 1500, frequency: "annual" } }),
    ).toEqual([
      [0, 0],
      [1200, 1500],
    ]);
  });

  it("takes a big cost from left over first, then from savings", () => {
    const { periods, status } = comparePlan(facts(), [cost()]);
    expect(status.get("car")).toBe("counted");
    // April: 300 - 4,000 = 3,700 short. January to March kept 900, so savings give 2,800.
    // By March savings are 5,400; April adds 200 and takes 2,800: 2,800. Then 8 x 200: 4,400.
    expect(periods[0].sides?.withPlan).toEqual({
      leftOver: -400,
      shortMonths: 1,
      setAside: 2200,
      balance: {
        lowest: 2800,
        lowestMonth: "2027-04",
        end: 4400,
        endMonth: "2027-12",
        beyond: 0,
      },
      cover: { kind: "all" },
    });
    expect(periods[0].sides?.yours.leftOver).toBe(3600);
    const april = periods[0].months[3];
    expect(april?.month).toBe("2027-04");
    expect(april?.yours.short).toBeNull();
    expect(april?.withPlan.short?.amount).toBe(3700);
  });

  it("never shows a balance below £0, and adds up what is needed beyond it", () => {
    const { periods } = comparePlan(facts(), [noPay()]);
    // Each month from March is 1,900 + 200 = 2,100 short, and puts 200 in savings.
    // Savings: Jan 5,000, Feb 5,200. Kept by February: 600.
    // Mar: 5,200 + 200 - (2,100 - 600) = 3,900. Apr: 3,900 + 200 - 2,100 = 2,000. May: 100.
    // Jun: 100 + 200 - 2,100 = -1,800, so £0 and 1,800 beyond. Jul to Dec: 1,900 beyond each.
    const side = periods[0].sides?.withPlan;
    expect(side?.shortMonths).toBe(10);
    expect(side?.balance).toEqual({
      lowest: 0,
      lowestMonth: "2027-06",
      end: 0,
      endMonth: "2027-12",
      beyond: 13_200, // 1,800 + 6 x 1,900
    });
    expect(side?.cover).toEqual({
      kind: "part",
      covered: 3,
      lastCovered: "2027-05",
      firstUncovered: "2027-06",
      beyond: 13_200,
    });
  });

  it("counts months as short when a plan stops all the pay from this month", () => {
    const { periods } = comparePlan(facts(), [noPay({ fromMonth: "2027-01" })]);
    expect(periods[0].sides?.withPlan).toMatchObject({ leftOver: -25_200, shortMonths: 12 });
  });

  it("covers none when the first short month is already beyond the savings", () => {
    const { periods } = comparePlan(facts({ savings: 0 }), [
      cost({ startMonth: "2027-01", endMonth: "2027-01" }),
    ]);
    expect(periods[0].sides?.withPlan.cover).toEqual({
      kind: "part",
      covered: 0,
      lastCovered: null,
      firstUncovered: "2027-01",
      beyond: 3700, // 4,000 - 300, with no savings
    });
  });

  it("leaves the balance out with no savings account, and keeps the other figures", () => {
    const { periods } = comparePlan(facts({ savings: null }), [cost()]);
    expect(periods[0].sides?.withPlan).toEqual({
      leftOver: -400,
      shortMonths: 1,
      setAside: 2200,
      balance: null,
      cover: null,
    });
  });

  it("shows no left over for a budget with no money in, and does once a plan adds some", () => {
    const spending = LINES.filter((row) => !row.isIncome);
    const before = comparePlan(facts({ lines: spending }), []);
    expect(before.periods[0].sides?.yours).toMatchObject({ leftOver: null, shortMonths: 0 });
    const job = cost({
      id: "job",
      isIncome: true,
      amount: 2500,
      startMonth: "2027-01",
      endMonth: null,
    });
    const after = comparePlan(facts({ lines: spending }), [job]);
    // 2,500 - 2,100 = 400 a month.
    expect(after.periods[0].sides?.withPlan.leftOver).toBe(4800);
    expect(after.periods.map(({ sides }) => sides?.yours)).toEqual(
      before.periods.map(({ sides }) => sides?.yours),
    );
  });

  it("shows £0 when a plan takes out the only line", () => {
    const only = facts({ lines: LINES.slice(0, 1) });
    const { periods, missing } = comparePlan(only, [noPay({ fromMonth: "2027-01" })]);
    expect(missing).toEqual([]);
    expect(periods[0].sides?.yours.leftOver).toBe(28_800); // 12 x 2,400
    expect(periods[0].sides?.withPlan).toMatchObject({ leftOver: 0, shortMonths: 0 });
  });

  it("does not make a month short by rounding a new amount to the line's weeks", () => {
    const lines = [
      line({ id: "pay", category: "income", amount: 400, frequency: "weekly", isIncome: true }),
      line({ id: "rent", category: "housing", amount: 1500 }),
    ];
    const { periods } = comparePlan(facts({ lines }), [
      {
        id: "less",
        kind: "amount",
        line: { entryId: "pay" },
        lineName: "Pay",
        to: { amount: 1500, frequency: "monthly" },
        fromMonth: "2027-01",
        toMonth: null,
      },
    ]);
    // 1,500 in and 1,500 out each month. In pence a week, 346.15 x 52 / 12 is 1,499.98.
    expect(periods[0].sides?.withPlan).toMatchObject({ leftOver: 0, shortMonths: 0 });
  });

  it("gives no result while a saved figure is not set, and names it", () => {
    const unset = line({ id: "linked:housing", linked: "housing", notSet: true });
    const { periods, missing } = comparePlan(facts({ lines: [...LINES, unset] }), [cost()]);
    expect(periods.map(({ sides }) => sides)).toEqual([null, null]);
    expect(missing).toEqual(["monthlyHousingCost"]);
  });
});

describe("planBreathingRoom", () => {
  const snapshot = new PortfolioSnapshot([
    { id: "s", name: "Savings", type: "Saving", balance: 5000 },
  ]);
  const roomAtEnd = (savings: number | null, changes: Array<PlanAddedLine>) => {
    const from = facts({ savings });
    return planBreathingRoom(from, changes, comparePlan(from, changes).periods[0], snapshot);
  };

  it("sets the money at the end against the essentials running then", () => {
    const nursery = cost({
      id: "n",
      amount: 100,
      isEssential: true,
      startMonth: "2027-06",
      endMonth: null,
    });
    // Both end with 7,200. 7,200 / 1,900 = 3.8 months; with 100 more essentials, / 2,000 = 3.6.
    expect(roomAtEnd(5000, [nursery])).toEqual({ yours: 3.8, withPlan: 3.6 });
  });

  it("does not count a cost paid once in the last month as a monthly one", () => {
    const once = cost({
      amount: 300,
      isEssential: true,
      startMonth: "2027-12",
      endMonth: "2027-12",
    });
    // December's 300 left over pays for it, so both end with 7,200 against 1,900 a month: 3.8.
    expect(roomAtEnd(5000, [once])).toEqual({ yours: 3.8, withPlan: 3.8 });
  });

  it("leaves the change in savings with the accounts the person left out", () => {
    const from = facts({ savings: 5000 });
    const accounts = new PortfolioSnapshot([
      { id: "s", name: "Savings", type: "Saving", balance: 2000 },
      { id: "out", name: "Left out", type: "Saving", balance: 3000 },
      { id: "c", name: "Current", type: "Current", balance: 1000 },
    ]);
    const { periods } = comparePlan(from, [cost()]);
    const room = (excludedAccountIds: Array<string>) =>
      planBreathingRoom(from, [cost()], periods[0], accounts, {
        excludedAccountIds,
        keptIncomeIds: [],
      });
    // Savings go from 5,000 to 7,200, or 4,400 with the car. Two fifths may be drawn on.
    // 3,000 + 2,200 x 2/5 = 3,880, / 1,900 = 2.0. With the car 3,000 - 600 x 2/5 = 2,760: 1.5.
    expect(room(["out"])).toEqual({ yours: 2, withPlan: 1.5 });
    // Neither savings account: the 1,000 current account alone, / 1,900 = 0.5.
    expect(room(["out", "s"])).toEqual({ yours: 0.5, withPlan: 0.5 });
  });

  it("is left out with no savings balance", () => {
    expect(roomAtEnd(null, [])).toEqual({ yours: null, withPlan: null });
  });
});
