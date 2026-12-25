import type {
  GoalOrderChange,
  GoalOrderRow,
  GoalOrderTime,
} from "@flump/finance-engine/goals-in-order";
import { describe, expect, it } from "vite-plus/test";
import { PROMO_REVERT_ASSUMED_LINE } from "./debt.js";
import {
  assumedRateText,
  eachMonthText,
  goalOrderBlockText,
  goalOrderLines,
  goalOrderMoved,
  goalOrderTimeText,
  goalsWithoutAmountText,
  monthsLaterText,
  paidNowText,
} from "./goalsInOrder.js";

const month = (months: number, year: number, assumedRate = false): GoalOrderTime => ({
  status: "months",
  months,
  reachBy: { month: 2, year },
  assumedRate,
});
const card: GoalOrderRow["item"] = {
  kind: "debt",
  id: "card",
  name: "Card",
  accountId: "card",
  paidNow: 50,
  ownDate: "2028-06-01",
  inBudget: true,
  owed: 1200,
  apr: 0,
  dealEnds: null,
};
const row = (over: Partial<GoalOrderRow> = {}): GoalOrderRow => ({
  item: card,
  now: month(24, 2029),
  inOrder: month(14, 2028),
  ...over,
});

const unsure = (...names: Array<string>) =>
  goalOrderBlockText({
    reason: "payment-not-in-budget",
    items: names.map((name) => ({ kind: "debt", id: name, name })),
  });

describe("what is left", () => {
  it.each([
    [95, "Your budget leaves £95 each month."],
    [95.5, "Your budget leaves £95.50 each month."],
    [0, "Your budget leaves nothing each month, so each one is shown at what you pay now."],
  ])("%s", (amount, text) => {
    expect(eachMonthText(amount)).toBe(text);
  });

  it("names what stops the months from being worked out", () => {
    expect(goalOrderBlockText({ reason: "left-over-not-set", names: ["Rent"] })).toBe(
      "Rent is not set in your budget, so what is left each month is not known.",
    );
    expect(goalOrderBlockText({ reason: "left-over-not-set", names: ["Rent", "Food"] })).toMatch(
      /^Rent and Food are not set/,
    );
    expect(goalOrderBlockText({ reason: "left-over-not-set", names: [] })).toMatch(
      /^Part of your budget is not set/,
    );
    expect(unsure("Card")).toMatch(/the payment to Card, so/);
    expect(unsure("Card", "Loan", "Car")).toMatch(/the payments to Card, Loan and Car, so/);
  });
});

describe("a row", () => {
  it("gives each month its own label", () => {
    expect(goalOrderLines(row(), null)).toEqual([
      { label: "In this order", value: "February 2028" },
      { label: "At what you pay now", value: "February 2029" },
      { label: "Your own date", value: "June 2028" },
    ]);
  });

  it("sets an order being tried beside the saved one", () => {
    const change: GoalOrderChange = {
      item: card,
      saved: month(9, 2027),
      tried: month(14, 2028),
      monthsLater: 5,
    };
    expect(goalOrderLines(row(), change).slice(0, 2)).toEqual([
      { label: "In this order", value: "February 2028", change: "5 months later" },
      { label: "In your saved order", value: "February 2027" },
    ]);
  });

  it("gives only what is paid now while the order has no months", () => {
    const lines = goalOrderLines(row({ inOrder: null, item: { ...card, ownDate: null } }), null);
    expect(lines).toEqual([{ label: "At what you pay now", value: "February 2029" }]);
  });

  it("says why there is no month", () => {
    expect(goalOrderTimeText({ status: "no-estimate" })).toBe("No estimate");
    expect(goalOrderTimeText({ status: "no-rate" })).toBe("Rate not set");
    expect(goalOrderTimeText({ status: "waits", on: "Card" })).toBe("Waits for a rate on Card");
  });

  it("says what is paid in now, and never £0", () => {
    expect(paidNowText(50)).toBe("£50 a month is paid now.");
    expect(paidNowText(0)).toBe("Nothing is paid in now.");
  });
});

it.each([
  [-6, "6 months earlier"],
  [-1, "1 month earlier"],
  [0, "Same month"],
  [5, "5 months later"],
])("%s months later reads %s", (months, text) => {
  expect(monthsLaterText(months)).toBe(text);
});

it("says when a rate was assumed", () => {
  expect(assumedRateText([row()])).toBe("");
  expect(assumedRateText([row({ inOrder: month(14, 2028, true) })])).toBe(
    PROMO_REVERT_ASSUMED_LINE,
  );
});

it("names the goals with no amount", () => {
  expect(goalsWithoutAmountText({ withoutAmount: [] })).toBe("");
  expect(goalsWithoutAmountText({ withoutAmount: ["Sofa"] })).toMatch(/^Sofa has no amount/);
  expect(goalsWithoutAmountText({ withoutAmount: ["Sofa", "Trip"] })).toMatch(
    /^Sofa and Trip have no amount/,
  );
});

it("says where one went", () => {
  const order = [{ kind: "goal", id: "trip" } as const, card];
  expect(goalOrderMoved(card, "down", order)).toBe("Card is now 2 of 2.");
  expect(goalOrderMoved(card, "take-out", order.slice(0, 1))).toBe("Card taken out of the order.");
});
