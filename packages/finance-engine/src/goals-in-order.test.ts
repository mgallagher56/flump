import { describe, expect, it } from "vite-plus/test";
import { selectPayoffGoal } from "./debt-payoff-goal.js";
import {
  compareGoalOrders,
  currentGoalOrder,
  goalOrderToKeep,
  goalOrderFactsFromRows,
  moveInGoalOrder,
  sameGoalOrder,
  selectGoalsInOrder,
} from "./goals-in-order.js";
import type {
  GoalOrderDebt,
  GoalOrderEntry,
  GoalOrderFacts,
  GoalOrderGoal,
  GoalOrderTime,
} from "./goals-in-order.js";
import { selectSavingsGoals } from "./savings-goals.js";

const today = new Date("2026-12-24T12:00:00Z");

const debt = (over: Partial<GoalOrderDebt> = {}): GoalOrderDebt => ({
  kind: "debt",
  id: "card",
  name: "Card",
  accountId: "card",
  paidNow: 50,
  ownDate: null,
  inBudget: true,
  owed: 1200,
  apr: 0,
  dealEnds: null,
  ...over,
});
const goal = (over: Partial<GoalOrderGoal> = {}): GoalOrderGoal => ({
  kind: "goal",
  id: "holiday",
  name: "Holiday",
  accountId: "a1",
  paidNow: 25,
  ownDate: null,
  inBudget: true,
  target: 1500,
  balance: 600,
  rate: 0,
  ...over,
});
const fund = goal({
  id: "fund",
  name: "Fund",
  accountId: "a2",
  paidNow: 0,
  target: 3000,
  balance: 1000,
});

const facts = (over: Partial<GoalOrderFacts> = {}): GoalOrderFacts => ({
  items: [debt(), goal(), fund],
  leftOver: 95,
  hasIncome: true,
  notSet: [],
  withoutAmount: [],
  today,
  ...over,
});
const CARD: GoalOrderEntry = { kind: "debt", id: "card" };
const HOLIDAY: GoalOrderEntry = { kind: "goal", id: "holiday" };
const FUND: GoalOrderEntry = { kind: "goal", id: "fund" };

const say = (time: GoalOrderTime | null): string | null => {
  if (time?.status === "months") {
    return `${time.months}: ${time.reachBy.year}-${time.reachBy.month}`;
  }
  return time?.status ?? null;
};
const inOrder = (f: GoalOrderFacts, order: Array<GoalOrderEntry>) =>
  selectGoalsInOrder(f, order).order.map((row) => say(row.inOrder));

const deal = (dealEnds: string) =>
  selectGoalsInOrder(facts({ items: [debt({ owed: 100, dealEnds })], leftOver: 0 }), [CARD])
    .order[0]?.inOrder;

