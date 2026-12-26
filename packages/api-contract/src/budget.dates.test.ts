import { MAX_BUDGET_AMOUNT_CHANGES } from "@flump/finance-engine/budget-dates";
import { describe, expect, it } from "vite-plus/test";
import {
  BUDGET_DATES_PROBLEM,
  CreateBudgetEntryChangeRequest,
  CreateBudgetEntryRequest,
  UpdateBudgetEntryRequest,
} from "./domains/budget-requests.js";

const line = { category: "childcare", name: "Nursery", amount: 600 };
const message = (dates: object): string | undefined =>
  UpdateBudgetEntryRequest.safeParse(dates).error?.issues[0]?.message;

const changes = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ month: `${2027 + i}-01`, amount: i }));

describe("budget line dates in a request", () => {
  it("accepts a start, an end and changes between them, and each cleared", () => {
    const dates = {
      startMonth: "2027-01",
      endMonth: "2028-08",
      amountChanges: [
        { month: "2027-02", amount: 500 },
        { month: "2028-08", amount: 0 },
      ],
    };
    expect(CreateBudgetEntryRequest.parse({ ...line, ...dates })).toEqual({ ...line, ...dates });
    const cleared = { startMonth: null, endMonth: null, amountChanges: [] };
    expect(UpdateBudgetEntryRequest.parse(cleared)).toEqual(cleared);
    // Left out stays left out: the server then keeps the saved dates.
    expect(UpdateBudgetEntryRequest.parse({ amount: 1 })).toEqual({ amount: 1 });
  });

  it("refuses a value that is not a month", () => {
    for (const startMonth of ["2027-13", "2027-1", "2027-01-01", ""]) {
      expect(UpdateBudgetEntryRequest.safeParse({ startMonth }).success, startMonth).toBe(false);
    }
  });

  it("refuses dates that contradict each other, on an add and an edit, and says why", () => {
    const backwards = { startMonth: "2027-02", endMonth: "2027-01" };
    expect(message(backwards)).toBe(BUDGET_DATES_PROBLEM.order);
    expect(CreateBudgetEntryRequest.safeParse({ ...line, ...backwards }).success).toBe(false);
    const change = { month: "2027-03", amount: 1 };
    expect(message({ startMonth: "2027-03", amountChanges: [change] })).toBe(
      BUDGET_DATES_PROBLEM.changeOutside,
    );
    expect(message({ amountChanges: [change, change] })).toBe(BUDGET_DATES_PROBLEM.changeTwice);
  });

  it(`holds up to ${MAX_BUDGET_AMOUNT_CHANGES} changes of amount`, () => {
    expect(message({ amountChanges: changes(MAX_BUDGET_AMOUNT_CHANGES) })).toBeUndefined();
    expect(message({ amountChanges: changes(MAX_BUDGET_AMOUNT_CHANGES + 1) })).toBeDefined();
  });

  it("can be part of an assistant's change, by the same rules", () => {
    const from = { ...line, startMonth: "2027-01" };
    expect(CreateBudgetEntryChangeRequest.safeParse(from).success).toBe(true);
    expect(CreateBudgetEntryChangeRequest.safeParse({ ...from, endMonth: "2026-12" }).success).toBe(
      false,
    );
  });
});
