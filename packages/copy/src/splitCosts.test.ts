import { describe, expect, it } from "vite-plus/test";
import {
  activityLine,
  costCount,
  paidByLine,
  paidLine,
  paysLine,
  peopleCount,
  SPLIT_CURRENCIES,
  splitCurrencyOptions,
  splitProblemLine,
} from "./splitCosts.js";

const money = (amount: number) => `£${amount.toFixed(2)}`;

describe("the Split costs words", () => {
  it("counts people and costs, one and many", () => {
    expect([peopleCount(1), peopleCount(4)]).toEqual(["1 person", "4 people"]);
    expect([costCount(0), costCount(1), costCount(1200)]).toEqual([
      "0 costs",
      "1 cost",
      "1,200 costs",
    ]);
  });

  it("speaks to the reader about their own payments", () => {
    expect(paidByLine("Sam", true)).toBe("paid by you");
    expect(paidByLine("Sam", false)).toBe("paid by Sam");
    expect(paysLine("Sam", "Priya", "from")).toBe("You pay Priya");
    expect(paysLine("Priya", "Sam", "to")).toBe("Priya pays you");
    expect(paysLine("Tom", "Priya", null)).toBe("Tom pays Priya");
    expect(paidLine("Sam", "Priya", "from")).toBe("You paid Priya");
    expect(paidLine("Priya", "Sam", "to")).toBe("Priya paid you");
    expect(paidLine("Tom", "Priya", null)).toBe("Tom paid Priya");
  });

  it("says why a cost cannot be split yet", () => {
    expect(splitProblemLine({ code: "total", left: 3 }, money)).toBe(
      "£3.00 is still to be shared out.",
    );
    expect(splitProblemLine({ code: "total", left: -1.5 }, money)).toBe(
      "That is £1.50 more than the cost.",
    );
    expect(splitProblemLine({ code: "nobody" }, money)).toBe("Choose at least one person.");
  });

  it("writes one line for each kind of activity", () => {
    const line = {
      by: "Sam",
      person: "Tom",
      what: "Dinner",
      money: "£50.00",
      changed: ["amount", "paidBy", "split"] as const,
    };
    const lines = (
      [
        "personAdded",
        "personLeft",
        "costAdded",
        "costChanged",
        "costDeleted",
        "costRestored",
        "paymentAdded",
        "paymentDeleted",
      ] as const
    ).map((kind) => activityLine({ ...line, kind }));
    expect(lines).toEqual([
      "Sam added Tom",
      "Tom left the group",
      "Sam added Dinner, £50.00",
      "Sam changed the amount, who paid and the split of Dinner. It was £50.00",
      "Sam deleted Dinner, £50.00",
      "Sam put back Dinner, £50.00",
      "Sam recorded a payment of £50.00",
      "Sam deleted a payment of £50.00",
    ]);
  });

  it("offers each currency once, and keeps one that is not on the list", () => {
    expect(new Set(SPLIT_CURRENCIES.map((c) => c.code)).size).toBe(SPLIT_CURRENCIES.length);
    expect(splitCurrencyOptions("GBP")).toHaveLength(SPLIT_CURRENCIES.length);
    expect(splitCurrencyOptions("XOF")[0]).toEqual({ value: "XOF", label: "XOF" });
  });
});