// Worked by hand in docs/audit/plans/decisions/2026-12-24-goals-in-order.md.
describe("selectGoalsInOrder", () => {
  it("shows each at what is paid now", () => {
    const rows = selectGoalsInOrder(facts(), [CARD, HOLIDAY, FUND]).order;
    expect(rows.map((row) => say(row.now))).toEqual(["24: 2028-12", "36: 2029-12", "no-estimate"]);
  });

  it("puts what is left into the first one not reached, and the rest into the next that month", () => {
    expect(inOrder(facts(), [CARD, HOLIDAY, FUND])).toEqual([
      "9: 2027-9",
      "14: 2028-2",
      "35: 2029-11",
    ]);
  });

  it("follows the order it is given", () => {
    expect(inOrder(facts(), [HOLIDAY, CARD, FUND])).toEqual([
      "8: 2027-8",
      "14: 2028-2",
      "35: 2029-11",
    ]);
  });

  it("does not move a cleared debt's own payment to the next one", () => {
    const f = facts({ items: [debt({ owed: 100 }), fund], leftOver: 0 });
    expect(inOrder(f, [CARD, FUND])).toEqual(["2: 2027-2", "no-estimate"]);
  });

  it("adds nothing in a month that is short", () => {
    const result = selectGoalsInOrder(facts({ leftOver: -40 }), [CARD, HOLIDAY]);
    expect(result.eachMonth).toBe(0);
    expect(result.order.map((row) => say(row.inOrder))).toEqual(["24: 2028-12", "36: 2029-12"]);
  });

  it("measures two goals on one account against the one balance", () => {
    const car = goal({ id: "car", name: "Car", target: 1800 });
    const f = facts({ items: [goal(), car] });
    expect(inOrder(f, [HOLIDAY, { kind: "goal", id: "car" }])).toEqual([
      "8: 2027-8",
      "10: 2027-10",
    ]);
  });

  it("charges interest to the penny before the payment", () => {
    const f = facts({ items: [debt({ owed: 100, apr: 12 })], leftOver: 0 });
    expect(inOrder(f, [CARD])).toEqual(["3: 2027-3"]);
    expect(
      inOrder(facts({ items: [debt({ owed: 98.52, apr: 12 })], leftOver: 0 }), [CARD]),
    ).toEqual(["2: 2027-2"]);
  });

  it("says when a rate after a 0% deal was assumed", () => {
    expect(deal("2027-06-01")).toMatchObject({ months: 2, assumedRate: false });
    expect(deal("2027-02-01")).toMatchObject({ assumedRate: true });
  });

  it("gives no month after a debt with no rate", () => {
    const f = facts({ items: [debt({ apr: null }), goal(), fund] });
    const { order } = selectGoalsInOrder(f, [HOLIDAY, CARD, FUND]);
    expect(order.map((row) => say(row.inOrder))).toEqual(["8: 2027-8", "no-rate", "waits"]);
    expect(order[2]?.inOrder).toEqual({ status: "waits", on: "Card" });
    expect(order.map((row) => say(row.now))).toEqual(["36: 2029-12", "no-rate", "no-estimate"]);
  });

  it("gives no month in the order while what is left is not known", () => {
    const { blocked, order } = selectGoalsInOrder(facts({ leftOver: null, notSet: ["Rent"] }), [
      CARD,
    ]);
    expect(blocked).toEqual({ reason: "left-over-not-set", names: ["Rent"] });
    expect(order[0]).toMatchObject({ now: { months: 24 }, inOrder: null });
    expect(selectGoalsInOrder(facts({ hasIncome: false }), [CARD]).blocked).toEqual({
      reason: "no-money-in",
    });
  });

  it("gives no month while a payment in the order may not be in the budget", () => {
    const f = facts({ items: [debt({ inBudget: false }), goal()] });
    const both = selectGoalsInOrder(f, [HOLIDAY, CARD]);
    expect(both.blocked).toEqual({
      reason: "payment-not-in-budget",
      items: [{ kind: "debt", id: "card", name: "Card" }],
    });
    expect(both.order.map((row) => row.inOrder)).toEqual([null, null]);
    expect(selectGoalsInOrder(f, [HOLIDAY]).blocked).toBeNull();
  });

  it("starts with nothing in the order", () => {
    const { order, notInOrder } = selectGoalsInOrder(facts(), []);
    expect(order).toEqual([]);
    expect(notInOrder.map((row) => row.item.id)).toEqual(["card", "holiday", "fund"]);
  });
});

describe("currentGoalOrder", () => {
  it("drops what is gone and what is there twice", () => {
    const gone: GoalOrderEntry = { kind: "goal", id: "card" };
    expect(currentGoalOrder(facts().items, [FUND, gone, CARD, FUND])).toEqual([FUND, CARD]);
  });
});

const entry = (id: string) => ({ kind: "goal", id }) as const;
const order = [entry("a"), entry("b"), entry("c")];
const ids = (...args: Parameters<typeof moveInGoalOrder>) =>
  moveInGoalOrder(...args)
    .map(({ id }) => id)
    .join("");

