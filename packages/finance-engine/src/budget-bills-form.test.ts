// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  budgetFrequencyChoice,
  oneOffDraftFor,
  oneOffDraftProblems,
  oneOffFromDraft,
  repeatingLineUpdate,
  toggleDueMonth,
} from "./budget-bills-form.js";
import { budgetBillProblem } from "./budget-dates.js";
import { budgetRowMonthly } from "./picture/selectors/budget-totals.js";

const boiler = { amount: 2400, dueMonth: "2027-08", fromMonth: "2027-01" };

describe("how often a line is paid", () => {
  it("shows a one-off as once, though it is saved as yearly", () => {
    expect(budgetFrequencyChoice({ frequency: "annual", oneOff: true })).toBe("once");
    expect(budgetFrequencyChoice({ frequency: "annual", oneOff: false })).toBe("annual");
    expect(budgetFrequencyChoice({ frequency: "weekly" })).toBe("weekly");
  });

  it("takes the one-off's months away with it, and leaves another line's dates alone", () => {
    expect(repeatingLineUpdate({ oneOff: true }, "annual")).toEqual({
      frequency: "annual",
      oneOff: false,
      startMonth: null,
      endMonth: null,
    });
    expect(repeatingLineUpdate({ dueMonths: [3] }, "monthly")).toEqual({ frequency: "monthly" });
  });
});

describe("the one-off form", () => {
  it("saves a line the API takes, set aside over its months", () => {
    const values = oneOffFromDraft(boiler, false);
    expect(values).toEqual({
      amount: 2400,
      frequency: "annual",
      dueMonths: [],
      oneOff: true,
      startMonth: "2027-01",
      endMonth: "2027-08",
      amountChanges: [],
    });
    expect(values && budgetBillProblem(values)).toBeNull();
    // January to August is 8 months: 2,400 / 8 = 300.
    expect(values && budgetRowMonthly(values)).toBe(300);
  });

  it("counts money in only in the month it arrives, whatever the other field holds", () => {
    expect(oneOffFromDraft({ ...boiler, fromMonth: null }, true)).toMatchObject({
      startMonth: "2027-08",
      endMonth: "2027-08",
    });
    expect(oneOffFromDraft({ ...boiler, fromMonth: "2028-01" }, true)).toMatchObject({
      startMonth: "2027-08",
    });
  });

  it("names each thing that is missing, in the form's order", () => {
    const empty = { amount: null, dueMonth: null, fromMonth: null };
    expect(oneOffDraftProblems(empty, false)).toEqual(["amount", "dueMonth", "fromMonth"]);
    expect(oneOffDraftProblems(empty, true)).toEqual(["amount", "dueMonth"]);
    expect(oneOffDraftProblems({ ...boiler, amount: 0 }, false)).toEqual(["amount"]);
    expect(oneOffDraftProblems({ ...boiler, fromMonth: "2027-09" }, false)).toEqual([
      "fromAfterDue",
    ]);
    expect(oneOffDraftProblems({ ...boiler, fromMonth: "2027-08" }, false)).toEqual([]);
    expect(oneOffFromDraft({ ...boiler, dueMonth: null }, false)).toBeNull();
  });

  it("starts from a saved one-off, and from this month for any other line", () => {
    const saved = { oneOff: true, startMonth: "2027-01", endMonth: "2027-08" };
    expect(oneOffDraftFor(saved, 2400, "2026-12")).toEqual(boiler);
    expect(oneOffDraftFor({ startMonth: "2027-01", endMonth: "2027-08" }, 0, "2026-12")).toEqual({
      amount: null,
      dueMonth: null,
      fromMonth: "2026-12",
    });
  });
});

describe("the months a yearly line is paid in", () => {
  it("adds and takes out a month, in calendar order", () => {
    expect(toggleDueMonth([3, 12], 9)).toEqual([3, 9, 12]);
    expect(toggleDueMonth([3, 9, 12], 9)).toEqual([3, 12]);
  });
});
