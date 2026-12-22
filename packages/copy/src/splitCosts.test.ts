import { describe, expect, it } from "vite-plus/test";
import {
  splitRefusedLine,
  splitPersonName,
  SPLIT_REFUSED,
  SPLIT_PERSON_IN_USE,
  SPLIT_PAYMENT_RECORDED,
  SPLIT_GROUP_REFUSED,
  moneyIn,
  groupBalanceWord,
  amountProblem,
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

describe("the Group expenses words", () => {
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

describe("the lines worked out from a figure or an answer", () => {
  it("writes pennies in the group's own currency", () => {
    expect(moneyIn("GBP")(35)).toBe("£35.00");
    expect(moneyIn("EUR")(1234.5)).toBe("€1,234.50");
  });

  it("calls a person by their name, or a former member once it is gone", () => {
    expect(splitPersonName({ name: "Tom" })).toBe("Tom");
    expect(splitPersonName({ name: null })).toBe("Former member");
    expect(splitPersonName(undefined)).toBe("Former member");
  });

  it("puts a word to a group's figure", () => {
    expect(groupBalanceWord(35, 2)).toBe("You are owed");
    expect(groupBalanceWord(-5, 2)).toBe("You owe");
    expect(groupBalanceWord(0, 2)).toBe("Settled");
    expect(groupBalanceWord(0, 0)).toBe("No costs yet");
  });

  it("asks for a whole number of pennies above zero and below the limit", () => {
    expect(amountProblem(0.01)).toBeUndefined();
    expect(amountProblem(9_999_999_999.99)).toBeUndefined();
    for (const wrong of [null, 0, -1, 1.005]) {
      expect(amountProblem(wrong)).toBe("Enter an amount above zero, such as 12.50.");
    }
    expect(amountProblem(10_000_000_000)).toBe("Enter an amount below 10,000,000,000.");
  });

  it("says why a save was refused in words that fit it", () => {
    expect(splitRefusedLine("create-group", 409)).toBe(SPLIT_GROUP_REFUSED);
    expect(splitRefusedLine("remove-person", 409)).toBe(SPLIT_PERSON_IN_USE);
    expect(splitRefusedLine("add-payment", 409)).toBe(SPLIT_PAYMENT_RECORDED);
    // Any other answer, or any other change, has the plain line.
    expect(splitRefusedLine("remove-person", 404)).toBe(SPLIT_REFUSED);
    expect(splitRefusedLine("add-payment", 400)).toBe(SPLIT_REFUSED);
    expect(splitRefusedLine("add-cost", 409)).toBe(SPLIT_REFUSED);
    expect(splitRefusedLine(undefined, 400)).toBe(SPLIT_REFUSED);
  });
});
