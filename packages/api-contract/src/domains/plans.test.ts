import { describe, expect, it } from "vite-plus/test";
import {
  CreateBudgetEntryChangeRequest,
  CreateBudgetEntryRequest,
  UpdateBudgetEntryRequest,
} from "./budget-requests.js";
import { SavePlanRequest } from "./plans.js";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const add = {
  id: uuid(1),
  kind: "add",
  name: "Boiler",
  category: "housing",
  isIncome: false,
  isEssential: true,
  amount: 2500,
  frequency: "monthly",
  startMonth: "2027-03",
  endMonth: "2027-03",
};
const amount = {
  id: uuid(2),
  kind: "amount",
  line: { link: "housing" },
  lineName: "Rent",
  to: { percent: 10 },
  fromMonth: "2027-06",
  toMonth: null,
};
const stop = {
  id: uuid(3),
  kind: "stop",
  line: { entryId: uuid(9) },
  lineName: "Nursery",
  fromMonth: "2027-06",
  toMonth: "2027-08",
};
const saves = (changes: Array<object>, name = "New boiler") =>
  SavePlanRequest.safeParse({ name, changes }).success;

describe("saving a plan", () => {
  it("takes each kind of change, and trims the name", () => {
    expect(SavePlanRequest.parse({ name: " New boiler ", changes: [add, amount, stop] })).toEqual({
      name: "New boiler",
      changes: [add, amount, stop],
    });
  });

  it("takes 1 to 20 changes, each with an id of its own", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...add, id: uuid(i) }));
    expect([0, 1, 20, 21].map((n) => saves(many(n)))).toEqual([false, true, true, false]);
    expect(saves([add, { ...stop, id: add.id }])).toBe(false);
  });

  it("takes a name of up to 60 characters", () => {
    expect(["", "a".repeat(60), "a".repeat(61)].map((name) => saves([add], name))).toEqual([
      false,
      true,
      false,
    ]);
  });

  it("refuses a last month before the first", () => {
    expect(saves([{ ...stop, toMonth: "2027-05" }])).toBe(false);
    expect(saves([{ ...stop, toMonth: "2027-06" }])).toBe(true);
    expect(saves([{ ...add, endMonth: "2027-02" }])).toBe(false);
  });

  it("takes a percentage from 100% less to 1,000% more, but not 0", () => {
    const percents = [-100.5, -100, 0, 0.5, 1000, 1001];
    expect(percents.map((percent) => saves([{ ...amount, to: { percent } }]))).toEqual([
      false,
      true,
      false,
      true,
      true,
      false,
    ]);
  });

  it("refuses a line named two ways, and fields it does not know", () => {
    expect(saves([{ ...stop, line: { entryId: uuid(9), link: "housing" } }])).toBe(false);
    expect(saves([{ ...stop, line: { link: "savings" } }])).toBe(false);
    expect(saves([{ ...stop, result: 12 }])).toBe(false);
  });
});

describe("a budget save that uses a plan's change", () => {
  const line = { category: "housing", name: "Boiler", amount: 2500 };
  const fromPlan = { planId: uuid(7), changeId: uuid(1) };

  it("names the change on a new line and on an edit", () => {
    expect(CreateBudgetEntryRequest.parse({ ...line, fromPlan }).fromPlan).toEqual(fromPlan);
    expect(UpdateBudgetEntryRequest.parse({ amount: 12, fromPlan }).fromPlan).toEqual(fromPlan);
  });

  it("is not open to an AI app's change", () => {
    expect(CreateBudgetEntryChangeRequest.safeParse(line).success).toBe(true);
    expect(CreateBudgetEntryChangeRequest.safeParse({ ...line, fromPlan }).success).toBe(false);
  });
});
