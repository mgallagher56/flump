import { describe, expect, it } from "vite-plus/test";
import { budgetAmountInMonth, budgetDatesProblem, budgetLinesInMonth } from "./budget-dates.js";
import { planChangeMonthsValid } from "./plan-change.js";
import type { PlanAddedLine, PlanAmountChange, PlanStop } from "./plan-change.js";
import { changedPlanLine, planLineFor, planLineRef, withPlanChanges } from "./plan-changes.js";
import type { PlanBudgetLine } from "./plan-changes.js";

const rent: PlanBudgetLine = {
  id: "rent",
  name: "Rent",
  category: "housing",
  amount: 900,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
};
const pay: PlanBudgetLine = {
  id: "linked:take-home",
  name: "Take-home pay",
  category: "income",
  amount: 2400,
  frequency: "monthly",
  isIncome: true,
  isEssential: true,
  linked: "take_home",
  linkedRowId: "pay-row",
};

const amount = (over: Partial<PlanAmountChange> = {}): PlanAmountChange => ({
  id: "c1",
  kind: "amount",
  line: { entryId: "rent" },
  lineName: "Rent",
  to: { amount: 950, frequency: "monthly" },
  fromMonth: "2027-06",
  toMonth: null,
  ...over,
});
const stop = (over: Partial<PlanStop> = {}): PlanStop => ({
  id: "s1",
  kind: "stop",
  line: { entryId: "rent" },
  lineName: "Rent",
  fromMonth: "2027-06",
  toMonth: null,
  ...over,
});
const added = (over: Partial<PlanAddedLine> = {}): PlanAddedLine => ({
  id: "a1",
  kind: "add",
  name: "Nursery",
  category: "bills",
  isIncome: false,
  isEssential: true,
  amount: 300,
  frequency: "monthly",
  startMonth: "2027-09",
  endMonth: null,
  ...over,
});

const amounts = (line: PlanBudgetLine | null, months: Array<string>) =>
  months.map((month) => (line ? (budgetLinesInMonth([line], month)[0]?.amount ?? null) : null));

const juneAndJanuary = (line: PlanBudgetLine | null) =>
  ["2027-06", "2028-01"].map((month) => {
    const [at] = line ? budgetLinesInMonth([line], month) : [];
    return [at?.amount, at?.dueMonths];
  });

