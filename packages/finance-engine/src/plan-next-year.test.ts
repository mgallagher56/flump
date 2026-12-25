import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import { fitBudgetName } from "./budget-dates.js";
import type { PlanChange } from "./plan-change.js";
import { spendingLine } from "./plan-draft-parts.js";
import { planDraftOnSaved, planFormChanges, planFormProblems } from "./plan-drafts.js";
import { planPay } from "./plan-new-pay.js";
import {
  emptyNextYearDraft,
  nextYearChanges,
  nextYearOf,
  nextYearOnSaved,
  nextYearProblems,
  nextYearRows,
  nextYearTotals,
  risenAmounts,
} from "./plan-next-year.js";
import type { NextYearDraft } from "./plan-next-year.js";
import type { PlanDraftWords } from "./plan-starters.js";

const thisMonth = "2026-12";
const YEAR = { from: "2027-01", to: "2027-12" };
const words = {
  lineName: ({ name, category }: { name: string; category: string }) => name || category,
};
const ids = () => {
  let n = 0;
  return () => `c${++n}`;
};

const line = (over: Partial<BudgetEntryItem> & { id: string }): BudgetEntryItem => ({
  category: "expenses",
  name: over.id,
  amount: 100,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
  ...over,
});

const PAY = line({ id: "pay", category: "income", isIncome: true, amount: 2400 });
const RENT = line({ id: "rent", category: "housing", amount: 950 });
const FOOD = line({ id: "food", amount: 1155 });
const CAR = line({
  id: "car",
  category: "bills",
  amount: 600,
  frequency: "annual",
  dueMonths: [3],
});
const SAVED = line({ id: "isa", category: "savings", amount: 150 });
const BUDGET = [PAY, RENT, FOOD, CAR, SAVED];

const facts = (lines: Array<BudgetEntryItem> = BUDGET) => ({ lines, savings: null, thisMonth });
const open = (lines?: Array<BudgetEntryItem>, over: Partial<NextYearDraft> = {}) => ({
  ...emptyNextYearDraft(facts(lines), null),
  ...over,
});

describe("nextYearOf", () => {
  it("runs from January when no start month is saved, else from the saved one", () => {
    expect(nextYearOf(null, "2026-12")).toEqual(YEAR);
    expect(nextYearOf(null, "2027-01")).toEqual({ from: "2028-01", to: "2028-12" });
    expect(nextYearOf(4, "2026-12")).toEqual({ from: "2027-04", to: "2028-03" });
    expect(nextYearOf(12, "2026-12")).toEqual({ from: "2027-12", to: "2028-11" });
  });
});

describe("nextYearRows", () => {
  it("puts each line in the part of the form that asks about it", () => {
    const rows = nextYearRows(BUDGET, YEAR, thisMonth);
    expect(rows.income.map(({ key }) => key)).toEqual(["pay"]);
    expect(rows.housing.map(({ key }) => key)).toEqual(["rent"]);
    expect(rows.groups.map(({ category, lines }) => [category, lines.length])).toEqual([
      ["expenses", 1],
    ]);
    expect(rows.renewals).toMatchObject([{ key: "car", amount: 600, due: ["2027-03"] }]);
  });

  it("leaves out savings, debts and lines that have ended, and lists what ends", () => {
    const rows = nextYearRows(
      [
        SAVED,
        line({ id: "card", category: "debt" }),
        line({ id: "gone", endMonth: "2026-11" }),
        line({ id: "gym", endMonth: "2027-06" }),
      ],
      YEAR,
      thisMonth,
    );
    expect(rows.groups).toMatchObject([{ category: "expenses", lines: [{ key: "gym" }] }]);
    expect(rows.groups[0]?.lines[0]).toMatchObject({ from: "2027-01", to: "2027-06" });
    expect(rows.ending).toEqual([
      { key: "gym", name: "gym", category: "expenses", month: "2027-06" },
    ]);
  });

  it("orders the groups as Budget does, and the bills and one-offs by month", () => {
    const rows = nextYearRows(
      [
        line({ id: "a", category: "Pets" }),
        line({ id: "b" }),
        line({ id: "c", category: "bills" }),
        { ...CAR, id: "late", dueMonths: [9] },
        CAR,
      ],
      YEAR,
      thisMonth,
    );
    expect(rows.groups.map(({ category }) => category)).toEqual(["bills", "expenses", "Pets"]);
    expect(rows.renewals.map(({ key }) => key)).toEqual(["car", "late"]);
  });

  it("offers a one-off a year on at the person's share, unless it is already there", () => {
    const christmas = line({
      id: "xmas",
      name: "Christmas",
      amount: 480,
      frequency: "annual",
      oneOff: true,
      startMonth: "2026-10",
      endMonth: "2026-12",
      ownership: "joint",
      sharePercent: 50,
    });
    expect(nextYearRows([christmas], YEAR, thisMonth).oneOffs).toEqual([
      {
        key: "xmas",
        name: "Christmas",
        category: "expenses",
        isEssential: false,
        amount: 240,
        was: "2026-12",
        next: "2027-12",
      },
    ]);
    const added = { ...christmas, id: "next", startMonth: "2027-10", endMonth: "2027-12" };
    expect(nextYearRows([christmas, added], YEAR, thisMonth).oneOffs).toEqual([]);
    const tooOld = { ...christmas, startMonth: "2025-10", endMonth: "2025-12" };
    expect(nextYearRows([tooOld], YEAR, thisMonth).oneOffs).toEqual([]);
  });
});

