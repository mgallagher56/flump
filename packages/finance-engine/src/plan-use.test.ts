import { describe, expect, it } from "vite-plus/test";
import type { PlanAddedLine, PlanAmountChange, PlanStop } from "./plan-change.js";
import { hasEarlierLineChange, planChangeUse } from "./plan-use.js";
import type { SavedBudgetLine } from "./plan-use.js";

const rent: SavedBudgetLine = {
  id: "rent",
  name: "Rent",
  category: "housing",
  amount: 900,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  startMonth: null,
  endMonth: null,
  amountChanges: [],
};
const car: PlanAddedLine = {
  id: "a",
  kind: "add",
  name: "Car",
  category: "expenses",
  isIncome: false,
  isEssential: false,
  amount: 4000,
  frequency: "monthly",
  startMonth: "2027-04",
  endMonth: "2027-04",
};
const stop = (over: Partial<PlanStop> = {}): PlanStop => ({
  id: "s",
  kind: "stop",
  line: { entryId: "rent" },
  lineName: "Rent",
  fromMonth: "2027-06",
  toMonth: null,
  ...over,
});

describe("planChangeUse", () => {
  it("adds a cost paid once as one, where the budget can hold it", () => {
    const { id: _id, kind: _kind, ...line } = car;
    expect(planChangeUse(car, [], true)).toEqual({
      kind: "add",
      line: { ...line, frequency: "annual", oneOff: true },
    });
    expect(planChangeUse(car, [], false)).toEqual({
      kind: "add",
      line: { ...line, oneOff: false },
    });
  });

  it("keeps a line that runs for longer, or is not monthly, as it was typed", () => {
    for (const over of [
      { endMonth: "2027-05" },
      { endMonth: null },
      { frequency: "weekly" },
    ] as const) {
      const use = planChangeUse({ ...car, ...over }, [], true);
      expect(use).toMatchObject({
        kind: "add",
        line: { frequency: "monthly", oneOff: false, ...over },
      });
    }
  });

  it("fills in a pause as £0 and then the old amount", () => {
    expect(planChangeUse(stop({ toMonth: "2027-07" }), [rent], true)).toEqual({
      kind: "edit",
      entryId: "rent",
      values: {
        amount: 900,
        endMonth: null,
        amountChanges: [
          { month: "2027-06", amount: 0 },
          { month: "2027-08", amount: 900 },
        ],
      },
    });
  });

  it("fills in a last month for a line that stops", () => {
    expect(planChangeUse(stop(), [rent], true)).toMatchObject({
      values: { amount: 900, endMonth: "2027-05", amountChanges: [] },
    });
  });

  it("leaves out saved amounts from after the last month", () => {
    const rising = {
      ...rent,
      amountChanges: [
        { month: "2027-03", amount: 950 },
        { month: "2027-10", amount: 1000 },
      ],
    };
    expect(planChangeUse(stop(), [rising], true)).toMatchObject({
      values: { endMonth: "2027-05", amountChanges: [{ month: "2027-03", amount: 950 }] },
    });
  });

  it("fills in a new amount to the penny", () => {
    const { toMonth, fromMonth, id, line } = stop();
    const use = planChangeUse(
      {
        id,
        line,
        lineName: "Rent",
        fromMonth,
        toMonth,
        kind: "amount",
        to: { amount: 950, frequency: "monthly" },
      },
      [{ ...rent, frequency: "weekly" }],
      true,
    );
    // 950 x 12 / 52 = 219.2307...
    expect(use).toMatchObject({
      values: { amountChanges: [{ month: "2027-06", amount: 219.23 }] },
    });
  });

  it("does not edit a line that would never count", () => {
    const later = { ...rent, startMonth: "2027-06" };
    expect(planChangeUse(stop(), [later], true)).toEqual({ kind: "remove", entryId: "rent" });
  });

  it("does not edit a line paid in set months into one that counts every month", () => {
    const yearly = { ...rent, amount: 1200, frequency: "annual", dueMonths: [1] };
    const change = (to: PlanAmountChange["to"]): PlanAmountChange => ({
      id: "c",
      kind: "amount",
      line: { entryId: "rent" },
      lineName: "Rent",
      to,
      fromMonth: "2027-06",
      toMonth: null,
    });
    expect(planChangeUse(change({ amount: 200, frequency: "monthly" }), [yearly], true)).toEqual({
      kind: "newTiming",
      entryId: "rent",
    });
    expect(planChangeUse(change({ percent: 10 }), [yearly], true)).toMatchObject({
      kind: "edit",
      values: { amountChanges: [{ month: "2027-06", amount: 1320 }] },
    });
  });

  it("points to where a linked figure is kept", () => {
    const pay = stop({ line: { link: "take_home" } });
    expect(planChangeUse(pay, [rent], true)).toEqual({ kind: "elsewhere", link: "take_home" });
    const linked = { ...rent, linkKind: "debt" };
    expect(planChangeUse(stop(), [linked], true)).toEqual({ kind: "elsewhere", link: "debt" });
  });

  it("says when the line is no longer in the budget", () => {
    expect(planChangeUse(stop(), [{ ...rent, id: "other" }], true)).toEqual({ kind: "gone" });
  });
});

describe("hasEarlierLineChange", () => {
  const up: PlanAmountChange = {
    id: "up",
    kind: "amount",
    line: { entryId: "rent" },
    lineName: "Rent",
    to: { percent: 10 },
    fromMonth: "2027-01",
    toMonth: null,
  };
  const other = stop({ id: "other", line: { entryId: "gym" } });

  it("is true only for a later change to a line the plan has already changed", () => {
    const changes = [car, other, up, stop()];
    expect(changes.map((change) => hasEarlierLineChange(change, changes))).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it("is false once the earlier change has left the plan", () => {
    expect(hasEarlierLineChange(stop(), [car, stop()])).toBe(false);
  });
});