describe("a new amount on a line", () => {
  it("counts from its first month on and leaves the months before alone", () => {
    const line = changedPlanLine(rent, amount());
    expect(amounts(line, ["2027-05", "2027-06", "2028-06"])).toEqual([900, 950, 950]);
  });

  it("goes back to the line's own amount the month after it ends", () => {
    const line = changedPlanLine(rent, amount({ toMonth: "2027-08" }));
    expect(amounts(line, ["2027-05", "2027-06", "2027-08", "2027-09"])).toEqual([
      900, 950, 950, 900,
    ]);
  });

  it("counts in one month only when both months are the same", () => {
    const line = changedPlanLine(rent, amount({ toMonth: "2027-06" }));
    expect(amounts(line, ["2027-05", "2027-06", "2027-07"])).toEqual([900, 950, 900]);
  });

  it("replaces the line's later amounts inside its months and keeps those after", () => {
    const rising = {
      ...rent,
      amountChanges: [
        { month: "2027-03", amount: 910 },
        { month: "2027-07", amount: 920 },
        { month: "2027-11", amount: 930 },
      ],
    };
    const line = changedPlanLine(rising, amount({ toMonth: "2027-08" }));
    // Before: 910. Inside: 950. After August the 920 that began in July is back, then 930.
    expect(line?.amountChanges).toEqual([
      { month: "2027-03", amount: 910 },
      { month: "2027-06", amount: 950 },
      { month: "2027-09", amount: 920 },
      { month: "2027-11", amount: 930 },
    ]);
  });

  it("does not write two amounts for the month after it ends", () => {
    const rising = { ...rent, amountChanges: [{ month: "2027-09", amount: 920 }] };
    const line = changedPlanLine(rising, amount({ toMonth: "2027-08" }));
    expect(line?.amountChanges).toEqual([
      { month: "2027-06", amount: 950 },
      { month: "2027-09", amount: 920 },
    ]);
  });

  it("is the line's own amount when it starts with the line or before it", () => {
    const upcoming = { ...rent, startMonth: "2027-06" };
    for (const fromMonth of ["2027-04", "2027-06"]) {
      const line = changedPlanLine(upcoming, amount({ fromMonth }));
      expect(line).toMatchObject({ amount: 950, startMonth: "2027-06", amountChanges: [] });
    }
  });

  it("counts a line paid in set months every month, and keeps later changes in step", () => {
    const yearly = {
      ...rent,
      amount: 1200,
      frequency: "annual",
      dueMonths: [1],
      startMonth: "2027-06",
    };
    const spread = changedPlanLine(yearly, amount({ to: { amount: 200, frequency: "monthly" } }));
    // £200 a month is £2,400 a year.
    expect(juneAndJanuary(spread)).toEqual([
      [2400, []],
      [2400, []],
    ]);
    const next = { ...amount(), id: "c2", fromMonth: "2027-12" };
    expect(
      spread && juneAndJanuary(changedPlanLine(spread, { ...next, to: { percent: 10 } })),
    ).toEqual([
      [2400, []],
      [2640, []],
    ]);
    const yearlyAgain = { ...next, to: { amount: 1500, frequency: "annual" as const } };
    expect(spread && juneAndJanuary(changedPlanLine(spread, yearlyAgain))).toEqual([
      [2400, []],
      [1500, [1]],
    ]);
  });

  it("adds nothing after the line's last month", () => {
    const ending = { ...rent, endMonth: "2027-08" };
    const line = changedPlanLine(ending, amount({ toMonth: "2027-08" }));
    expect(line?.amountChanges).toEqual([{ month: "2027-06", amount: 950 }]);
    expect(budgetDatesProblem(line ?? {})).toBeNull();
  });

  it("goes back to the old amount in the line's last month", () => {
    const ending = { ...rent, endMonth: "2027-09" };
    const line = changedPlanLine(ending, amount({ toMonth: "2027-08" }));
    expect(amounts(line, ["2027-08", "2027-09", "2027-10"])).toEqual([950, 900, null]);
  });

  it("raises every amount in its months by a percentage, once each", () => {
    const rising = {
      ...rent,
      amountChanges: [
        { month: "2027-07", amount: 1000 },
        { month: "2027-10", amount: 1100 },
      ],
    };
    const line = changedPlanLine(rising, amount({ to: { percent: 5 }, toMonth: "2027-08" }));
    // 900 x 1.05 = 945 in June, 1,000 x 1.05 = 1,050 in July and August, then 1,000 and 1,100.
    expect(
      amounts(line, ["2027-05", "2027-06", "2027-07", "2027-08", "2027-09", "2027-10"]),
    ).toEqual([900, 945, 1050, 1050, 1000, 1100]);
  });

  it("is turned into how often the line is paid now", () => {
    const weekly = { ...rent, frequency: "weekly", amount: 210 };
    // £950 a month is £11,400 a year, over 52 weeks: £219.23.
    const [change] = changedPlanLine(weekly, amount())?.amountChanges ?? [];
    expect(change?.month).toBe("2027-06");
    expect(change?.amount).toBeCloseTo(219.23, 2);
    const yearly = { ...rent, frequency: "annual", amount: 10_800 };
    expect(changedPlanLine(yearly, amount())?.amountChanges).toEqual([
      { month: "2027-06", amount: 11_400 },
    ]);
  });
});

describe("a line that stops", () => {
  it("has its last month before the change", () => {
    expect(changedPlanLine(rent, stop())?.endMonth).toBe("2027-05");
  });

  it("never counts when it stops from its first month", () => {
    expect(changedPlanLine({ ...rent, startMonth: "2027-06" }, stop())).toBeNull();
    expect(changedPlanLine({ ...rent, startMonth: "2027-05" }, stop())?.endMonth).toBe("2027-05");
  });

  it("is £0 while paused and comes back after", () => {
    const line = changedPlanLine(rent, stop({ toMonth: "2027-07" }));
    expect(amounts(line, ["2027-05", "2027-06", "2027-07", "2027-08"])).toEqual([900, 0, 0, 900]);
  });
});

describe("a cost paid once", () => {
  const wedding: PlanBudgetLine = {
    ...rent,
    id: "wedding",
    frequency: "annual",
    amount: 1200,
    startMonth: "2027-01",
    endMonth: "2027-07",
    oneOff: true,
  };
  const about = { line: { entryId: "wedding" } };

  it("takes a new amount or a percentage as a whole and keeps its dates", () => {
    const to = { amount: 1500, frequency: "annual" } as const;
    expect(changedPlanLine(wedding, amount({ ...about, to }))).toEqual({
      ...wedding,
      amount: 1500,
    });
    expect(changedPlanLine(wedding, amount({ ...about, to: { percent: 10 } }))?.amount).toBe(1320);
    expect(changedPlanLine(wedding, stop(about))).toBeNull();
  });

  it("is outside a change that ends before the month it is paid", () => {
    const early = withPlanChanges([wedding], [stop({ ...about, toMonth: "2027-06" })]);
    expect(early.status.get("s1")).toBe("outside");
    expect(early.lines).toEqual([wedding]);
    const paid = withPlanChanges([wedding], [stop({ ...about, toMonth: "2027-07" })]);
    expect(paid.status.get("s1")).toBe("counted");
    expect(paid.lines).toEqual([]);
  });
});

