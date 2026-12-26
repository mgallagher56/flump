import { describe, expect, it } from "vite-plus/test";
import {
  CreateBudgetEntryChangeRequest,
  CreateBudgetEntryRequest,
  UpdateBudgetEntryRequest,
} from "./domains/budget-requests.js";

const rent = { category: "housing", name: "Rent", amount: 900 };

describe("the day a cost is paid in a request", () => {
  it("accepts 1 to 31, and null to take it off", () => {
    for (const paymentDay of [1, 31, null]) {
      expect(UpdateBudgetEntryRequest.parse({ paymentDay })).toEqual({ paymentDay });
    }
    expect(CreateBudgetEntryRequest.parse({ ...rent, paymentDay: 1 }).paymentDay).toBe(1);
    expect(CreateBudgetEntryRequest.parse(rent)).toEqual(rent);
  });

  it("refuses anything that is not a day of the month", () => {
    for (const paymentDay of [0, 32, 1.5, "1"]) {
      expect(UpdateBudgetEntryRequest.safeParse({ paymentDay }).success).toBe(false);
    }
  });

  it("is not part of an assistant's change: the person says when a cost is paid", () => {
    expect(CreateBudgetEntryChangeRequest.safeParse(rent).success).toBe(true);
    expect(CreateBudgetEntryChangeRequest.safeParse({ ...rent, paymentDay: 1 }).success).toBe(
      false,
    );
  });
});