const offered = (budget: Array<BudgetEntryItem>, plan: Array<PlanChange> = []) =>
  nextYearRows(budget, YEAR, thisMonth, plan).oneOffs.map(({ key }) => key);

describe("Plan next year", () => {
  const answered = open(undefined, {
    changed: {
      pay: { amount: 2500, from: "2027-04" },
      rent: { amount: 1000, from: "2027-06" },
      car: { amount: 660, from: null },
    },
  });

  it("gives the design's worked example, line by line", () => {
    const changes = nextYearChanges(answered, ids(), words);
    expect(changes).toEqual([
      {
        id: "c1",
        kind: "amount",
        line: { entryId: "pay" },
        lineName: "pay",
        to: { amount: 2500, frequency: "monthly" },
        fromMonth: "2027-04",
        toMonth: null,
      },
      expect.objectContaining({ lineName: "rent", fromMonth: "2027-06" }),
      expect.objectContaining({
        lineName: "car",
        to: { amount: 660, frequency: "annual" },
        fromMonth: "2027-03",
      }),
    ]);
    expect(nextYearTotals(facts(), changes, YEAR)).toEqual({
      yours: { income: 28_800, goingOut: 25_860, saved: 1800, leftOver: 1140, shortMonths: 1 },
      withPlan: { income: 29_700, goingOut: 26_270, saved: 1800, leftOver: 1630, shortMonths: 1 },
    });
  });

  it("is a plan form like the others: it reads the saved budget and writes the same changes", () => {
    const rest: Omit<PlanDraftWords, "lineName"> = {
      firstPayment: String,
      monthlyPayments: String,
      stillIn: "",
      rent: "",
      deposit: "",
      mortgage: "",
      propertyTax: () => "",
      movingCosts: "",
      sale: "",
      councilTax: "",
      energy: "",
      childBenefit: "",
      childSupport: "",
      childcare: "",
      childCosts: "",
      extraMoney: "",
      newWork: "",
      selfAssessmentTax: "",
    };
    const context = { thisMonth, editing: null };
    const options = { ...context, newId: ids(), words: { ...rest, ...words } };
    expect(planFormChanges(answered, options)).toHaveLength(3);
    expect(planFormProblems(open(), context)).toEqual(["nextYearNothing"]);
    expect(planFormChanges(open(), options)).toBeNull();
    const noPay = planPay(null, new Date("2026-12-15T12:00:00Z"));
    const withoutRent = planDraftOnSaved(answered, noPay, [PAY, CAR]);
    expect(planFormChanges(withoutRent, options)?.map((c) => c.kind)).toEqual(["amount", "amount"]);
  });

  it("puts a percentage on the ticked lines alone, to the penny", () => {
    const lines = [
      line({ id: "food", amount: 333.33 }),
      line({ id: "fun" }),
      line({ id: "unset", amount: 0, notSet: true }),
    ];
    const rise = { percent: 3.5, from: "2027-04", picked: ["food", "unset"] };
    const draft = open(lines, { rises: { expenses: rise } });
    expect(nextYearChanges(draft, ids(), words)).toMatchObject([
      { lineName: "food", to: { amount: 345, frequency: "monthly" }, fromMonth: "2027-04" },
    ]);
    const [food, , unset] = draft.rows.groups[0]?.lines ?? [];
    expect(food && risenAmounts(food, rise)).toEqual([
      { from: "2027-04", was: 333.33, amount: 345 },
    ]);
    expect(unset && risenAmounts(unset, rise)).toEqual([]);
  });

  it("rises from the amount in force that month, and keeps a later amount the budget has", () => {
    const lines = [
      line({
        id: "food",
        amountChanges: [
          { month: "2027-02", amount: 200 },
          { month: "2027-09", amount: 300 },
        ],
      }),
    ];
    const at = (from: string) =>
      nextYearChanges(
        open(lines, { rises: { expenses: { percent: 10, from, picked: ["food"] } } }),
        ids(),
        words,
      );
    expect(at("2027-04")).toMatchObject([{ to: { percent: 10 } }]);
    const [food] = open(lines).rows.groups[0]?.lines ?? [];
    expect(food && risenAmounts(food, { percent: 10, from: "2027-04" })).toEqual([
      { from: "2027-04", was: 200, amount: 220 },
      { from: "2027-09", was: 300, amount: 330 },
    ]);
    expect(at("2027-10")).toMatchObject([{ to: { amount: 330 } }]);
    const totals = nextYearTotals(facts([PAY, ...lines]), at("2027-04"), YEAR);
    // January 100, five months at 220 less the two already at 200, then four at 330.
    expect(totals?.withPlan.goingOut).toBe(100 + 2 * 200 + 5 * 220 + 4 * 330);
  });

  it("names each answer to put right, and counts the ones that are right", () => {
    const draft = open([PAY, RENT, FOOD], {
      changed: {
        pay: { amount: 2500, from: null },
        rent: { amount: null, from: "2028-01" },
      },
      rises: { expenses: { percent: 0, from: null, picked: [] } },
    });
    expect(nextYearProblems(draft)).toEqual([
      { part: "line", key: "pay", field: "from" },
      { part: "line", key: "rent", field: "amount" },
      { part: "line", key: "rent", field: "from" },
      { part: "rise", key: "expenses", field: "percent" },
      { part: "rise", key: "expenses", field: "from" },
      { part: "rise", key: "expenses", field: "picked" },
    ]);
    expect(nextYearChanges(draft, ids(), words)).toEqual([]);
    const half = { ...draft, changed: { ...draft.changed, pay: { amount: 0, from: "2027-01" } } };
    expect(nextYearChanges(half, ids(), words)).toMatchObject([{ lineName: "pay" }]);
    expect(planFormProblems(half, { thisMonth, editing: null })).toEqual(["nextYear"]);
  });

  it("adds a one-off again in the same month a year on", () => {
    const christmas = line({
      id: "xmas",
      name: "",
      amount: 480,
      frequency: "annual",
      oneOff: true,
      startMonth: "2026-12",
      endMonth: "2026-12",
    });
    const draft = open([PAY, christmas], { again: ["xmas"] });
    const changes = nextYearChanges(draft, ids(), words);
    expect(changes).toMatchObject([
      { kind: "add", name: "expenses", amount: 480, startMonth: "2027-12", endMonth: "2027-12" },
    ]);
    const totals = nextYearTotals(facts([PAY, christmas]), changes, YEAR);
    expect(totals?.yours.goingOut).toBe(0);
    expect(totals?.withPlan.goingOut).toBe(480);
  });

  it("gives no totals while a line the year needs is not set", () => {
    const linked = line({
      id: "pay",
      isIncome: true,
      amount: 0,
      notSet: true,
      linked: "take_home",
    });
    expect(nextYearTotals(facts([linked, FOOD]), [], YEAR)).toBeNull();
  });

  it("leaves a line the plan already changes to that change, also on the saved budget", () => {
    const plan = nextYearChanges(
      open([PAY, FOOD], { changed: { pay: { amount: 2500, from: "2027-04" } } }),
      ids(),
      words,
    );
    const draft = emptyNextYearDraft(facts([PAY, FOOD]), null, plan);
    for (const rows of [draft.rows, nextYearOnSaved(draft, [PAY, FOOD]).rows]) {
      expect(rows.income).toEqual([]);
      expect(rows.planned).toEqual([{ key: "pay", name: "pay", category: "income" }]);
    }
  });

  it("does not offer a one-off the plan already adds again, however long its name", () => {
    const party = line({
      id: "party",
      name: "p".repeat(100),
      oneOff: true,
      startMonth: "2026-12",
      endMonth: "2026-12",
    });
    const plan = nextYearChanges(open([party], { again: ["party"] }), ids(), words);
    expect(plan).toMatchObject([{ kind: "add", name: fitBudgetName(party.name) }]);
    expect(emptyNextYearDraft(facts([party]), null, plan).rows.oneOffs).toEqual([]);
  });

  it("knows a one-off with no name that the plan already adds", () => {
    const once = { name: "", oneOff: true, startMonth: "2026-12", endMonth: "2026-12" };
    const [gift, trip] = [line({ id: "gift", ...once }), line({ id: "trip", amount: 70, ...once })];
    const plan = nextYearChanges(open([gift, trip], { again: ["gift"] }), ids(), words);
    const { oneOffs } = emptyNextYearDraft(facts([gift, trip]), null, plan).rows;
    expect(oneOffs.map(({ key }) => key)).toEqual(["trip"]);
    const haircut = line({
      id: "cut",
      ...once,
      name: "Cut",
      startMonth: "2027-12",
      endMonth: "2027-12",
    });
    expect(offered([gift, haircut])).toEqual(["gift"]);
  });

  it("lets each repeat answer for one cost only, the closest", () => {
    const once = { name: "Birthday", oneOff: true, startMonth: "2026-06", endMonth: "2026-06" };
    const lines = [
      line({ id: "small", amount: 50, ...once }),
      line({ id: "large", amount: 80, ...once }),
      line({ id: "child", amount: 50, category: "children", ...once }),
    ];
    const added = nextYearChanges(open(lines, { again: ["large"] }), ids(), words);
    expect(offered(lines, added)).toEqual(["small", "child"]);
    const booked = line({
      id: "next",
      amount: 95,
      ...once,
      startMonth: "2027-06",
      endMonth: "2027-06",
    });
    expect(offered([...lines, booked])).toEqual(["large", "child"]);
    const monthly = added.flatMap((change) =>
      change.kind === "add" ? [{ ...change, endMonth: null }] : [],
    );
    expect(monthly).toHaveLength(1);
    expect(offered(lines, monthly)).toEqual(["small", "large", "child"]);
  });

  it("counts the same pennies in the year as it shows on the line", () => {
    const weekly = line({
      id: "food",
      amount: 10.1,
      frequency: "weekly",
      amountChanges: [{ month: "2027-12", amount: 10.1 }],
    });
    const rises = { expenses: { percent: 5, from: "2027-01", picked: ["food"] } };
    const changes = nextYearChanges(open([PAY, weekly], { rises }), ids(), words);
    expect(changes).toMatchObject([{ to: { percent: 5 } }]);
    // 10.10 x 1.05 = 10.605, shown as 10.61. 10.61 x 52 = 551.72.
    const totals = nextYearTotals(facts([PAY, weekly]), changes, YEAR);
    expect(totals?.withPlan.goingOut).toBeCloseTo(551.72, 2);
  });

  it("does not offer income, savings, debts or unset lines as one-offs", () => {
    const once = { oneOff: true, startMonth: "2026-12", endMonth: "2026-12" };
    const lines = [
      line({ id: "bonus", category: "income", isIncome: true, ...once }),
      line({ id: "isa", category: "savings", ...once }),
      line({ id: "loan", category: "debt", ...once }),
      line({ id: "unset", notSet: true, ...once }),
    ];
    expect(nextYearRows(lines, YEAR, thisMonth).oneOffs).toEqual([]);
  });

  it("keeps each line's own frequency and rounds a typed amount to the penny", () => {
    const lines = [
      line({ id: "wage", category: "income", isIncome: true, frequency: "weekly" }),
      line({ id: "ground", category: "housing", frequency: "annual" }),
      CAR,
    ];
    const changed = {
      wage: { amount: 450.126, from: "2027-01" },
      ground: { amount: 300, from: "2027-01" },
      car: { amount: 660.004, from: null },
    };
    const changes = nextYearChanges(open(lines, { changed }), ids(), words);
    expect(changes).toMatchObject([
      { to: { amount: 450.13, frequency: "weekly" } },
      { to: { amount: 300, frequency: "annual" } },
      { to: { amount: 660, frequency: "annual" } },
    ]);
  });

  it("reads a yearly bill at the month it is due, with only the changes after that", () => {
    const amountChanges = [
      { month: "2027-02", amount: 640 },
      { month: "2027-06", amount: 700 },
    ];
    const [bill] = nextYearRows([{ ...CAR, amountChanges }], YEAR, thisMonth).renewals;
    expect(bill).toMatchObject({ amount: 640, changes: [{ month: "2027-06", amount: 700 }] });
  });

  it("marks shared lines, and lists only the lines that end before the year does", () => {
    const { housing, ending } = nextYearRows(
      [
        { ...RENT, ownership: "joint", endMonth: "2027-12" },
        line({ id: "gym", endMonth: "2027-11" }),
      ],
      YEAR,
      thisMonth,
    );
    expect(housing).toMatchObject([{ joint: true }]);
    expect(ending.map(({ key }) => key)).toEqual(["gym"]);
  });

  it.each([
    [{ percent: 1000, from: "2027-01" }, []],
    [{ percent: 1000.01, from: "2027-01" }, ["percent"]],
    [{ percent: 5, from: "2026-12" }, ["from"]],
    [{ percent: 5, from: "2027-06" }, []],
    [{ percent: 0.004, from: "2027-01" }, ["percent"]],
    [{ percent: 5, from: "2027-07" }, ["noLine"]],
    [{ percent: 5, from: "2028-01" }, ["from", "noLine"]],
  ])("checks a percentage and its month: %j", (rise, fields) => {
    const draft = open([line({ id: "gym", endMonth: "2027-06" })], {
      rises: { expenses: { ...rise, picked: ["gym"] } },
    });
    expect(nextYearProblems(draft).map(({ field }) => field)).toEqual(fields);
  });

  it("holds a line's first month to the months it runs in", () => {
    const lines = [{ ...RENT, startMonth: "2027-04" }];
    const at = (from: string) =>
      nextYearProblems(open(lines, { changed: { rent: { amount: 900, from } } }));
    expect(at("2027-03")).toEqual([{ part: "line", key: "rent", field: "from" }]);
    expect(at("2027-04")).toEqual([]);
  });

  it("asks nothing about ticked lines that have gone, and says what it cannot read", () => {
    const gone = { percent: null, from: null, picked: ["old"] };
    expect(nextYearProblems(open([FOOD], { rises: { expenses: gone } }))).toEqual([]);
    const unread = { percent: null, from: null, picked: [], isUnread: true };
    expect(nextYearProblems(open([FOOD], { rises: { expenses: unread } }))).toHaveLength(3);
    const bill = open([CAR], { changed: { car: { amount: null, from: null } } });
    expect(nextYearProblems(bill)).toEqual([{ part: "line", key: "car", field: "amount" }]);
    expect(nextYearChanges(bill, ids(), words)).toEqual([]);
  });

  it("counts the months with more going out than coming in, on each side", () => {
    const lines = [
      { ...PAY, amount: 1000 },
      { ...RENT, amount: 900 },
    ];
    const changes = nextYearChanges(
      open(lines, { changed: { rent: { amount: 1100, from: "2027-10" } } }),
      ids(),
      words,
    );
    const totals = nextYearTotals(facts(lines), changes, YEAR);
    expect([totals?.yours.shortMonths, totals?.withPlan.shortMonths]).toEqual([0, 3]);
  });

  it("counts short months on both sides when only the plan has income", () => {
    const wage = spendingLine({
      id: "new",
      name: "Wage",
      amount: 5000,
      startMonth: "2027-07",
      endMonth: null,
      category: "income",
      isIncome: true,
    });
    const totals = nextYearTotals(facts([RENT]), [wage], YEAR);
    expect([totals?.yours.shortMonths, totals?.withPlan.shortMonths]).toEqual([12, 6]);
  });
});
