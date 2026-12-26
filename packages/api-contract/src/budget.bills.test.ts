import { describe, expect, it } from "vite-plus/test";
import {
  BUDGET_BILL_PROBLEM,
  CreateBudgetEntryChangeRequest,
  CreateBudgetEntryRequest,
  UpdateBudgetEntryRequest,
} from "./domains/budget-requests.js";

const yearly = { category: "bills", name: "Car insurance", amount: 600, frequency: "annual" };
const once = { ...yearly, oneOff: true, startMonth: "2027-01", endMonth: "2027-08" };
const refusal = (line: object): string | undefined =>
  CreateBudgetEntryRequest.safeParse(line).error?.issues[0]?.message;

const takes = (field: object) =>
  CreateBudgetEntryChangeRequest.safeParse({ ...yearly, ...field }).success;

describe("yearly and one-off bills in a request", () => {
  it("accepts the months a yearly line is paid in, and a one-off with both its months", () => {
    const paid = { ...yearly, dueMonths: [3, 9] };
    expect(CreateBudgetEntryRequest.parse(paid)).toEqual(paid);
    expect(CreateBudgetEntryRequest.parse(once)).toEqual(once);
    expect(UpdateBudgetEntryRequest.parse({ amount: 1 })).toEqual({ amount: 1 });
    expect(UpdateBudgetEntryRequest.parse({ dueMonths: [3] })).toEqual({ dueMonths: [3] });
  });

  it("refuses a month that is not 1 to 12, and one named twice", () => {
    for (const dueMonths of [[0], [13], [1.5], ["3"]]) {
      expect(UpdateBudgetEntryRequest.safeParse({ dueMonths }).success).toBe(false);
    }
    expect(refusal({ ...yearly, dueMonths: [3, 3] })).toBe(BUDGET_BILL_PROBLEM.dueMonths);
  });

  it("refuses an add that contradicts itself, and says why", () => {
    const { dueMonthsYearly, oneOffMonths, oneOffPlain } = BUDGET_BILL_PROBLEM;
    expect(refusal({ ...yearly, frequency: "monthly", dueMonths: [3] })).toBe(dueMonthsYearly);
    expect(refusal({ ...once, dueMonths: [8] })).toBe(dueMonthsYearly);
    expect(refusal({ ...once, endMonth: null })).toBe(oneOffMonths);
    expect(refusal({ ...once, frequency: undefined })).toBe(oneOffPlain);
    expect(refusal({ ...once, amountChanges: [{ month: "2027-02", amount: 1 }] })).toBe(
      oneOffPlain,
    );
  });

  it("can be part of an assistant's change, by the same rules", () => {
    expect(takes({ dueMonths: [3] })).toBe(true);
    expect(takes({ dueMonths: [13] })).toBe(false);
    expect(takes({ oneOff: true })).toBe(false);
    expect(takes({ oneOff: true, startMonth: "2027-01", endMonth: "2027-06" })).toBe(true);
  });
});