describe("goalOrderToKeep", () => {
  const { items } = facts();
  const reached: GoalOrderEntry = { kind: "goal", id: "reached" };

  it("leaves a saved entry with no row on the page in its place", () => {
    const saved = [CARD, reached, HOLIDAY];
    expect(goalOrderToKeep({ items, saved, shown: [HOLIDAY, CARD] }, 30)).toEqual([
      HOLIDAY,
      reached,
      CARD,
    ]);
    expect(goalOrderToKeep({ items, saved, shown: [CARD] }, 30)).toEqual([CARD, reached]);
  });

  it("keeps what is shown first at the limit, and nothing once the order is emptied", () => {
    const saved = [reached, CARD];
    expect(goalOrderToKeep({ items, saved, shown: [CARD, HOLIDAY] }, 2)).toEqual([CARD, HOLIDAY]);
    expect(goalOrderToKeep({ items, saved, shown: [CARD] }, 2)).toEqual([reached, CARD]);
    expect(goalOrderToKeep({ items, saved, shown: [] }, 30)).toEqual([]);
  });

  it("passes over a kind this version does not know", () => {
    const saved = [{ kind: "pot", id: "p" }, CARD];
    expect(goalOrderToKeep({ items, saved, shown: [CARD] }, 30)).toEqual([CARD]);
  });
});

describe("moveInGoalOrder", () => {
  it.each([
    ["b", "up", "bac"],
    ["b", "down", "acb"],
    ["a", "up", "abc"],
    ["c", "down", "abc"],
    ["b", "take-out", "ac"],
    ["d", "add", "abcd"],
    ["b", "add", "abc"],
    ["d", "up", "abc"],
  ] as const)("%s %s gives %s", (id, move, expected) => {
    expect(ids(order, entry(id), move)).toBe(expected);
  });

  it("tells a goal from a debt with the same id", () => {
    expect(moveInGoalOrder([entry("a")], { kind: "debt", id: "a" }, "add")).toHaveLength(2);
    expect(sameGoalOrder([entry("a")], [{ kind: "debt", id: "a" }])).toBe(false);
  });

  it("knows an order that only has more in it is not the same", () => {
    expect(sameGoalOrder(order, order)).toBe(true);
    expect(sameGoalOrder(order.slice(0, 2), order)).toBe(false);
    expect(sameGoalOrder(order, order.slice(0, 2))).toBe(false);
  });
});

describe("compareGoalOrders", () => {
  it("says how many months later or earlier each one is", () => {
    const changes = compareGoalOrders(facts(), [CARD, HOLIDAY, FUND], [HOLIDAY, CARD, FUND]);
    expect(changes.map((c) => [c.item.id, c.monthsLater])).toEqual([
      ["holiday", -6],
      ["card", 5],
      ["fund", 0],
    ]);
  });

  it("has no difference for one that was not in the saved order", () => {
    const [change] = compareGoalOrders(facts(), [], [CARD]);
    expect(change).toMatchObject({ saved: null, tried: { months: 9 }, monthsLater: null });
  });
});

const budgetEntry = (over: object) => ({ frequency: "monthly", isEssential: true, ...over });

