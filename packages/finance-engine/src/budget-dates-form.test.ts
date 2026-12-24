import { describe, expect, it } from "vite-plus/test";
import {
  budgetDatesDraftProblems,
  budgetYearChoices,
  firstBudgetDatesProblem,
  pickBudgetMonth,
} from "./budget-dates-form.js";

describe("budgetDatesDraftProblems", () => {
  it("names each field that stops the save, and the first one the form shows", () => {
    const drafts = [
      { key: 1, month: "2027-04", amount: null },
      { key: 2, month: "2027-04", amount: 20 },
      { key: 3, month: null, amount: 30 },
      { key: 4, month: "2029-01", amount: 40 },
    ];
    const problems = budgetDatesDraftProblems("2027-01", "2027-12", drafts);
    expect(problems.end).toBeNull();
    expect([...problems.amounts]).toEqual([1]);
    expect([...problems.months]).toEqual([
      [2, "changeTwice"],
      [3, "month"],
      [4, "changeOutside"],
    ]);
    expect(firstBudgetDatesProblem(problems, drafts)).toEqual({ field: "amount", key: 1 });
  });

  it("says a last month before the first once, on the last month", () => {
    const drafts = [{ key: 1, month: "2027-04", amount: 10 }];
    const problems = budgetDatesDraftProblems("2027-05", "2027-01", drafts);
    expect(problems.end).toBe("order");
    expect(problems.months.size).toBe(0);
    expect(firstBudgetDatesProblem(problems, drafts)).toEqual({ field: "end" });
  });

  it("finds nothing wrong with dates left empty", () => {
    expect(firstBudgetDatesProblem(budgetDatesDraftProblems(null, null, []), [])).toBeNull();
  });
});

describe("picking a month", () => {
  it("fills in the year the month next falls in, and keeps a year already chosen", () => {
    expect(pickBudgetMonth("11", null, "2026-12")).toBe("2027-11");
    expect(pickBudgetMonth("12", null, "2026-12")).toBe("2026-12");
    expect(pickBudgetMonth("03", "2030-06", "2026-12")).toBe("2030-03");
  });

  it("moves a cost still to come to next year when the month picked would be past", () => {
    expect(pickBudgetMonth("01", "2026-12", "2026-12", true)).toBe("2027-01");
    expect(pickBudgetMonth("01", "2025-06", "2026-12", true)).toBe("2025-01");
    expect(pickBudgetMonth("12", "2026-01", "2026-06", true)).toBe("2026-12");
    expect(pickBudgetMonth("11", "2026-12", "2026-12")).toBe("2026-11");
  });

  it("offers ten years back to thirty ahead, with a saved year outside them", () => {
    const years = budgetYearChoices(null, "2026-12");
    expect([years[0], years.at(-1)]).toEqual(["2016", "2056"]);
    expect(budgetYearChoices("2009-01", "2026-12")[0]).toBe("2009");
    expect(budgetYearChoices("2061-01", "2026-12").at(-1)).toBe("2061");
  });
});
