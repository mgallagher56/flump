import { describe, expect, it } from "vite-plus/test";
import {
  addBudgetMonths,
  budgetAmountInMonth,
  budgetAmountUpdate,
  budgetDatesProblem,
  budgetLinesInMonth,
  budgetLineTiming,
  isBudgetMonth,
  sortedAmountChanges,
} from "./budget-dates.js";

const change = (month: string, amount = 1) => ({ month, amount });

describe("isBudgetMonth", () => {
  it("takes a real month and nothing else", () => {
    expect(["2026-01", "2026-12", "1999-10"].filter(isBudgetMonth)).toHaveLength(3);
    for (const value of [
      "2026-00",
      "2026-13",
      "2026-1",
      "26-01",
      "2026-01-01",
      "x2026-01",
      ["2026-01"],
      "0999-01",
      "",
      null,
      202_601,
    ]) {
      expect(isBudgetMonth(value)).toBe(false);
    }
  });
});

describe("addBudgetMonths", () => {
  it("steps across the year end both ways", () => {
    expect(addBudgetMonths("2026-12", 1)).toBe("2027-01");
    expect(addBudgetMonths("2027-01", -1)).toBe("2026-12");
    expect(addBudgetMonths("2026-11", 14)).toBe("2028-01");
    expect(addBudgetMonths("2026-06", 0)).toBe("2026-06");
  });
});

describe("budgetDatesProblem", () => {
  it("accepts no dates, one month, and changes inside the line's months", () => {
    expect(budgetDatesProblem({})).toBeNull();
    expect(budgetDatesProblem({ startMonth: null, endMonth: null, amountChanges: [] })).toBeNull();
    expect(budgetDatesProblem({ startMonth: "2027-03", endMonth: "2027-03" })).toBeNull();
    // The month after the first, and the last month itself, are the two edges.
    expect(
      budgetDatesProblem({
        startMonth: "2027-01",
        endMonth: "2027-06",
        amountChanges: [change("2027-06"), change("2027-02")],
      }),
    ).toBeNull();
  });

  it("names what is wrong", () => {
    expect(budgetDatesProblem({ startMonth: "2027-13" })).toBe("month");
    expect(budgetDatesProblem({ endMonth: "soon" })).toBe("month");
    expect(budgetDatesProblem({ amountChanges: [change("2027-1")] })).toBe("month");
    expect(budgetDatesProblem({ startMonth: "2027-04", endMonth: "2027-03" })).toBe("order");
    expect(budgetDatesProblem({ startMonth: "2027-01", amountChanges: [change("2027-01")] })).toBe(
      "changeOutside",
    );
    expect(budgetDatesProblem({ endMonth: "2027-06", amountChanges: [change("2027-07")] })).toBe(
      "changeOutside",
    );
    expect(budgetDatesProblem({ amountChanges: [change("2027-06"), change("2027-06", 2)] })).toBe(
      "changeTwice",
    );
  });
});

describe("a line in a month", () => {
  it("counts its first and last months in full", () => {
    const nursery = { startMonth: "2026-09", endMonth: "2027-08" };
    expect(budgetLineTiming(nursery, "2026-08")).toBe("upcoming");
    expect(budgetLineTiming(nursery, "2026-09")).toBe("running");
    expect(budgetLineTiming(nursery, "2027-08")).toBe("running");
    expect(budgetLineTiming(nursery, "2027-09")).toBe("ended");
    expect(budgetLineTiming({}, "2026-09")).toBe("running");
  });

  it("takes the latest change on or before the month, in any order saved", () => {
    const rent = {
      amount: 900,
      amountChanges: [change("2028-04", 1000), change("2027-04", 950), change("2029-04", 1100)],
    };
    expect(budgetAmountInMonth(rent, "2027-03")).toBe(900);
    expect(budgetAmountInMonth(rent, "2027-04")).toBe(950);
    expect(budgetAmountInMonth(rent, "2028-03")).toBe(950);
    expect(budgetAmountInMonth(rent, "2028-04")).toBe(1000);
    expect(budgetAmountInMonth(rent, "2029-04")).toBe(1100);
    expect(sortedAmountChanges(rent.amountChanges).map((c) => c.month)).toEqual([
      "2027-04",
      "2028-04",
      "2029-04",
    ]);
  });

  it("keeps an undated line as the same object, and drops the changes it has worked out", () => {
    const plain = { id: "food", amount: 300 };
    const rent = { id: "rent", amount: 900, amountChanges: [{ month: "2027-04", amount: 950 }] };
    const ended = { id: "gym", amount: 30, endMonth: "2027-03" };
    const rows = budgetLinesInMonth([plain, rent, ended], "2027-04");
    expect(rows).toEqual([plain, { id: "rent", amount: 950, amountChanges: [] }]);
    expect(rows[0]).toBe(plain);
    const none = { ...plain, amountChanges: [] };
    expect(budgetLinesInMonth([none], "2027-04")[0]).toBe(none);
  });
});

describe("budgetAmountUpdate", () => {
  const rent = {
    amountChanges: [
      { month: "2027-09", amount: 950 },
      { month: "2027-04", amount: 900 },
    ],
  };

  it("writes the line's own amount until its first change is in force", () => {
    expect(budgetAmountUpdate(rent, "2027-03", 800)).toEqual({ amount: 800 });
    expect(budgetAmountUpdate({}, "2027-03", 800)).toEqual({ amount: 800 });
  });

  it("writes the change in force, and leaves the others as they are", () => {
    expect(budgetAmountUpdate(rent, "2027-04", 910)).toEqual({
      amountChanges: [
        { month: "2027-04", amount: 910 },
        { month: "2027-09", amount: 950 },
      ],
    });
    expect(budgetAmountUpdate(rent, "2028-01", 999)).toEqual({
      amountChanges: [
        { month: "2027-04", amount: 900 },
        { month: "2027-09", amount: 999 },
      ],
    });
  });
});
