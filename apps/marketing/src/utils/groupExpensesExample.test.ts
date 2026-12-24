// @vitest-environment node
import { splitBillTool } from "@flump/finance-engine/calculators";
import { convertCost, groupBalances, settleUp, splitCost } from "@flump/finance-engine/split-costs";
import { describe, expect, it } from "vite-plus/test";
import {
  EXAMPLE_BILL,
  EXAMPLE_FOREIGN_COST,
  EXAMPLE_SPLITS,
  EXAMPLE_TRIP,
} from "./groupExpensesExample";

const PEOPLE = EXAMPLE_TRIP.balances.map((person) => person.id);

/** The trip's costs split equally by the app's own function. */
const costs = EXAMPLE_TRIP.costs.map(({ what, amount, paidBy }) => {
  const split = splitCost({
    costId: what,
    amount,
    method: "equal",
    people: PEOPLE.map((personId) => ({ personId })),
  });
  if (!split.ok) {
    throw new Error(`${what} does not split`);
  }
  return { paidBy, amount, parts: split.parts };
});

describe("the example trip agrees with what the app works out", () => {
  const worked = groupBalances(PEOPLE, costs, []);

  it("adds up, and each person's cost is an equal part", () => {
    // 360 + 90 + 30 = 480, and 480 / 3 = 160.
    expect(EXAMPLE_TRIP.total).toBe(480);
    expect(costs.reduce((sum, cost) => sum + cost.amount, 0)).toBe(EXAMPLE_TRIP.total);
    expect(worked.map((person) => person.cost)).toEqual(PEOPLE.map(() => EXAMPLE_TRIP.each));
  });

  it("shows the balances the costs give", () => {
    // Paid less 160: 360 - 160 = 200, 90 - 160 = -70, 30 - 160 = -130.
    expect(EXAMPLE_TRIP.balances.map((person) => person.balance)).toEqual([200, -70, -130]);
    expect(worked.map(({ personId, balance }) => [personId, balance])).toEqual(
      EXAMPLE_TRIP.balances.map(({ id, balance }) => [id, balance]),
    );
  });

  it("shows the payments the app would suggest, in its order", () => {
    expect(settleUp(worked)).toEqual(
      EXAMPLE_TRIP.payments.map(({ from, to, amount }) => ({ from: from.id, to: to.id, amount })),
    );
  });
});

describe("the other examples agree with what the app works out", () => {
  // The app saves percentages as shares: 50, 25 and 25 of 360 are 180, 90 and 90.
  const shares = [50, 25, 25];

  it.each(EXAMPLE_SPLITS)("$title", ({ id, what, amount, parts }) => {
    const split = splitCost({
      costId: what,
      amount,
      method: id === "percentages" ? "shares" : id,
      people: parts.map((part, index) => ({
        personId: part.id,
        shares: shares[index],
        amount: part.amount,
      })),
    });
    expect(split).toEqual({
      ok: true,
      parts: parts.map((part) => ({ personId: part.id, amount: part.amount })),
    });
  });

  it("the cost in euros", () => {
    const { euros, rate, pounds } = EXAMPLE_FOREIGN_COST;
    // 50 x 0.87 = 43.50. The app keeps the rate the other way round, to six places: 1 / 0.87.
    expect(pounds).toBe(43.5);
    expect(convertCost(euros, Number((1 / rate).toFixed(6)))).toBe(pounds);
  });

  it("the single bill", () => {
    const { bill, tipPercent, people, each } = EXAMPLE_BILL;
    // 96 + 9.60 = 105.60, and 105.60 / 4 = 26.40 with no odd pennies.
    expect(each).toBe(26.4);
    expect(splitBillTool({ bill, tipPercent, people })).toMatchObject({ each, payOneMore: 0 });
  });
});