describe("goalOrderFactsFromRows", () => {
  const accounts = [
    {
      id: "s1",
      name: "ISA",
      type: "Saving",
      balance: 600,
      monthlyContribution: 25,
      interestRate: 4,
    },
    {
      id: "c1",
      name: "Visa",
      type: "Credit card",
      balance: -1200,
      monthlyContribution: 50,
      interestRate: 20,
    },
    { id: "c2", name: "Old card", type: "Credit card", balance: 0 },
    { id: "m1", name: "Home", type: "Mortgage", balance: -90_000, monthlyContribution: 400 },
    { id: "sl", name: "Plan 2", type: "Student loan", balance: -20_000 },
  ];
  const budgetEntries = [
    budgetEntry({ id: "p", name: "Pay", category: "income", amount: 1000, isIncome: true }),
    budgetEntry({ id: "f", name: "Food", category: "expenses", amount: 800 }),
    budgetEntry({
      id: "s",
      name: "ISA",
      category: "savings",
      amount: 0,
      linkKind: "savings",
      linkAccountId: "s1",
    }),
    budgetEntry({ id: "v", name: "Visa payment", category: "bills", amount: 50 }),
  ];
  const goals = [
    { id: "g1", accountId: "s1", targetAmount: 1500, targetDate: "2028-06-01", label: "Holiday" },
    { id: "g2", accountId: "s1", targetAmount: 500 },
    { id: "g3", accountId: "s1", label: "Someday" },
    { id: "g4", accountId: "c1", targetDate: "2027-12-01" },
  ];

  it("lines up unreached goals and what is owed on cards and loans", () => {
    const f = goalOrderFactsFromRows({ accounts, budgetEntries, goals, today });
    expect(f.items).toEqual([
      goal({ id: "g1", accountId: "s1", rate: 4, ownDate: "2028-06-01" }),
      debt({ id: "c1", name: "Visa", accountId: "c1", apr: 20, ownDate: "2027-12-01" }),
    ]);
    expect(f.withoutAmount).toEqual(["Someday"]);
    expect([f.leftOver, f.hasIncome]).toEqual([125, true]);
  });

  it("does not take a payment as counted without a budget line for it", () => {
    const f = goalOrderFactsFromRows({
      accounts,
      budgetEntries: budgetEntries.slice(0, 2),
      goals,
      today,
    });
    expect(f.items.map((item) => item.inBudget)).toEqual([false, false]);
  });

  it.each([
    [49.99, false],
    [50, true],
    [80, true],
  ])("a line named for the card at %d a month holds its payment of 50: %s", (amount, holds) => {
    const f = goalOrderFactsFromRows({
      accounts,
      budgetEntries: [
        ...budgetEntries.slice(0, 3),
        budgetEntry({ id: "v", name: "Visa payment", category: "bills", amount }),
      ],
      goals,
      today,
    });
    expect(f.items.map((item) => item.inBudget)).toEqual([true, holds]);
  });

  it("measures a line for half of a joint loan against half of its payment", () => {
    const loan = { id: "l1", name: "Car loan", type: "Loan", balance: -6000 };
    const joint = { ownership: "joint", sharePercent: 50 };
    const f = goalOrderFactsFromRows({
      accounts: [{ ...loan, ...joint, monthlyContribution: 250, interestRate: 0 }],
      budgetEntries: [
        ...budgetEntries.slice(0, 1),
        budgetEntry({ id: "l", name: "Car loan payment", category: "bills", amount: 125 }),
      ],
      goals: [],
      today,
    });
    expect(f.items).toMatchObject([{ paidNow: 250, inBudget: true }]);
  });

  it("leaves out a closed account and names the entries not set", () => {
    const f = goalOrderFactsFromRows({
      accounts: accounts.map((a) => (a.id === "c1" ? { ...a, closedOn: "2026-11-01" } : a)),
      budgetEntries: [
        ...budgetEntries,
        budgetEntry({ id: "r", name: "Rent", category: "housing", amount: 0, linkKind: "housing" }),
      ],
      goals,
      today,
    });
    expect(f.items.map((item) => item.id)).toEqual(["g1"]);
    expect([f.leftOver, f.notSet]).toEqual([null, ["Rent"]]);
  });

  it("agrees with the Savings and Debt pages on what is paid now", () => {
    const f = goalOrderFactsFromRows({ accounts, budgetEntries, goals, today });
    const [saving, owing] = selectGoalsInOrder(f, []).notInOrder.map((row) => row.now);
    const page = selectSavingsGoals({
      accounts,
      details: [],
      goals,
      today: { year: 2026, month: 12 },
    }).goals[0]?.time;
    expect(page).toMatchObject({ status: "months" });
    expect(saving).toMatchObject({ ...page });
    const payoff = selectPayoffGoal({
      debt: { id: "c1", name: "Visa", balance: 1200, apr: 20, monthlyPayment: 50 },
      targetDate: "2027-12-01",
      now: today,
    });
    expect(owing?.status === "months" && owing.reachBy).toEqual(
      payoff.status === "plan" && payoff.nowClearsBy,
    );
  });
});