describe("withPlanChanges", () => {
  it("gives the same lines back when nothing is changed", () => {
    expect(withPlanChanges([pay, rent], []).lines).toEqual([pay, rent]);
  });

  it("adds a line under an id no saved line has, and leaves the saved lines untouched", () => {
    const lines = [pay, rent];
    const before = structuredClone(lines);
    const result = withPlanChanges(lines, [added(), amount()]);
    expect(result.lines.map((line) => line.id)).toEqual(["linked:take-home", "rent", "plan:a1"]);
    expect(result.lines[2]).toEqual({
      id: "plan:a1",
      name: "Nursery",
      category: "bills",
      isIncome: false,
      isEssential: true,
      amount: 300,
      frequency: "monthly",
      startMonth: "2027-09",
      endMonth: null,
    });
    expect(lines).toEqual(before);
  });

  it("changes take-home pay whether it is found by what it reads or by its saved line", () => {
    const to = { amount: 1500, frequency: "monthly" } as const;
    for (const line of [{ link: "take_home" }, { entryId: "pay-row" }] as const) {
      const [changed] = withPlanChanges([pay, rent], [amount({ line, to })]).lines;
      expect(changed && budgetAmountInMonth(changed, "2027-06")).toBe(1500);
    }
  });

  it("makes two changes to one line in the order they were typed", () => {
    const [line] = withPlanChanges(
      [rent],
      [amount(), amount({ id: "c2", to: { percent: 10 }, fromMonth: "2027-09" })],
    ).lines;
    // 950 from June, then 950 x 1.1 = 1,045 from September.
    expect(line).toMatchObject({
      amount: 900,
      amountChanges: [
        { month: "2027-06", amount: 950 },
        { month: "2027-09", amount: 1045 },
      ],
    });
  });

  it("says which changes count, and counts no others", () => {
    const ended = { ...rent, id: "gym", endMonth: "2027-05" };
    const later = { ...rent, id: "car", startMonth: "2027-09" };
    const result = withPlanChanges(
      [ended, later],
      [
        amount({ id: "deleted", line: { entryId: "gone" } }),
        amount({ id: "ended", line: { entryId: "gym" } }),
        amount({ id: "lastMonth", line: { entryId: "gym" }, fromMonth: "2027-05" }),
        amount({ id: "early", line: { entryId: "car" }, toMonth: "2027-08" }),
        amount({ id: "firstMonth", line: { entryId: "car" }, toMonth: "2027-09" }),
      ],
    );
    expect(Object.fromEntries(result.status)).toEqual({
      deleted: "lineGone",
      ended: "outside",
      lastMonth: "counted",
      early: "outside",
      firstMonth: "counted",
    });
  });

  it("calls a line the plan took out outside, not deleted from the budget", () => {
    const line = { ...rent, startMonth: "2027-06" };
    const result = withPlanChanges([line], [stop(), amount()]);
    expect(result.lines).toEqual([]);
    expect(Object.fromEntries(result.status)).toEqual({ s1: "counted", c1: "outside" });
  });
});

describe("naming a line", () => {
  it("uses what take-home and housing read, and the saved id for the rest", () => {
    expect(planLineRef(pay)).toEqual({ link: "take_home" });
    expect(planLineRef({ ...rent, linked: "housing" })).toEqual({ link: "housing" });
    expect(planLineRef(rent)).toEqual({ entryId: "rent" });
    expect(planLineRef({ ...rent, linked: "debt", linkedRowId: "row" })).toEqual({
      entryId: "row",
    });
    expect(planLineRef({ ...rent, id: "plan:a1" })).toBeNull();
  });

  it("finds nothing for a line that is gone", () => {
    expect(planLineFor([pay, rent], { link: "housing" })).toBeUndefined();
    expect(planLineFor([pay, rent], { entryId: "rent" })).toBe(rent);
  });
});

describe("a change's months", () => {
  it("are real and in order", () => {
    expect(planChangeMonthsValid(amount({ toMonth: "2027-06" }))).toBe(true);
    expect(planChangeMonthsValid(amount({ toMonth: "2027-05" }))).toBe(false);
    expect(planChangeMonthsValid(amount({ fromMonth: "2027-13" }))).toBe(false);
    expect(planChangeMonthsValid(added({ endMonth: "soon" }))).toBe(false);
    expect(planChangeMonthsValid(added())).toBe(true);
  });
});
